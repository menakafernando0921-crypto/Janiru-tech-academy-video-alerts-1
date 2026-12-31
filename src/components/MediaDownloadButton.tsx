import { useState, type MouseEvent } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { downloadCleanImage, downloadVideoMedia } from '../utils/mediaDownload';

interface MediaDownloadButtonProps {
  kind: 'image' | 'video';
  src: string;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  className?: string;
}

export function MediaDownloadButton({
  kind,
  src,
  authToken,
  onNotify,
  className = '',
}: MediaDownloadButtonProps) {
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState<number | null>(null);

  const handleClick = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (downloading) return;

    setDownloading(true);
    setProgressPct(kind === 'video' ? 0 : null);
    try {
      if (kind === 'video') {
        const result = await downloadVideoMedia(src, authToken, (pct) => {
          setProgressPct(pct);
        });
        if (result === 'completed') {
          onNotify?.('Video downloaded.', 'success');
        } else if (result === 'started') {
          onNotify?.('Download started in your browser. You can resume it if interrupted.', 'info');
        }
      } else {
        await downloadCleanImage(src, authToken);
        onNotify?.('Image downloaded.', 'success');
      }
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : kind === 'video'
            ? 'Failed to download video.'
            : 'Failed to download image.',
        'error'
      );
    } finally {
      setDownloading(false);
      setProgressPct(null);
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => void handleClick(e)}
      disabled={downloading}
      aria-label={kind === 'image' ? 'Download original photo' : 'Download video'}
      title={kind === 'image' ? 'Download original photo' : 'Download video'}
      className={`min-h-[38px] min-w-[38px] px-2 py-2 rounded-xl bg-black/60 hover:bg-black/80 text-white backdrop-blur-xs shadow-sm transition-all active:scale-95 disabled:opacity-80 inline-flex items-center justify-center gap-1 cursor-pointer ${className}`}
    >
      {downloading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          {progressPct !== null && (
            <span className="font-mono-tabular text-[11px] font-semibold leading-none">
              {progressPct}%
            </span>
          )}
        </>
      ) : (
        <Download className="w-4 h-4 shrink-0" />
      )}
    </button>
  );
}
