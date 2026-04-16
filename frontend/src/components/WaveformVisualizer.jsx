import React, { useEffect, useRef } from 'react';

export default function WaveformVisualizer({ data = [], isRecording = false }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };
    resize();

    const draw = () => {
      const w = canvas.width / (window.devicePixelRatio || 1);
      const h = canvas.height / (window.devicePixelRatio || 1);
      ctx.clearRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const y = (h / 5) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      if (!data || data.length === 0) {
        // Idle animation
        ctx.strokeStyle = 'rgba(92,124,250,0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
        if (isRecording) animRef.current = requestAnimationFrame(draw);
        return;
      }

      const mid = h / 2;
      const step = w / data.length;

      // Gradient fill
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, 'rgba(92,124,250,0.15)');
      gradient.addColorStop(0.5, 'rgba(92,124,250,0.02)');
      gradient.addColorStop(1, 'rgba(92,124,250,0.15)');

      // Draw fill
      ctx.beginPath();
      ctx.moveTo(0, mid);
      for (let i = 0; i < data.length; i++) {
        ctx.lineTo(i * step, mid + data[i] * mid * 0.9);
      }
      ctx.lineTo(w, mid);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();

      // Draw line
      ctx.beginPath();
      ctx.moveTo(0, mid + data[0] * mid * 0.9);
      for (let i = 1; i < data.length; i++) {
        ctx.lineTo(i * step, mid + data[i] * mid * 0.9);
      }
      ctx.strokeStyle = '#5c7cfa';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glow line
      ctx.strokeStyle = 'rgba(92,124,250,0.4)';
      ctx.lineWidth = 4;
      ctx.filter = 'blur(3px)';
      ctx.beginPath();
      ctx.moveTo(0, mid + data[0] * mid * 0.9);
      for (let i = 1; i < data.length; i++) {
        ctx.lineTo(i * step, mid + data[i] * mid * 0.9);
      }
      ctx.stroke();
      ctx.filter = 'none';
    };

    draw();
    return () => cancelAnimationFrame(animRef.current);
  }, [data, isRecording]);

  return (
    <div className="glass-card p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase">
        Waveform
      </h3>
      <canvas
        ref={canvasRef}
        className="w-full rounded-lg"
        style={{ height: '140px', background: 'rgba(0,0,0,0.2)' }}
      />
      {data.length > 0 && (
        <div className="mt-2 flex justify-between text-xs text-gray-600">
          <span>0s</span>
          <span>{(data.length / 16000).toFixed(1)}s</span>
        </div>
      )}
    </div>
  );
}
