import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Film, Maximize2, Minimize2, Play, RefreshCw } from 'lucide-react';
import { MediaDownloadButton } from './MediaDownloadButton';
import {
  fetchVideoInfo,
  formatMediaBytes,
  formatVideoDuration,
  type VideoInfo,
} from '../utils/mediaDownload';

const SHORT_PREVIEW_MAX_SEC = 300; // 5 minutes

interface VideoWithWebKitFullscreen extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
}

interface ElementWithWebKitFullscreen extends HTMLDivElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface DocumentWithWebKitFullscreen extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface VideoAttachmentPlayerProps {
  src: string;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  maxHeightClass?: string;
  containerClassName?: string;
}

export function VideoAttachmentPlayer({
  src,
  authToken,
  onNotify,
  maxHeightClass = 'max-h-96',
  containerClassName = 'rounded-xl',
}: VideoAttachmentPlayerProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const [missingOnServer, setMissingOnServer] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [durationSec, setDurationSec] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [manualPreviewRequested, setManualPreviewRequested] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    setVideoInfo(null);
    setMissingOnServer(false);
    setPlaybackError(false);
    setDurationSec(null);
    setManualPreviewRequested(false);
    setIsPlaying(false);

    const controller = new AbortController();
    void fetchVideoInfo(src, authToken, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status === 'missing') {
        setMissingOnServer(true);
      } else if (result.status === 'ok') {
        setVideoInfo(result.info);
        if (result.info.durationSec && result.info.durationSec > 0) {
          setDurationSec(result.info.durationSec);
        }
      }
    });

    return () => controller.abort();
  }, [src, authToken]);

  useEffect(() => {
    const doc = document as DocumentWithWebKitFullscreen;
    const handleFsChange = () => {
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const effectiveDuration = durationSec ?? videoInfo?.durationSec ?? null;
  const isLongVideo = effectiveDuration !== null && effectiveDuration >= SHORT_PREVIEW_MAX_SEC;
  const isUnplayableHint = videoInfo !== null && videoInfo.browserPlayable === false;
  const showTapToPreviewGate =
    !missingOnServer && !playbackError && !manualPreviewRequested && (isLongVideo || isUnplayableHint);

  const formattedDuration = formatVideoDuration(effectiveDuration);
  const formattedSize = formatMediaBytes(videoInfo?.sizeBytes);

  const handleRetry = () => {
    setPlaybackError(false);
    setMissingOnServer(false);
    setManualPreviewRequested(true);
    setReloadKey((prev) => prev + 1);
  };

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (el && Number.isFinite(el.duration) && el.duration > 0) {
      setDurationSec(el.duration);
    }
  };

  const handleToggleFullscreen = async () => {
    const doc = document as DocumentWithWebKitFullscreen;
    const videoEl = videoRef.current as VideoWithWebKitFullscreen | null;
    const wrapperEl = wrapperRef.current as ElementWithWebKitFullscreen | null;

    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        return;
      }

      if (wrapperEl?.requestFullscreen) {
        await wrapperEl.requestFullscreen();
        return;
      }
      if (wrapperEl?.webkitRequestFullscreen) {
        await wrapperEl.webkitRequestFullscreen();
        return;
      }
      // iOS Safari native fullscreen support for inline <video>
      if (videoEl?.webkitEnterFullscreen) {
        videoEl.webkitEnterFullscreen();
        return;
      }
    } catch {
      if (videoEl?.webkitEnterFullscreen) {
        try {
          videoEl.webkitEnterFullscreen();
          return;
        } catch {
          // ignore
        }
      }
      onNotify?.('Fullscreen is not supported in this browser view.', 'info');
    }
  };

  const handleStartManualPreview = () => {
    setManualPreviewRequested(true);
    setPlaybackError(false);
    window.setTimeout(() => {
      void videoRef.current?.play().catch(() => {
        // User can tap native play control if autoplay is blocked.
      });
    }, 60);
  };

  return (
    <div
      ref={wrapperRef}
      className={`relative overflow-hidden bg-black ${isFullscreen ? 'flex items-center justify-center w-screen h-screen rounded-none' : containerClassName}`}
    >
      {missingOnServer ? (
        <div className="min-h-[160px] px-4 py-6 pr-14 flex flex-col items-center justify-center text-center gap-2 text-white/90 bg-[#111B21]">
          <AlertCircle className="w-6 h-6 text-rose-400 shrink-0" />
          <p className="text-xs font-medium text-white/90 max-w-xs leading-relaxed">
            Video file is no longer available on the server.
          </p>
        </div>
      ) : playbackError ? (
        <div className="min-h-[160px] px-4 py-6 flex flex-col items-center justify-center text-center gap-2.5 text-white/90 bg-[#111B21]">
          <AlertCircle className="w-6 h-6 text-amber-400 shrink-0" />
          <p className="text-xs font-medium text-white/90 max-w-xs leading-relaxed">
            Could not play video preview right now. Tap Retry or Download to view.
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Preview</span>
          </button>
        </div>
      ) : showTapToPreviewGate ? (
        <div className="min-h-[170px] px-4 py-6 flex flex-col items-center justify-center text-center gap-2.5 text-white/90 bg-[#111B21]">
          <Film className="w-7 h-7 text-[#25D366] shrink-0" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-white">
              {isLongVideo ? `Video (${formattedDuration})` : 'Screen Recording / Video'}
              {formattedSize ? ` · ${formattedSize}` : ''}
            </p>
            <p className="text-[11px] text-white/70 max-w-[240px] leading-relaxed">
              {isUnplayableHint
                ? 'This format may play best after downloading, or you can try streaming preview.'
                : 'Longer than 5 min — tap Play Preview to stream or use Download to save.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleStartManualPreview}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#008069] hover:bg-[#006b58] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Preview</span>
          </button>
        </div>
      ) : (
        <video
          ref={videoRef}
          key={`${src}-${reloadKey}`}
          src={src}
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={handleLoadedMetadata}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onError={() => setPlaybackError(true)}
          className={`w-full block ${isFullscreen ? 'max-h-screen max-w-full object-contain' : maxHeightClass}`}
        />
      )}

      {!missingOnServer && !playbackError && !showTapToPreviewGate && !isPlaying && formattedDuration && (
        <div className="pointer-events-none absolute top-2 left-2 z-[3] px-2 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-white text-[11px] font-mono-tabular font-medium leading-none">
          {formattedDuration}
          {!isLongVideo ? ' · Preview' : ''}
        </div>
      )}

      <div className="absolute top-2 right-2 z-[3] flex items-center gap-1.5">
        {!missingOnServer && !playbackError && !showTapToPreviewGate && (
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Watch video fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs shadow-sm transition-all active:scale-95 inline-flex items-center justify-center cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 shrink-0" />
            ) : (
              <Maximize2 className="w-4 h-4 shrink-0" />
            )}
          </button>
        )}

        {!missingOnServer && (
          <MediaDownloadButton
            kind="video"
            src={src}
            authToken={authToken}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
}
