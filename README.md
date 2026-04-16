# Deepfake Voice Authenticator

Real-time system for detecting AI-generated voice clones during phone calls. Analyzes audio streams and outputs a **Probability of AI** score from 0-100% with low latency (<500ms).

![Tech Stack](https://img.shields.io/badge/React-18-blue) ![Tech Stack](https://img.shields.io/badge/FastAPI-0.104-green) ![Tech Stack](https://img.shields.io/badge/PyTorch-2.1-red) ![Tech Stack](https://img.shields.io/badge/TailwindCSS-3.4-cyan)

## Architecture

```
┌─────────────────┐     REST/WS     ┌──────────────────────────────┐
│   React + TW    │ ◄─────────────► │      FastAPI Backend         │
│   Dashboard     │                 │                              │
│                 │                 │  ┌─────────────────────────┐ │
│  - Score Gauge  │                 │  │  Audio Analysis Engine  │ │
│  - Waveform     │                 │  │                         │ │
│  - Spectrogram  │                 │  │  - MFCC Extraction      │ │
│  - Alerts       │                 │  │  - Spectral Features    │ │
│  - Mic Record   │                 │  │  - Phase Analysis       │ │
│                 │                 │  │  - Formant Analysis     │ │
└─────────────────┘                 │  │  - CNN Inference        │ │
                                    │  └─────────────────────────┘ │
                                    └──────────────────────────────┘
```

## Features

- **File Upload Analysis** — Upload .wav, .mp3, .ogg, .flac files for batch analysis
- **Live Microphone Recording** — Real-time analysis via WebSocket streaming
- **8-Feature Ensemble Scoring** — MFCCs, spectral flatness, phase coherence, pitch stability, ZCR, formant analysis, spectral bandwidth, CNN model
- **Visual Dashboard** — Score gauge, waveform visualization, mel-spectrogram heatmap, alert panel
- **Low Latency** — Optimized pipeline targeting <500ms per analysis
- **Edge Case Handling** — Short clips (<3s), noise robustness, confidence scoring

## Tech Stack

| Layer    | Technology                                       |
|----------|--------------------------------------------------|
| Frontend | React 18, Tailwind CSS, Lucide Icons, Web Audio API |
| Backend  | FastAPI, Python 3.11, Uvicorn                    |
| AI/ML    | PyTorch, Librosa, Spectrogram CNN, LPC Formants  |
| Infra    | Docker, Docker Compose, WebSockets, Nginx        |

## Quick Start

### Prerequisites

- **Node.js 18+** and **npm**
- **Python 3.10+** and **pip**
- (Optional) **Docker** and **Docker Compose**

### Option 1: Docker Compose (Recommended)

```bash
docker-compose up --build
```

Open http://localhost:3000

### Option 2: Manual Setup

#### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
python main.py
```

Backend runs on http://localhost:8000

#### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on http://localhost:3000

## API Endpoints

| Method | Endpoint          | Description                          |
|--------|-------------------|--------------------------------------|
| GET    | `/api/health`     | Health check and model status        |
| POST   | `/api/analyze`    | Upload audio file for analysis       |
| WS     | `/ws/analyze`     | Real-time streaming via WebSocket    |
| GET    | `/api/demo-analysis` | Demo result for UI testing        |

### POST /api/analyze

```bash
curl -X POST http://localhost:8000/api/analyze \
  -F "file=@sample.wav"
```

**Response:**
```json
{
  "success": true,
  "filename": "sample.wav",
  "result": {
    "score": 42.5,
    "confidence": 0.87,
    "duration": 5.2,
    "latency_ms": 182.3,
    "features": { ... },
    "spectrogram": [...],
    "waveform": [...],
    "alerts": [
      { "level": "safe", "message": "Voice appears authentic (42.5%)" }
    ]
  }
}
```

## Analysis Pipeline

1. **Audio Loading** — Converts to mono 16kHz PCM
2. **Spectral Features** — MFCC variance, spectral flatness/centroid/bandwidth/rolloff
3. **Temporal Features** — F0 pitch analysis, jitter, ZCR regularity
4. **Phase Analysis** — Phase discontinuity, group delay variance, phase-magnitude coherence
5. **Formant Analysis** — LPC-based F1/F2/F3 extraction and naturalness scoring
6. **CNN Inference** — Mel-spectrogram fed through a trained Spectrogram CNN
7. **Ensemble Scoring** — Weighted combination of all feature scores

## CNN Model

Two architectures available in `backend/model.py`:

- **SpectrogramCNN** — Lightweight 6-layer CNN for fast inference
- **DeepSpectrogramCNN** — ResNet-style deeper model for higher accuracy

Train on WaveFake or ASVspoof datasets. Model weights load via `MODEL_PATH` environment variable.

## Project Structure

```
├── backend/
│   ├── main.py              # FastAPI application
│   ├── audio_analyzer.py    # Feature extraction pipeline
│   ├── model.py             # CNN model architectures
│   ├── requirements.txt     # Python dependencies
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.jsx          # Main dashboard
│   │   ├── components/      # UI components
│   │   └── hooks/           # WebSocket & Audio hooks
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

## License

MIT
