import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Pause, Play, Volume2 } from 'lucide-react';
import {
  claimActiveAudioPlayback,
  releaseActiveAudioPlayback,
} from '../utils/audioUpload';
import { formatAudioClock } from '../utils/formatters';

interface AudioClipPlayerProps {
  src: string;
  durationSec?: number;
  isSelf?: boolean;
  label?: string;
}

const SPEED_OPTIONS = [1, 1.5, 2] as const;

// Deterministic subtle bar heights for compact voice-note waveform visual
const WAVE_BARS = [
  32, 56, 44, 78, 92, 62, 48, 84, 68, 40, 74, 96, 58, 42, 70, 86, 54, 38, 66, 82, 50, 72, 46, 60,
];

export function AudioClipPlayer({
  src,
  durationSec,
  isSelf = false,
  label,
}: AudioClipPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [loadedDuration, setLoadedDuration] = useState<number>(
    durationSec && durationSec > 0 ? durationSec : 0
  );
  const [speedIndex, setSpeedIndex] = useState(0);
  const [hasError, setHasError] = useState(false);

  const effectiveDuration = useMemo(() => {
    if (Number.isFinite(loadedDuration) && loadedDuration > 0) return loadedDuration;
    if (durationSec && Number.isFinite(durationSec) && durationSec > 0) return durationSec;
    return 0;
  }, [loadedDuration, durationSec]);

  useEffect(() => {
    setHasError(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setLoadedDuration(durationSec && durationSec > 0 ? durationSec : 0);
  }, [src, durationSec]);

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) {
        releaseActiveAudioPlayback(el);
        el.pause();
      }
    };
  }, []);

  const playbackRate = SPEED_OPTIONS[speedIndex];

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || hasError) return;
    if (isPlaying) {
      audio.pause();
      return;
    }
    claimActiveAudioPlayback(audio);
    audio.playbackRate = playbackRate;
    setIsBuffering(true);
    try {
      await audio.play();
    } catch {
      setIsPlaying(false);
      setIsBuffering(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const nextTime = Number(e.target.value);
    if (!Number.isFinite(nextTime)) return;
    setCurrentTime(nextTime);
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.min(audio.duration, Math.max(0, nextTime));
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIndex + 1) % SPEED_OPTIONS.length;
    setSpeedIndex(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[nextIdx];
    }
  };

  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  if (hasError) {
    return (
      <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-black/10 bg-[#F8F9FA] px-3 py-2.5 text-xs text-[#667781]">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
        <span>Audio clip unavailable</span>
      </div>
    );
  }

  return (
    <div
      className={`mb-1.5 rounded-xl border px-2.5 py-2 transition-colors ${
        isSelf
          ? 'bg-white/65 border-black/[0.08]'
          : 'bg-[#F8F9FA] border-[#E4E7E4]'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setLoadedDuration(d);
          }
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setLoadedDuration(d);
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          setIsBuffering(false);
        }}
        onPlaying={() => {
          setIsBuffering(false);
        }}
        onWaiting={() => {
          setIsBuffering(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          if (audioRef.current) {
            releaseActiveAudioPlayback(audioRef.current);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setCurrentTime(0);
          if (audioRef.current) {
            audioRef.current.currentTime = 0;
            releaseActiveAudioPlayback(audioRef.current);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onError={() => {
          setHasError(true);
          setIsPlaying(false);
          setIsBuffering(false);
        }}
      />

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={isPlaying ? 'Pause audio clip' : 'Play audio clip'}
          className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer shadow-xs"
        >
          {isBuffering && !isPlaying ? (
            <Volume2 className="w-4 h-4 animate-pulse" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          {label && (
            <p className="text-[11px] font-medium text-[#3B4A54] truncate leading-none">
              {label}
            </p>
          )}

          <div className="relative h-6 flex items-center">
            <div
              className="w-full h-5 flex items-center justify-between gap-[2px] pointer-events-none"
              aria-hidden="true"
            >
              {WAVE_BARS.map((heightPct, idx) => {
                const barThreshold = ((idx + 1) / WAVE_BARS.length) * 100;
                const filled = progressPct >= barThreshold - 100 / WAVE_BARS.length / 2;
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={`flex-1 rounded-full transition-colors duration-150 ${
                      filled ? 'bg-[var(--theme-primary)]' : 'bg-[#CBD2D9]'
                    }`}
                  />
                );
              })}
            </div>

            <input
              type="range"
              min={0}
              max={effectiveDuration > 0 ? effectiveDuration : 1}
              step={0.1}
              value={Math.min(currentTime, effectiveDuration > 0 ? effectiveDuration : 1)}
              onChange={handleSeek}
              aria-label="Seek audio position"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#54656F] font-mono-tabular leading-none">
            <span>
              {formatAudioClock(currentTime)}
              {effectiveDuration > 0 ? ` / ${formatAudioClock(effectiveDuration)}` : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCycleSpeed}
          title="Change playback speed"
          aria-label={`Playback speed ${playbackRate}x`}
          className="min-h-[44px] min-w-[44px] px-2 rounded-lg text-[11px] font-mono-tabular font-semibold text-[#3B4A54] hover:bg-black/[0.06] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
        >
          {playbackRate}x
        </button>
      </div>
    </div>
  );
}
