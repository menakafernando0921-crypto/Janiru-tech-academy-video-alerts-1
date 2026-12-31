import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, Square, Trash2, X } from 'lucide-react';
import { MAX_AUDIO_DURATION_SEC } from '../types';
import {
  type AudioAttachmentDraft,
  extensionForAudioMime,
  pickSupportedRecordingMimeType,
  probeAudioDurationSeconds,
  validateAndPrepareAudioFile,
} from '../utils/audioUpload';
import { formatAudioClock } from '../utils/formatters';
import { AudioClipPlayer } from './AudioClipPlayer';

interface UseAudioRecorderOptions {
  onAttached: (draft: AudioAttachmentDraft) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const DEFAULT_LEVELS = [18, 28, 22, 34, 24, 30, 20, 32, 26, 22, 28, 18];

export function useAudioRecorder({ onAttached, onNotify }: UseAudioRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [levels, setLevels] = useState<number[]>(DEFAULT_LEVELS);
  const [processingAudio, setProcessingAudio] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const startedAtRef = useRef(0);
  const tickTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stopTracksAndTimers = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setLevels(DEFAULT_LEVELS);
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore unmount stop failure
        }
      }
      stopTracksAndTimers();
    };
  }, [stopTracksAndTimers]);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    try {
      rec.stop();
    } catch {
      stopTracksAndTimers();
      setIsRecording(false);
    }
  }, [stopTracksAndTimers]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop failure
      }
    }
    stopTracksAndTimers();
    chunksRef.current = [];
    setIsRecording(false);
    setRecordingSec(0);
  }, [stopTracksAndTimers]);

  const startRecording = useCallback(async () => {
    if (isRecording || processingAudio) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      onNotify(
        'Voice recording is unavailable in this browser. You can still upload an audio file.',
        'error'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const preferredMime = pickSupportedRecordingMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const measuredElapsed = Math.max(
          1,
          Math.min(MAX_AUDIO_DURATION_SEC, Math.round((Date.now() - startedAtRef.current) / 1000))
        );
        const rawMime = recorder.mimeType || preferredMime || 'audio/webm';
        const parts = chunksRef.current;
        chunksRef.current = [];
        stopTracksAndTimers();
        setIsRecording(false);
        setRecordingSec(0);

        if (wasCancelled || parts.length === 0) return;

        const blob = new Blob(parts, { type: rawMime });
        if (blob.size === 0) {
          onNotify('Recorded voice note was empty. Please try again.', 'error');
          return;
        }

        const ext = extensionForAudioMime(rawMime);
        const fileName = `voice-note-${Date.now()}.${ext}`;
        const previewUrl = URL.createObjectURL(blob);

        let durationSec = measuredElapsed;
        try {
          const probed = await probeAudioDurationSeconds(previewUrl);
          if (Number.isFinite(probed) && probed > 0) {
            durationSec = Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, Math.round(probed)));
          }
        } catch {
          // Use measured timer duration fallback
        }

        onAttached({
          blob,
          fileName,
          mimeType: rawMime.split(';')[0] || 'audio/webm',
          previewUrl,
          durationSec,
          sourceType: 'recorded',
        });
      };

      // Live visualizer via Web Audio AnalyserNode (optional best-effort)
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          source.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);

          const updateMeter = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteFrequencyData(bins);
            const nextBars: number[] = [];
            for (let i = 0; i < 12; i += 1) {
              const rawVal = bins[i % bins.length] ?? 0;
              nextBars.push(Math.max(16, Math.min(100, Math.round((rawVal / 255) * 100))));
            }
            setLevels(nextBars);
            rafRef.current = window.requestAnimationFrame(updateMeter);
          };
          rafRef.current = window.requestAnimationFrame(updateMeter);
        }
      } catch {
        // Visualizer is optional; recording continues cleanly
      }

      startedAtRef.current = Date.now();
      setRecordingSec(0);
      setIsRecording(true);
      recorder.start(250);

      tickTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        if (elapsed >= MAX_AUDIO_DURATION_SEC) {
          setRecordingSec(MAX_AUDIO_DURATION_SEC);
          onNotify('Reached the 2-minute limit. Voice note saved for preview.', 'info');
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
          return;
        }
        setRecordingSec(elapsed);
      }, 250);
    } catch (err) {
      stopTracksAndTimers();
      setIsRecording(false);
      const message =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ? 'Microphone access was blocked. Allow microphone permission or upload an audio file instead.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No microphone detected on this device. You can upload an audio file instead.'
            : 'Could not start voice recording.';
      onNotify(message, 'error');
    }
  }, [isRecording, onAttached, onNotify, processingAudio, stopTracksAndTimers]);

  const handleAudioFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setProcessingAudio(true);
      try {
        const draft = await validateAndPrepareAudioFile(file);
        onAttached(draft);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load audio file.', 'error');
      } finally {
        setProcessingAudio(false);
      }
    },
    [onAttached, onNotify]
  );

  return {
    isRecording,
    recordingSec,
    levels,
    processingAudio,
    startRecording,
    stopRecording,
    cancelRecording,
    handleAudioFileSelected,
  };
}

