"""
Deepfake Voice Authenticator - FastAPI Backend

Endpoints:
  POST /api/analyze       - Upload audio file for analysis
  WS   /ws/analyze        - Real-time streaming analysis via WebSocket
  GET  /api/health        - Health check
  GET  /api/demo-analysis - Demo analysis with synthetic data
"""

import json
import logging
import math
import os
import time
import traceback
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from audio_analyzer import AudioAnalyzer


class SafeJSONEncoder(json.JSONEncoder):
    """JSON encoder that handles numpy types, NaN, and Inf."""
    def default(self, obj):
        if isinstance(obj, (np.integer,)):
            return int(obj)
        if isinstance(obj, (np.floating,)):
            val = float(obj)
            if math.isnan(val) or math.isinf(val):
                return 0.0
            return val
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        if isinstance(obj, (np.bool_,)):
            return bool(obj)
        return super().default(obj)


def safe_json(data: dict) -> dict:
    """Round-trip through JSON to ensure all values are serializable."""
    text = json.dumps(data, cls=SafeJSONEncoder)
    return json.loads(text)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

analyzer: AudioAnalyzer = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global analyzer
    model_path = os.environ.get("MODEL_PATH", None)
    analyzer = AudioAnalyzer(model_path=model_path)
    logger.info("AudioAnalyzer loaded successfully")
    yield
    logger.info("Shutting down")


app = FastAPI(
    title="Deepfake Voice Authenticator",
    description="Real-time AI-generated voice detection API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB
ALLOWED_TYPES = {
    "audio/wav", "audio/x-wav", "audio/wave",
    "audio/mpeg", "audio/mp3",
    "audio/ogg", "audio/flac",
    "audio/webm", "audio/x-m4a",
    "application/octet-stream",
}


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "model_loaded": analyzer.model_loaded if analyzer else False,
        "device": str(analyzer.device) if analyzer else "unknown",
    }


@app.post("/api/analyze")
async def analyze_audio(file: UploadFile = File(...)):
    """Analyze an uploaded audio file for AI-generated voice."""
    if not analyzer:
        raise HTTPException(503, "Analyzer not initialized")

    content_type = file.content_type or "application/octet-stream"
    if content_type not in ALLOWED_TYPES:
        ext = os.path.splitext(file.filename or "")[1].lower()
        if ext not in {".wav", ".mp3", ".ogg", ".flac", ".webm", ".m4a"}:
            raise HTTPException(400, f"Unsupported audio format: {content_type}")

    audio_bytes = await file.read()
    if len(audio_bytes) > MAX_FILE_SIZE:
        raise HTTPException(413, "File too large (max 50MB)")

    if len(audio_bytes) < 100:
        raise HTTPException(400, "File too small or empty")

    try:
        result = analyzer.analyze_file(audio_bytes, file.filename or "audio.wav")
        payload = safe_json({
            "success": True,
            "filename": file.filename,
            "result": result.to_dict(),
        })
        return JSONResponse(content=payload)
    except Exception as e:
        tb = traceback.format_exc()
        logger.error(f"Analysis error: {e}\n{tb}")
        raise HTTPException(500, f"Analysis failed: {str(e)}")


@app.websocket("/ws/analyze")
async def websocket_analyze(websocket: WebSocket):
    """Real-time audio analysis via WebSocket.

    Protocol:
      Client sends: binary audio chunks (float32 PCM, 16kHz)
      Server responds: JSON analysis results
    """
    await websocket.accept()
    logger.info("WebSocket client connected")

    try:
        while True:
            data = await websocket.receive()

            if "bytes" in data:
                audio_chunk = data["bytes"]
                if len(audio_chunk) < 1600:  # Less than 0.1s at 16kHz
                    await websocket.send_json({
                        "status": "waiting",
                        "message": "Buffering audio..."
                    })
                    continue

                try:
                    result = analyzer.analyze_stream(audio_chunk)
                    await websocket.send_json({
                        "status": "result",
                        "result": result.to_dict(),
                    })
                except Exception as e:
                    logger.error(f"Stream analysis error: {e}")
                    await websocket.send_json({
                        "status": "error",
                        "message": str(e),
                    })

            elif "text" in data:
                msg = json.loads(data["text"])
                if msg.get("type") == "ping":
                    await websocket.send_json({"type": "pong"})
                elif msg.get("type") == "config":
                    await websocket.send_json({
                        "type": "config_ack",
                        "sample_rate": 16000,
                        "chunk_size": 16000,  # 1 second chunks
                    })

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}", exc_info=True)


@app.get("/api/demo-analysis")
async def demo_analysis():
    """Return a demo analysis result for UI testing."""
    np.random.seed(42)
    score = float(np.random.uniform(20, 85))
    duration = 5.2

    # Generate synthetic spectrogram data
    spec = np.random.randn(64, 100).tolist()
    wave = (np.sin(np.linspace(0, 50 * np.pi, 2000)) * 0.5 +
            np.random.randn(2000) * 0.1).tolist()

    return {
        "success": True,
        "filename": "demo_audio.wav",
        "result": {
            "score": round(score, 1),
            "confidence": 0.87,
            "duration": duration,
            "latency_ms": 142.5,
            "features": {
                "spectral_flatness_mean": 0.032,
                "spectral_mfcc_score": 45.2,
                "temporal_pitch_mean": 185.3,
                "temporal_pitch_jitter": 2.1,
                "phase_phase_discontinuity": 0.45,
                "formant_f1_mean": 520.0,
                "formant_f2_mean": 1480.0,
                "cnn_score": score * 0.9,
                "feature_scores": {
                    "spectral_flatness": 35.2,
                    "mfcc_variance": 42.1,
                    "spectral_bandwidth": 28.5,
                    "phase_coherence": 55.8,
                    "pitch_stability": 38.7,
                    "zcr_regularity": 22.3,
                    "formant_naturalness": 31.4,
                    "cnn_prediction": score * 0.9,
                },
            },
            "spectrogram": spec,
            "waveform": wave,
            "alerts": [
                {"level": "warning" if score > 50 else "safe",
                 "message": f"Demo analysis: score={score:.1f}%"},
            ],
        },
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port, log_level="info")
