import React, { useCallback, useEffect, useState } from 'react';
import { Shield, Activity, Clock, Cpu, Waves } from 'lucide-react';
import ScoreGauge from './components/ScoreGauge';
import WaveformVisualizer from './components/WaveformVisualizer';
import SpectrogramView from './components/SpectrogramView';
import AlertPanel from './components/AlertPanel';
import AudioUploader from './components/AudioUploader';
import FeatureBreakdown from './components/FeatureBreakdown';
import RecordButton from './components/RecordButton';
import useWebSocket from './hooks/useWebSocket';
import useAudioRecorder from './hooks/useAudioRecorder';

export default function App() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const { connected, connect, disconnect, sendAudio, lastResult } = useWebSocket();

  const { recording, start: startRec, stop: stopRec } = useAudioRecorder(
    useCallback((buffer) => sendAudio(buffer), [sendAudio])
  );

  // Update result from WebSocket stream
  useEffect(() => {
    if (lastResult) setResult(lastResult);
  }, [lastResult]);

  const handleRecordStart = () => {
    connect();
    startRec();
  };

  const handleRecordStop = () => {
    stopRec();
    disconnect();
  };

  const loadDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await fetch('/api/demo-analysis');
      const data = await res.json();
      if (data.result) setResult(data.result);
    } catch (e) {
      console.error('Demo load failed:', e);
    }
    setDemoLoading(false);
  };

  const score = result?.score ?? 0;
  const confidence = result?.confidence ?? 0;

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header */}
      <header className="border-b border-gray-800/60 bg-gray-950/80 backdrop-blur-lg sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-600/20 border border-brand-500/30 flex items-center justify-center">
              <Shield className="w-5 h-5 text-brand-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                Deepfake Voice Authenticator
              </h1>
              <p className="text-xs text-gray-500">AI-Generated Voice Detection System</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadDemo}
              disabled={demoLoading}
              className="px-4 py-2 text-sm rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 
                         transition-colors border border-gray-700 disabled:opacity-50"
            >
              {demoLoading ? 'Loading...' : 'Load Demo'}
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-900 border border-gray-800">
              <div className={`w-2 h-2 rounded-full ${result ? 'bg-green-500' : 'bg-gray-600'}`} />
              <span className="text-xs text-gray-400">
                {loading ? 'Analyzing...' : result ? 'Ready' : 'Idle'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* Stats Bar */}
        {result && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <StatCard
              icon={<Activity className="w-4 h-4" />}
              label="AI Score"
              value={`${score.toFixed(1)}%`}
              color={score > 75 ? 'text-red-400' : score > 50 ? 'text-yellow-400' : 'text-green-400'}
            />
            <StatCard
              icon={<Shield className="w-4 h-4" />}
              label="Confidence"
              value={`${(confidence * 100).toFixed(0)}%`}
              color="text-brand-400"
            />
            <StatCard
              icon={<Clock className="w-4 h-4" />}
              label="Latency"
              value={`${result.latency_ms?.toFixed(0) || 0}ms`}
              color="text-gray-300"
            />
            <StatCard
              icon={<Cpu className="w-4 h-4" />}
              label="Duration"
              value={`${result.duration?.toFixed(1) || 0}s`}
              color="text-gray-300"
            />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column - Input Controls */}
          <div className="lg:col-span-4 space-y-6">
            <AudioUploader onAnalysisResult={setResult} onLoading={setLoading} />
            <RecordButton
              recording={recording}
              onStart={handleRecordStart}
              onStop={handleRecordStop}
              wsConnected={connected}
            />
            <AlertPanel alerts={result?.alerts || []} />
          </div>

          {/* Center Column - Score + Viz */}
          <div className="lg:col-span-5 space-y-6">
            {/* Score Gauge */}
            <div className={`glass-card p-8 ${score > 75 ? 'glow-danger' : score < 30 ? 'glow-safe' : 'glow-brand'}`}>
              <ScoreGauge score={score} confidence={confidence} />
            </div>

            {/* Waveform */}
            <WaveformVisualizer data={result?.waveform || []} isRecording={recording} />

            {/* Spectrogram */}
            <SpectrogramView data={result?.spectrogram || []} />
          </div>

          {/* Right Column - Feature Analysis */}
          <div className="lg:col-span-3 space-y-6">
            <FeatureBreakdown featureScores={result?.features?.feature_scores || {}} />

            {/* Metadata */}
            {result && (
              <div className="glass-card p-4">
                <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase">
                  Analysis Details
                </h3>
                <div className="space-y-2 text-xs">
                  <DetailRow label="Pitch Mean" value={`${result.features?.temporal_pitch_mean?.toFixed(1) || 'N/A'} Hz`} />
                  <DetailRow label="Pitch Jitter" value={result.features?.temporal_pitch_jitter?.toFixed(3) || 'N/A'} />
                  <DetailRow label="Spectral Flatness" value={result.features?.spectral_flatness_mean?.toFixed(4) || 'N/A'} />
                  <DetailRow label="Phase Discontinuity" value={result.features?.phase_phase_discontinuity?.toFixed(4) || 'N/A'} />
                  <DetailRow label="F1 Formant" value={`${result.features?.formant_f1_mean?.toFixed(0) || 'N/A'} Hz`} />
                  <DetailRow label="F2 Formant" value={`${result.features?.formant_f2_mean?.toFixed(0) || 'N/A'} Hz`} />
                  <DetailRow label="CNN Score" value={`${result.features?.cnn_score?.toFixed(1) || 'N/A'}%`} />
                </div>
              </div>
            )}

            {/* How it works */}
            {!result && (
              <div className="glass-card p-4">
                <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase flex items-center gap-2">
                  <Waves className="w-4 h-4" />
                  How It Works
                </h3>
                <div className="space-y-3 text-xs text-gray-500">
                  <p>
                    <span className="text-gray-300 font-medium">1. Upload or Record</span> — Submit audio
                    via file upload or live microphone recording.
                  </p>
                  <p>
                    <span className="text-gray-300 font-medium">2. Feature Extraction</span> — MFCCs,
                    spectral features, phase analysis, and formant frequencies are extracted.
                  </p>
                  <p>
                    <span className="text-gray-300 font-medium">3. AI Analysis</span> — A CNN model
                    analyzes mel-spectrograms alongside heuristic feature scoring.
                  </p>
                  <p>
                    <span className="text-gray-300 font-medium">4. Score Output</span> — An ensemble
                    score (0-100%) indicates probability of AI generation.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-800/40 mt-12 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-gray-600">
            Deepfake Voice Authenticator — Built with FastAPI, PyTorch, React & Tailwind
          </p>
          <p className="text-xs text-gray-600">
            Stack: Wav2Vec2 / Librosa / Spectrogram CNN / WebSockets
          </p>
        </div>
      </footer>
    </div>
  );
}

function StatCard({ icon, label, value, color = 'text-white' }) {
  return (
    <div className="glass-card p-3 flex items-center gap-3">
      <div className="p-2 rounded-lg bg-gray-800/50 text-gray-500">{icon}</div>
      <div>
        <p className="text-[10px] text-gray-500 uppercase tracking-wider">{label}</p>
        <p className={`text-lg font-bold tabular-nums ${color}`}>{value}</p>
      </div>
    </div>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="flex justify-between items-center py-1 border-b border-gray-800/40">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-300 font-mono">{value}</span>
    </div>
  );
}
