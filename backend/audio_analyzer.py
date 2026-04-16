"""
Audio Analysis Pipeline for Deepfake Voice Detection

Extracts acoustic features and computes AI-generation probability using:
1. Spectral analysis (MFCCs, spectral flatness, centroid, bandwidth)
2. Phase coherence analysis (phase discontinuities)
3. Temporal analysis (pitch stability, zero-crossing rate)
4. Formant frequency analysis
5. CNN model inference on mel-spectrograms
"""

import io
import logging
import math
import time
from dataclasses import dataclass, field
from typing import Optional

import librosa
import numpy as np
import soundfile as sf
import torch

from model import SpectrogramCNN, load_model

logger = logging.getLogger(__name__)

SAMPLE_RATE = 16000


def safe_float(val, default=0.0) -> float:
    """Convert to Python float, replacing NaN/Inf with default."""
    try:
        v = float(val)
        if math.isnan(v) or math.isinf(v):
            return default
        return v
    except (TypeError, ValueError):
        return default


N_MELS = 128
HOP_LENGTH = 512
N_FFT = 2048
FRAME_LENGTH = 2048


@dataclass
class AnalysisResult:
    """Complete analysis result for an audio segment."""
    score: float  # 0-100, probability of AI generation
    confidence: float  # 0-1, confidence in the score
    duration: float  # seconds
    latency_ms: float  # processing time in ms
    features: dict = field(default_factory=dict)
    spectrogram: Optional[list] = None
    waveform: Optional[list] = None
    alerts: list = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "score": round(self.score, 1),
            "confidence": round(self.confidence, 3),
            "duration": round(self.duration, 2),
            "latency_ms": round(self.latency_ms, 1),
            "features": self.features,
            "spectrogram": self.spectrogram,
            "waveform": self.waveform,
            "alerts": self.alerts,
        }


