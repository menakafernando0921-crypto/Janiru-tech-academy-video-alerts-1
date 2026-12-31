import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { downloadDocumentMedia, formatFileSize } from '../utils/documentUpload';

export interface PdfPreviewTarget {
  url: string;
  fileName: string;
  fileSize?: number;
}

interface DocumentPreviewModalProps {
  document: PdfPreviewTarget | null;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onClose: () => void;
}

export function DocumentPreviewModal({
  document: docTarget,
  authToken,
  onNotify,
  onClose,
}: DocumentPreviewModalProps) {
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!docTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [docTarget, onClose]);

  if (!docTarget) return null;

  const sizeLabel = formatFileSize(docTarget.fileSize);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadDocumentMedia(docTarget.url, docTarget.fileName, authToken);
      onNotify?.('PDF downloaded.', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Failed to download PDF.',
        'error'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 flex flex-col p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF preview: ${docTarget.fileName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl mx-auto flex-1 min-h-0 bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <header className="bg-[#111B21] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-red-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{docTarget.fileName}</p>
              <p className="text-[11px] text-white/75 font-mono-tabular">
                PDF Preview{sizeLabel ? ` · ${sizeLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="min-h-[36px] px-3 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF preview"
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 bg-[#E9EDEF]">
          <iframe
            src={docTarget.url}
            title={docTarget.fileName}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
