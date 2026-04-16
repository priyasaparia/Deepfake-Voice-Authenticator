import React, { useMemo } from 'react';

export default function ScoreGauge({ score = 0, confidence = 0 }) {
  const radius = 90;
  const stroke = 12;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const progress = (score / 100) * circumference;

  const color = useMemo(() => {
    if (score > 75) return { main: '#fa5252', glow: 'rgba(250,82,82,0.3)', label: 'HIGH RISK' };
    if (score > 50) return { main: '#fcc419', glow: 'rgba(252,196,25,0.3)', label: 'MODERATE' };
    if (score > 25) return { main: '#748ffc', glow: 'rgba(116,143,252,0.3)', label: 'LOW RISK' };
    return { main: '#40c057', glow: 'rgba(64,192,87,0.3)', label: 'AUTHENTIC' };
  }, [score]);

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg width={radius * 2} height={radius * 2} className="transform -rotate-90">
          {/* Background circle */}
          <circle
            cx={radius}
            cy={radius}
            r={normalizedRadius}
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth={stroke}
          />
          {/* Progress arc */}
          <circle
            cx={radius}
            cy={radius}
            r={normalizedRadius}
            fill="none"
            stroke={color.main}
            strokeWidth={stroke}
            strokeDasharray={`${progress} ${circumference - progress}`}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 8px ${color.glow})`,
              transition: 'stroke-dasharray 0.8s ease-out, stroke 0.5s ease',
            }}
          />
        </svg>

        {/* Center content */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm text-gray-400 font-medium tracking-wider">AI PROBABILITY</span>
          <span
            className="text-5xl font-bold tabular-nums"
            style={{ color: color.main, transition: 'color 0.5s ease' }}
          >
            {Math.round(score)}
          </span>
          <span className="text-lg text-gray-400">%</span>
        </div>
      </div>

      {/* Label */}
      <div
        className="mt-4 px-4 py-1.5 rounded-full text-sm font-bold tracking-widest"
        style={{
          color: color.main,
          backgroundColor: `${color.main}15`,
          border: `1px solid ${color.main}30`,
        }}
      >
        {color.label}
      </div>

      {/* Confidence */}
      <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
        <span>Confidence:</span>
        <div className="w-20 h-1.5 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-brand-500 transition-all duration-700"
            style={{ width: `${confidence * 100}%` }}
          />
        </div>
        <span>{(confidence * 100).toFixed(0)}%</span>
      </div>
    </div>
  );
}