class AudioAnalyzer:
    """Main audio analysis engine for deepfake detection."""

    def __init__(self, model_path: str = None):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        try:
            self.model = load_model(model_path).to(self.device)
            self.model_loaded = model_path is not None
        except Exception:
            self.model = SpectrogramCNN().to(self.device)
            self.model.eval()
            self.model_loaded = False
        logger.info(f"AudioAnalyzer initialized on {self.device}, model_loaded={self.model_loaded}")

    def analyze_file(self, audio_bytes: bytes, filename: str = "audio.wav") -> AnalysisResult:
        """Analyze an uploaded audio file."""
        start = time.time()
        y, sr = self._load_audio(audio_bytes, filename)
        result = self._analyze(y, sr)
        result.latency_ms = (time.time() - start) * 1000
        return result

    def analyze_stream(self, audio_chunk: bytes, sr: int = SAMPLE_RATE) -> AnalysisResult:
        """Analyze a streaming audio chunk (WebSocket)."""
        start = time.time()
        y = np.frombuffer(audio_chunk, dtype=np.float32)
        if sr != SAMPLE_RATE:
            y = librosa.resample(y, orig_sr=sr, target_sr=SAMPLE_RATE)
            sr = SAMPLE_RATE
        result = self._analyze(y, sr)
        result.latency_ms = (time.time() - start) * 1000
        return result

    def _load_audio(self, audio_bytes: bytes, filename: str) -> tuple:
        """Load audio from bytes, convert to mono 16kHz."""
        y = None
        sr = None

        # Try soundfile first (handles WAV, FLAC, OGG)
        try:
            buf = io.BytesIO(audio_bytes)
            y, sr = sf.read(buf)
            logger.info(f"Loaded with soundfile: sr={sr}, shape={y.shape}")
        except Exception as e:
            logger.info(f"soundfile failed ({e}), trying librosa...")

        # Fallback to librosa (handles MP3 and more formats)
        if y is None:
            try:
                buf = io.BytesIO(audio_bytes)
                y, sr = librosa.load(buf, sr=None)
                logger.info(f"Loaded with librosa: sr={sr}, shape={y.shape}")
            except Exception as e:
                logger.error(f"librosa also failed: {e}")
                raise ValueError(f"Could not decode audio file '{filename}': {e}")

        if y is None or len(y) == 0:
            raise ValueError("Audio file is empty or could not be decoded")

        if y.ndim > 1:
            y = np.mean(y, axis=1)

        if sr != SAMPLE_RATE:
            y = librosa.resample(y, orig_sr=sr, target_sr=SAMPLE_RATE)

        y = librosa.util.normalize(y)
        return y.astype(np.float32), SAMPLE_RATE

    def _analyze(self, y: np.ndarray, sr: int) -> AnalysisResult:
        """Core analysis pipeline."""
        duration = len(y) / sr
        alerts = []

        if duration < 1.0:
            alerts.append({"level": "warning", "message": "Audio too short for reliable analysis (<1s)"})
            return AnalysisResult(
                score=50.0, confidence=0.1, duration=duration,
                latency_ms=0, alerts=alerts,
                features={"note": "insufficient_audio"},
            )

        if duration < 3.0:
            alerts.append({"level": "info", "message": "Short audio clip (<3s) - reduced confidence"})

        # Extract all features with error isolation
        try:
            spectral = self._spectral_features(y, sr)
        except Exception as e:
            logger.error(f"Spectral analysis failed: {e}")
            spectral = {"flatness_mean": 0, "flatness_score": 50.0, "mfcc_mean": [], "mfcc_var": [],
                        "mfcc_delta_var": 0, "mfcc_score": 50.0, "centroid_var": 0,
                        "bandwidth_mean": 0, "bandwidth_score": 50.0, "rolloff_var": 0, "contrast_mean": 0}

        try:
            temporal = self._temporal_features(y, sr)
        except Exception as e:
            logger.error(f"Temporal analysis failed: {e}")
            temporal = {"pitch_mean": 0, "pitch_std": 0, "pitch_range": 0, "pitch_jitter": 0,
                        "pitch_score": 50.0, "zcr_mean": 0, "zcr_var": 0, "zcr_score": 50.0,
                        "rms_var": 0, "tempo": 0}

        try:
            phase = self._phase_analysis(y, sr)
        except Exception as e:
            logger.error(f"Phase analysis failed: {e}")
            phase = {"phase_discontinuity": 0, "group_delay_variance": 0,
                     "phase_mag_coherence": 0.5, "phase_score": 50.0}

        try:
            formant = self._formant_analysis(y, sr)
        except Exception as e:
            logger.error(f"Formant analysis failed: {e}")
            formant = {"f1_mean": 0, "f2_mean": 0, "f3_mean": 0,
                       "f1_var": 0, "f2_var": 0, "formant_score": 50.0}

        try:
            cnn_score = self._cnn_inference(y, sr)
        except Exception as e:
            logger.error(f"CNN inference failed: {e}")
            cnn_score = 50.0

        # Combine into final score
        feature_scores = {
            "spectral_flatness": spectral["flatness_score"],
            "mfcc_variance": spectral["mfcc_score"],
            "spectral_bandwidth": spectral["bandwidth_score"],
            "phase_coherence": phase["phase_score"],
            "pitch_stability": temporal["pitch_score"],
            "zcr_regularity": temporal["zcr_score"],
            "formant_naturalness": formant["formant_score"],
            "cnn_prediction": cnn_score,
        }

        # Weighted ensemble
        weights = {
            "spectral_flatness": 0.12,
            "mfcc_variance": 0.15,
            "spectral_bandwidth": 0.08,
            "phase_coherence": 0.18,
            "pitch_stability": 0.12,
            "zcr_regularity": 0.05,
            "formant_naturalness": 0.10,
            "cnn_prediction": 0.20,
        }

        final_score = sum(feature_scores[k] * weights[k] for k in weights)
        final_score = np.clip(final_score, 0, 100)

        # Confidence based on audio quality and duration
        confidence = min(1.0, duration / 5.0) * 0.7 + 0.3
        if not self.model_loaded:
            confidence *= 0.8

        # Generate alerts
        if final_score > 75:
            alerts.append({"level": "danger", "message": f"High probability of AI-generated voice ({final_score:.0f}%)"})
        elif final_score > 50:
            alerts.append({"level": "warning", "message": f"Moderate AI indicators detected ({final_score:.0f}%)"})
        else:
            alerts.append({"level": "safe", "message": f"Voice appears authentic ({final_score:.0f}%)"})

        # Prepare visualization data (downsampled)
        spec_data = self._get_spectrogram_data(y, sr)
        wave_data = self._get_waveform_data(y)

        all_features = {
            **{f"spectral_{k}": v for k, v in spectral.items()},
            **{f"temporal_{k}": v for k, v in temporal.items()},
            **{f"phase_{k}": v for k, v in phase.items()},
            **{f"formant_{k}": v for k, v in formant.items()},
            "cnn_score": cnn_score,
            "feature_scores": feature_scores,
        }

        return AnalysisResult(
            score=float(final_score),
            confidence=float(confidence),
            duration=duration,
            latency_ms=0,
            features=all_features,
            spectrogram=spec_data,
            waveform=wave_data,
            alerts=alerts,
        )

    def _spectral_features(self, y: np.ndarray, sr: int) -> dict:
        """Extract spectral domain features."""
        # Mel-spectrogram
        S = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=N_MELS, hop_length=HOP_LENGTH)
        S_db = librosa.power_to_db(S, ref=np.max)

        # MFCCs
        mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=20, hop_length=HOP_LENGTH)
        mfcc_mean = np.mean(mfccs, axis=1)
        mfcc_var = np.var(mfccs, axis=1)
        mfcc_delta = librosa.feature.delta(mfccs)
        mfcc_delta_var = np.mean(np.var(mfcc_delta, axis=1))

        # AI voices tend to have lower MFCC variance in higher coefficients
        high_mfcc_var = np.mean(mfcc_var[10:])
        mfcc_score = np.clip((1.0 - high_mfcc_var / (high_mfcc_var + 5.0)) * 100, 0, 100)

        # Spectral flatness - AI voices tend to have more uniform spectral distribution
        flatness = librosa.feature.spectral_flatness(y=y, hop_length=HOP_LENGTH)
        mean_flatness = float(np.mean(flatness))
        flatness_score = np.clip(mean_flatness * 500, 0, 100)

        # Spectral centroid
        centroid = librosa.feature.spectral_centroid(y=y, sr=sr, hop_length=HOP_LENGTH)
        centroid_var = float(np.var(centroid))

        # Spectral bandwidth
        bandwidth = librosa.feature.spectral_bandwidth(y=y, sr=sr, hop_length=HOP_LENGTH)
        bandwidth_mean = float(np.mean(bandwidth))
        bandwidth_var = float(np.var(bandwidth))
        bandwidth_regularity = 1.0 - min(bandwidth_var / (bandwidth_mean ** 2 + 1e-6), 1.0)
        bandwidth_score = np.clip(bandwidth_regularity * 100, 0, 100)

        # Spectral rolloff
        rolloff = librosa.feature.spectral_rolloff(y=y, sr=sr, hop_length=HOP_LENGTH)
        rolloff_var = float(np.var(rolloff))

        # Spectral contrast
        contrast = librosa.feature.spectral_contrast(y=y, sr=sr, hop_length=HOP_LENGTH)
        contrast_mean = float(np.mean(contrast))

        return {
            "flatness_mean": safe_float(mean_flatness),
            "flatness_score": safe_float(flatness_score, 50.0),
            "mfcc_mean": [safe_float(v) for v in mfcc_mean.tolist()],
            "mfcc_var": [safe_float(v) for v in mfcc_var.tolist()],
            "mfcc_delta_var": safe_float(mfcc_delta_var),
            "mfcc_score": safe_float(mfcc_score, 50.0),
            "centroid_var": safe_float(centroid_var),
            "bandwidth_mean": safe_float(bandwidth_mean),
            "bandwidth_score": safe_float(bandwidth_score, 50.0),
            "rolloff_var": safe_float(rolloff_var),
            "contrast_mean": safe_float(contrast_mean),
        }

    def _temporal_features(self, y: np.ndarray, sr: int) -> dict:
        """Extract temporal domain features."""
        # Pitch (F0) analysis
        try:
            pyin_result = librosa.pyin(
                y, fmin=50, fmax=500, sr=sr, hop_length=HOP_LENGTH
            )
            f0 = pyin_result[0]
            f0_valid = f0[~np.isnan(f0)] if f0 is not None else np.array([150.0])
        except Exception:
            f0_valid = np.array([150.0])

        if len(f0_valid) > 2:
            pitch_mean = float(np.mean(f0_valid))
            pitch_std = float(np.std(f0_valid))
            pitch_range = float(np.ptp(f0_valid))
            # AI voices often have unnaturally smooth pitch
            pitch_jitter = float(np.mean(np.abs(np.diff(f0_valid))))
            # Very low jitter is suspicious
            pitch_score = np.clip((1.0 - pitch_jitter / (pitch_jitter + 3.0)) * 100, 0, 100)
        else:
            pitch_mean, pitch_std, pitch_range, pitch_jitter = 0, 0, 0, 0
            pitch_score = 50.0

        # Zero-crossing rate
        zcr = librosa.feature.zero_crossing_rate(y, frame_length=FRAME_LENGTH, hop_length=HOP_LENGTH)
        zcr_mean = float(np.mean(zcr))
        zcr_var = float(np.var(zcr))
        # Very regular ZCR can indicate synthetic audio
        zcr_regularity = 1.0 - min(zcr_var / (zcr_mean ** 2 + 1e-6), 1.0)
        zcr_score = np.clip(zcr_regularity * 80, 0, 100)

        # RMS energy
        rms = librosa.feature.rms(y=y, hop_length=HOP_LENGTH)
        rms_var = float(np.var(rms))

        # Tempo
        try:
            tempo_result = librosa.beat.beat_track(y=y, sr=sr)
            tempo = tempo_result[0]
            if isinstance(tempo, np.ndarray):
                tempo_val = safe_float(tempo.flat[0]) if tempo.size > 0 else 0.0
            else:
                tempo_val = safe_float(tempo)
        except Exception:
            tempo_val = 0.0

        return {
            "pitch_mean": safe_float(pitch_mean),
            "pitch_std": safe_float(pitch_std),
            "pitch_range": safe_float(pitch_range),
            "pitch_jitter": safe_float(pitch_jitter),
            "pitch_score": safe_float(pitch_score, 50.0),
            "zcr_mean": safe_float(zcr_mean),
            "zcr_var": safe_float(zcr_var),
            "zcr_score": safe_float(zcr_score, 50.0),
            "rms_var": safe_float(rms_var),
            "tempo": safe_float(tempo_val),
        }

    def _phase_analysis(self, y: np.ndarray, sr: int) -> dict:
        """Analyze phase coherence - key indicator of AI-generated audio."""
        # STFT
        D = librosa.stft(y, n_fft=N_FFT, hop_length=HOP_LENGTH)
        magnitude = np.abs(D)
        phase = np.angle(D)

        # Phase difference between consecutive frames
        phase_diff = np.diff(phase, axis=1)
        # Instantaneous frequency deviation
        ifd = phase_diff - (2 * np.pi * np.arange(phase_diff.shape[0])[:, None] * HOP_LENGTH / N_FFT)
        ifd_wrapped = np.angle(np.exp(1j * ifd))

        # Phase discontinuity measure
        phase_discontinuity = float(np.mean(np.abs(np.diff(ifd_wrapped, axis=1))))

        # Group delay deviation
        gd = -np.diff(phase, axis=0)
        gd_variance = float(np.mean(np.var(gd, axis=1)))

        # AI-generated audio often has smoother phase patterns
        # Lower discontinuity = more suspicious
        phase_smoothness = 1.0 / (phase_discontinuity + 0.01)
        phase_score = np.clip(phase_smoothness * 15, 0, 100)

        # Phase-magnitude coherence
        mag_diff = np.diff(magnitude, axis=1)
        if mag_diff.shape[1] > 0 and ifd_wrapped.shape[1] > 0:
            min_frames = min(mag_diff.shape[1], ifd_wrapped.shape[1])
            coherence_values = []
            for freq_bin in range(0, magnitude.shape[0], 10):
                if freq_bin < mag_diff.shape[0] and freq_bin < ifd_wrapped.shape[0]:
                    c = np.corrcoef(
                        np.abs(mag_diff[freq_bin, :min_frames]),
                        np.abs(ifd_wrapped[freq_bin, :min_frames])
                    )
                    if not np.isnan(c[0, 1]):
                        coherence_values.append(abs(c[0, 1]))
            phase_mag_coherence = float(np.mean(coherence_values)) if coherence_values else 0.5
        else:
            phase_mag_coherence = 0.5

        return {
            "phase_discontinuity": safe_float(phase_discontinuity),
            "group_delay_variance": safe_float(gd_variance),
            "phase_mag_coherence": safe_float(phase_mag_coherence, 0.5),
            "phase_score": safe_float(phase_score, 50.0),
        }

    def _formant_analysis(self, y: np.ndarray, sr: int) -> dict:
        """Analyze formant frequencies for naturalness."""
        # LPC-based formant estimation
        try:
            # Pre-emphasis
            y_preemph = np.append(y[0], y[1:] - 0.97 * y[:-1])

            # Frame the signal
            frame_size = int(0.025 * sr)
            hop = int(0.010 * sr)
            num_frames = max(1, (len(y_preemph) - frame_size) // hop)

            formants_f1, formants_f2, formants_f3 = [], [], []

            for i in range(min(num_frames, 100)):
                start = i * hop
                frame = y_preemph[start:start + frame_size]
                if len(frame) < frame_size:
                    break

                # Apply window
                frame = frame * np.hamming(len(frame))

                # LPC
                order = 2 + sr // 1000
                try:
                    a = librosa.lpc(frame, order=order)
                    roots = np.roots(a)
                    roots = roots[np.imag(roots) >= 0]
                    angles = np.arctan2(np.imag(roots), np.real(roots))
                    freqs = sorted(angles * (sr / (2 * np.pi)))
                    freqs = [f for f in freqs if 90 < f < sr / 2]

                    if len(freqs) >= 3:
                        formants_f1.append(freqs[0])
                        formants_f2.append(freqs[1])
                        formants_f3.append(freqs[2])
                except Exception:
                    continue

            if formants_f1:
                f1_mean = float(np.mean(formants_f1))
                f2_mean = float(np.mean(formants_f2))
                f3_mean = float(np.mean(formants_f3))
                f1_var = float(np.var(formants_f1))
                f2_var = float(np.var(formants_f2))

                # Natural speech has specific formant patterns
                # AI voices often have more regular formant tracks
                formant_variation = (f1_var + f2_var) / 2
                formant_regularity = 1.0 / (formant_variation + 100)
                formant_score = np.clip(formant_regularity * 5000, 0, 100)
            else:
                f1_mean = f2_mean = f3_mean = 0
                f1_var = f2_var = 0
                formant_score = 50.0

        except Exception as e:
            logger.warning(f"Formant analysis failed: {e}")
            f1_mean = f2_mean = f3_mean = 0
            f1_var = f2_var = 0
            formant_score = 50.0

        return {
            "f1_mean": safe_float(f1_mean),
            "f2_mean": safe_float(f2_mean),
            "f3_mean": safe_float(f3_mean),
            "f1_var": safe_float(f1_var),
            "f2_var": safe_float(f2_var),
            "formant_score": safe_float(formant_score, 50.0),
        }

    def _cnn_inference(self, y: np.ndarray, sr: int) -> float:
        """Run CNN model inference on mel-spectrogram."""
        try:
            S = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=N_MELS, hop_length=HOP_LENGTH, n_fft=N_FFT)
            S_db = librosa.power_to_db(S, ref=np.max)

            # Normalize
            S_db = (S_db - S_db.mean()) / (S_db.std() + 1e-6)

            # Resize/pad to fixed size
            target_frames = 128
            if S_db.shape[1] > target_frames:
                S_db = S_db[:, :target_frames]
            elif S_db.shape[1] < target_frames:
                pad_width = target_frames - S_db.shape[1]
                S_db = np.pad(S_db, ((0, 0), (0, pad_width)), mode='constant')

            # To tensor
            x = torch.FloatTensor(S_db).unsqueeze(0).unsqueeze(0).to(self.device)

            with torch.no_grad():
                pred = self.model(x)
                score = pred.item() * 100

            return float(np.clip(score, 0, 100))
        except Exception as e:
            logger.warning(f"CNN inference failed: {e}")
            return 50.0

    def _get_spectrogram_data(self, y: np.ndarray, sr: int) -> list:
        """Generate downsampled spectrogram data for visualization."""
        S = librosa.feature.melspectrogram(y=y, sr=sr, n_mels=64, hop_length=HOP_LENGTH)
        S_db = librosa.power_to_db(S, ref=np.max)

        # Downsample for transmission
        max_frames = 200
        if S_db.shape[1] > max_frames:
            step = S_db.shape[1] // max_frames
            S_db = S_db[:, ::step][:, :max_frames]

        return S_db.tolist()

    def _get_waveform_data(self, y: np.ndarray) -> list:
        """Generate downsampled waveform data for visualization."""
        max_samples = 2000
        if len(y) > max_samples:
            step = len(y) // max_samples
            y_down = y[::step][:max_samples]
        else:
            y_down = y
        return y_down.tolist()
