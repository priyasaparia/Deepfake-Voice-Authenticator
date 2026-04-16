import React, { useEffect, useRef } from 'react';

const COLORMAP = [
  [0, '#0d0221'],
  [0.15, '#0f1b4c'],
  [0.3, '#1a237e'],
  [0.45, '#283593'],
  [0.55, '#5c6bc0'],
  [0.65, '#7986cb'],
  [0.75, '#e65100'],
  [0.85, '#ff6d00'],
  [0.95, '#ffab00'],
  [1, '#fff9c4'],
];

function getColor(value) {
  const v = Math.max(0, Math.min(1, value));
  let lower = COLORMAP[0], upper = COLORMAP[COLORMAP.length - 1];
  for (let i = 0; i < COLORMAP.length - 1; i++) {
    if (v >= COLORMAP[i][0] && v <= COLORMAP[i + 1][0]) {
      lower = COLORMAP[i];
      upper = COLORMAP[i + 1];
      break;
    }
  }
  const t = (v - lower[0]) / (upper[0] - lower[0] || 1);
  return lerpColor(lower[1], upper[1], t);
}

function lerpColor(a, b, t) {
  const ar = parseInt(a.slice(1, 3), 16), ag = parseInt(a.slice(3, 5), 16), ab = parseInt(a.slice(5, 7), 16);
  const br = parseInt(b.slice(1, 3), 16), bg = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

export default function SpectrogramView({ data = [] }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data || data.length === 0) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const nMels = data.length;
    const nFrames = data[0]?.length || 0;

    if (nFrames === 0) return;

    // Find min/max for normalization
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < nMels; i++) {
      for (let j = 0; j < nFrames; j++) {
        const v = data[i][j];
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    const range = max - min || 1;

    const cellW = w / nFrames;
    const cellH = h / nMels;

    for (let i = 0; i < nMels; i++) {
      for (let j = 0; j < nFrames; j++) {
        const normalized = (data[i][j] - min) / range;
        ctx.fillStyle = getColor(normalized);
        // Flip vertically (low freq at bottom)
        ctx.fillRect(j * cellW, (nMels - 1 - i) * cellH, cellW + 0.5, cellH + 0.5);
      }
    }

    // Frequency labels
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '10px monospace';
    ctx.fillText('8kHz', 4, 14);
    ctx.fillText('4kHz', 4, h / 2);
    ctx.fillText('0Hz', 4, h - 4);
  }, [data]);

  return (
    <div className="glass-card p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase">
        Mel Spectrogram
      </h3>
      {data && data.length > 0 ? (
        <canvas
          ref={canvasRef}
          className="w-full rounded-lg"
          style={{ height: '160px' }}
        />
      ) : (
        <div
          className="w-full rounded-lg flex items-center justify-center text-gray-600 text-sm"
          style={{ height: '160px', background: 'rgba(0,0,0,0.2)' }}
        >
          Upload or record audio to view spectrogram
        </div>
      )}
    </div>
  );
}
