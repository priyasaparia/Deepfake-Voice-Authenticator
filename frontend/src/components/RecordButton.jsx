import React from 'react';
import { Mic, MicOff, Radio } from 'lucide-react';

export default function RecordButton({
  recording,
  onStart,
  onStop,
  wsConnected,
}) {
  return (
    <div className="glass-card p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase">
        Live Recording
      </h3>
      <div className="flex flex-col items-center gap-4">
        <button
          onClick={recording ? onStop : onStart}
          className={`
            relative w-20 h-20 rounded-full flex items-center justify-center
            transition-all duration-300 group
            ${
              recording
                ? 'bg-red-500/20 border-2 border-red-500 hover:bg-red-500/30'
                : 'bg-brand-500/20 border-2 border-brand-500 hover:bg-brand-500/30'
            }
          `}
        >
          {recording && (
            <span className="absolute inset-0 rounded-full animate-ping bg-red-500/20" />
          )}
          {recording ? (
            <MicOff className="w-8 h-8 text-red-400" />
          ) : (
            <Mic className="w-8 h-8 text-brand-400 group-hover:text-brand-300" />
          )}
        </button>

        <div className="text-center">
          <p className="text-sm font-medium">
            {recording ? (
              <span className="text-red-400 flex items-center gap-2">
                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                Recording...
              </span>
            ) : (
              <span className="text-gray-400">Click to start</span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Radio className={`w-3 h-3 ${wsConnected ? 'text-green-500' : 'text-gray-600'}`} />
          <span className={wsConnected ? 'text-green-500' : 'text-gray-600'}>
            {wsConnected ? 'WebSocket Connected' : 'WebSocket Disconnected'}
          </span>
        </div>
      </div>
    </div>
  );
}