interface AudioRecordingBannerProps {
  recordingSec: number;
  levels: number[];
  onCancel: () => void;
  onStop: () => void;
}

export function AudioRecordingBanner({
  recordingSec,
  levels,
  onCancel,
  onStop,
}: AudioRecordingBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-between gap-2.5 bg-white border border-red-200 rounded-xl px-3 py-2 shadow-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
        <span className="font-mono-tabular text-xs font-semibold text-[#111B21] shrink-0">
          {formatAudioClock(recordingSec)} / 2:00
        </span>
        <div className="hidden xs:flex sm:flex items-center gap-[2px] h-5 flex-1 max-w-[160px]" aria-hidden="true">
          {levels.map((pct, i) => (
            <span
              key={i}
              style={{ height: `${pct}%` }}
              className="flex-1 rounded-full bg-red-500/75 transition-all duration-100"
            />
          ))}
        </div>
        <span className="text-[11px] text-[#54656F] truncate">Recording voice...</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel voice recording"
          title="Discard recording"
          className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-[#D1D7DB] text-[#667781] hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onStop}
          aria-label="Stop recording and preview"
          className="min-h-[44px] px-3 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>Stop</span>
        </button>
      </div>
    </div>
  );
}

interface AudioAttachmentPreviewProps {
  draft: AudioAttachmentDraft;
  uploading?: boolean;
  onRemove: () => void;
}

export function AudioAttachmentPreview({
  draft,
  uploading = false,
  onRemove,
}: AudioAttachmentPreviewProps) {
  return (
    <div className="bg-white border border-[#D1D7DB] rounded-xl p-2 flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <AudioClipPlayer
          src={draft.previewUrl}
          durationSec={draft.durationSec}
          label={
            uploading
              ? 'Uploading audio clip...'
              : draft.sourceType === 'recorded'
                ? 'Recorded voice note'
                : draft.fileName
          }
        />
      </div>
      {!uploading && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove attached audio clip"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#667781] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

interface AudioComposerButtonsProps {
  inputId: string;
  isRecording: boolean;
  processingAudio: boolean;
  disabled?: boolean;
  showLabels?: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onFileSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function AudioComposerButtons({
  inputId,
  isRecording,
  processingAudio,
  disabled = false,
  showLabels = false,
  onStartRecording,
  onStopRecording,
  onFileSelected,
}: AudioComposerButtonsProps) {
  return (
    <>
      <button
        type="button"
        disabled={disabled || processingAudio}
        onClick={isRecording ? onStopRecording : onStartRecording}
        title={isRecording ? 'Stop voice recording' : 'Record voice note (max 2 min)'}
        aria-label={isRecording ? 'Stop voice recording' : 'Record voice note'}
        className={`min-h-[44px] ${
          showLabels ? 'px-3' : 'min-w-[44px]'
        } rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
          isRecording
            ? 'border-red-300 bg-red-50 text-red-600'
            : 'border-[#D1D7DB] bg-white text-rose-600 hover:bg-[#F8F9F8]'
        }`}
      >
        {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
        {showLabels && <span>{isRecording ? 'Stop' : 'Voice'}</span>}
      </button>

      <input
        type="file"
        id={inputId}
        accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.webm,.flac"
        onChange={onFileSelected}
        disabled={disabled || isRecording || processingAudio}
        className="hidden"
      />
      <label
        htmlFor={inputId}
        title="Attach audio file (max 2 min)"
        aria-label="Attach audio file"
        className={`min-h-[44px] ${
          showLabels ? 'px-3' : 'min-w-[44px]'
        } rounded-xl border border-[#D1D7DB] bg-white text-xs font-medium text-amber-700 hover:bg-[#F8F9F8] inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
          disabled || isRecording || processingAudio
            ? 'opacity-50 pointer-events-none'
            : 'cursor-pointer'
        }`}
      >
        <AudioLines className="w-4 h-4" />
        {showLabels && <span className="text-[#3B4A54]">{processingAudio ? 'Reading...' : 'Audio'}</span>}
      </label>
    </>
  );
}
