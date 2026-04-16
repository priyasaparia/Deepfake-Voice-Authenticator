import React from 'react';

const FEATURE_LABELS = {
  spectral_flatness: { label: 'Spectral Flatness', desc: 'Uniformity of frequency distribution' },
  mfcc_variance: { label: 'MFCC Variance', desc: 'Mel-frequency cepstral coefficient variation' },
  spectral_bandwidth: { label: 'Spectral Bandwidth', desc: 'Width of frequency spread' },
  phase_coherence: { label: 'Phase Coherence', desc: 'Phase pattern consistency' },
  pitch_stability: { label: 'Pitch Stability', desc: 'Fundamental frequency regularity' },
  zcr_regularity: { label: 'ZCR Regularity', desc: 'Zero-crossing rate uniformity' },
  formant_naturalness: { label: 'Formant Naturalness', desc: 'Formant frequency patterns' },
  cnn_prediction: { label: 'CNN Model', desc: 'Deep learning spectrogram analysis' },
};

function getBarColor(value) {
  if (value > 75) return 'bg-red-500';
  if (value > 50) return 'bg-yellow-500';
  if (value > 25) return 'bg-blue-400';
  return 'bg-green-500';
}

export default function FeatureBreakdown({ featureScores = {} }) {
  const entries = Object.entries(featureScores);
  if (entries.length === 0) return null;

  return (
    <div className="glass-card p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-4 tracking-wider uppercase">
        Feature Analysis
      </h3>
      <div className="space-y-3">
        {entries.map(([key, value]) => {
          const info = FEATURE_LABELS[key] || { label: key, desc: '' };
          const pct = Math.max(0, Math.min(100, value));
          return (
            <div key={key}>
              <div className="flex justify-between items-baseline mb-1">
                <span className="text-xs font-medium text-gray-300">{info.label}</span>
                <span className="text-xs tabular-nums text-gray-500">{pct.toFixed(1)}%</span>
              </div>
              <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${getBarColor(pct)}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              {info.desc && (
                <p className="text-[10px] text-gray-600 mt-0.5">{info.desc}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
