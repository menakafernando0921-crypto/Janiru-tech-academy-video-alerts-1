import { FileText, X } from 'lucide-react';
import {
  formatFileSize,
  getDocumentBadgeStyle,
  getDocumentExtension,
} from '../utils/documentUpload';

interface DocumentAttachmentPreviewProps {
  file: File;
  uploading?: boolean;
  onRemove: () => void;
}

export function DocumentAttachmentPreview({
  file,
  uploading = false,
  onRemove,
}: DocumentAttachmentPreviewProps) {
  const ext = getDocumentExtension(file.name);
  const badge = getDocumentBadgeStyle(ext);

  return (
    <div className="flex items-center justify-between gap-2 bg-white border border-[#D1D7DB] rounded-xl p-1.5">
      <div className="flex items-center gap-2 min-w-0">
        <div
          className={`w-9 h-9 rounded-lg shrink-0 flex flex-col items-center justify-center ${badge.bgClass} ${badge.textClass}`}
          aria-hidden="true"
        >
          <FileText className="w-3.5 h-3.5" />
          <span className="text-[8px] font-bold leading-none mt-0.5">
            {badge.label.slice(0, 4)}
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#111B21] truncate">{file.name}</p>
          <p className="text-[10px] text-[#667781] font-mono-tabular">
            {uploading ? 'Uploading document...' : `${badge.label} · ${formatFileSize(file.size)}`}
          </p>
        </div>
      </div>
      {!uploading && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove attached document"
          className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
