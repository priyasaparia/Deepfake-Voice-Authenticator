import React, { useCallback, useRef, useState } from 'react';
import { Upload, FileAudio, X, Loader2 } from 'lucide-react';

export default function AudioUploader({ onAnalysisResult, onLoading }) {
  const [dragOver, setDragOver] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const ACCEPTED = '.wav,.mp3,.ogg,.flac,.webm,.m4a';

  const handleFile = useCallback(
    async (f) => {
      if (!f) return;
      setFile(f);
      setError(null);
      setUploading(true);
      onLoading?.(true);

      const formData = new FormData();
      formData.append('file', f);

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: res.statusText }));
          throw new Error(err.detail || 'Upload failed');
        }

        const data = await res.json();
        onAnalysisResult?.(data.result);
      } catch (e) {
        setError(e.message);
        onAnalysisResult?.(null);
      } finally {
        setUploading(false);
        onLoading?.(false);
      }
    },
    [onAnalysisResult, onLoading]
  );

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files?.[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  const clearFile = () => {
    setFile(null);
    setError(null);
    onAnalysisResult?.(null);
  };

  return (
    <div className="glass-card p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-3 tracking-wider uppercase">
        Upload Audio
      </h3>

      {!file ? (
        <div
          className={`
            relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer
            transition-all duration-200
            ${
              dragOver
                ? 'border-brand-500 bg-brand-500/5'
                : 'border-gray-700 hover:border-gray-600 hover:bg-gray-800/30'
            }
          `}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED}
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Upload className="w-10 h-10 mx-auto mb-3 text-gray-500" />
          <p className="text-sm text-gray-400">
            <span className="text-brand-400 font-medium">Click to upload</span> or drag & drop
          </p>
          <p className="text-xs text-gray-600 mt-1">WAV, MP3, OGG, FLAC, WebM (max 50MB)</p>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/40 border border-gray-700/50">
          <FileAudio className="w-8 h-8 text-brand-400 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{file.name}</p>
            <p className="text-xs text-gray-500">
              {(file.size / 1024 / 1024).toFixed(2)} MB
            </p>
          </div>
          {uploading ? (
            <Loader2 className="w-5 h-5 text-brand-400 animate-spin" />
          ) : (
            <button
              onClick={clearFile}
              className="p-1.5 rounded-lg hover:bg-gray-700/50 text-gray-500 hover:text-gray-300 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}
    </div>
  );
}
