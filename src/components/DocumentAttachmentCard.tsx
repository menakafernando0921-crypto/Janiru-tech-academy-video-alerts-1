import { useState } from 'react';
import { Download, Eye, FileText, Loader2 } from 'lucide-react';
import {
  downloadDocumentMedia,
  formatFileSize,
  getDocumentBadgeStyle,
  getDocumentExtension,
  isPdfDocument,
  isValidBroadcastDocumentUrl,
} from '../utils/documentUpload';

interface DocumentAttachmentCardProps {
  url: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  isSelf?: boolean;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onPreviewPdf?: (doc: { url: string; fileName: string; fileSize?: number }) => void;
}

export function DocumentAttachmentCard({
  url,
  fileName,
  fileSize,
  mimeType,
  isSelf = false,
  authToken,
  onNotify,
  onPreviewPdf,
}: DocumentAttachmentCardProps) {
  const [downloading, setDownloading] = useState(false);

  if (!isValidBroadcastDocumentUrl(url)) {
    return null;
  }

  const displayName = (fileName || url.split('/').pop() || 'Document').trim();
  const ext = getDocumentExtension(displayName, url);
  const badge = getDocumentBadgeStyle(ext);
  const sizeLabel = formatFileSize(fileSize);
  const canPreviewPdf = isPdfDocument(displayName, url, mimeType) && Boolean(onPreviewPdf);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadDocumentMedia(url, displayName, authToken);
      onNotify?.('Document downloaded.', 'success');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Failed to download document.',
        'error'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className={`mb-1.5 rounded-xl border px-3 py-2.5 flex items-center gap-2.5 transition-colors ${
        isSelf
          ? 'bg-white/75 border-black/[0.08]'
          : 'bg-[#F8F9FA] border-[#E4E7E4]'
      }`}
    >
      <div
        className={`w-11 h-11 rounded-xl shrink-0 flex flex-col items-center justify-center ${badge.bgClass} ${badge.textClass}`}
        aria-hidden="true"
      >
        <FileText className="w-4 h-4" />
        <span className="text-[9px] font-bold leading-none mt-0.5 tracking-tight">
          {badge.label.slice(0, 4)}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-[#111B21] truncate" title={displayName}>
          {displayName}
        </p>
        <p className="text-[11px] text-[#667781] font-mono-tabular mt-0.5 truncate">
          {badge.label} Document{sizeLabel ? ` · ${sizeLabel}` : ''}
        </p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {canPreviewPdf && (
          <button
            type="button"
            onClick={() => onPreviewPdf?.({ url, fileName: displayName, fileSize })}
            title="Preview PDF"
            aria-label={`Preview ${displayName}`}
            className="min-h-[36px] min-w-[36px] px-2 rounded-lg border border-[#D1D7DB] bg-white hover:bg-[#F0F2F5] text-[#3B4A54] inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">View</span>
          </button>
        )}
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownload()}
          title={`Download ${displayName}`}
          aria-label={`Download ${displayName}`}
          className="min-h-[36px] min-w-[36px] px-2 rounded-lg bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 text-white inline-flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
        >
          {downloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
