import { useEffect, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { downloadCleanImage } from '../utils/mediaDownload';

interface ImageLightboxProps {
  src: string | null;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onClose: () => void;
}

export function ImageLightbox({
  src,
  authToken,
  onNotify,
  onClose,
}: ImageLightboxProps) {
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!src) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [src, onClose]);

  if (!src) return null;

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadCleanImage(src, authToken);
      onNotify?.('Original image downloaded.', 'success');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to download image.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-4 right-4 z-[75] flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          aria-label="Download original photo"
          title="Download original photo"
          className="min-h-[44px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          {downloading ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Download className="w-4 h-4 shrink-0" />
          )}
          <span>{downloading ? 'Saving...' : 'Download'}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close image preview"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative inline-block max-w-full max-h-[88vh] rounded-xl overflow-hidden shadow-2xl"
      >
        <img
          src={src}
          alt="Full screen channel alert attachment"
          referrerPolicy="no-referrer"
          className="max-w-full max-h-[88vh] object-contain block"
        />
      </div>
    </div>
  );
}
