import { CheckCircle2, Download, FileText, Film, Image as ImageIcon, Loader2, MessageSquare, Mic, Save, X } from 'lucide-react';
import type { BackupSummary } from '../types';

interface AdminBackupModalProps {
  isOpen: boolean;
  summary: BackupSummary | null;
  saving: boolean;
  downloading: boolean;
  onSaveAgain: () => void;
  onDownloadZip: () => void;
  onClose: () => void;
}

export function AdminBackupModal({
  isOpen,
  summary,
  saving,
  downloading,
  onSaveAgain,
  onDownloadZip,
  onClose,
}: AdminBackupModalProps) {
  if (!isOpen) return null;

  const savedLabel = summary
    ? new Date(summary.savedAt).toLocaleString([], {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const counts = summary?.counts;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !downloading) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-black/10 overflow-hidden">
        <div className="bg-[var(--theme-primary)] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h2 id="backup-modal-title" className="text-base font-semibold leading-tight truncate">
                All Chats & Media Saved
              </h2>
              {savedLabel && (
                <p className="text-[11px] text-white/85 font-mono-tabular mt-0.5 truncate">
                  Saved {savedLabel}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup summary"
            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-white/90 hover:bg-white/15 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {counts ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[#E4E7E4] bg-[#F8F9F8] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#54656F]">
                    <MessageSquare className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
                    <span>Messages</span>
                  </div>
                  <p className="text-xl font-bold font-mono-tabular text-[#111B21] mt-1">
                    {counts.messages.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7E4] bg-[#F8F9F8] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#54656F]">
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
                    <span>Photos</span>
                  </div>
                  <p className="text-xl font-bold font-mono-tabular text-[#111B21] mt-1">
                    {counts.photos.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7E4] bg-[#F8F9F8] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#54656F]">
                    <Film className="w-3.5 h-3.5 text-[#027EB5]" />
                    <span>Videos</span>
                  </div>
                  <p className="text-xl font-bold font-mono-tabular text-[#111B21] mt-1">
                    {counts.videos.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7E4] bg-[#F8F9F8] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#54656F]">
                    <Mic className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
                    <span>Audio Clips</span>
                  </div>
                  <p className="text-xl font-bold font-mono-tabular text-[#111B21] mt-1">
                    {counts.audio.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7E4] bg-[#F8F9F8] p-3 col-span-2 sm:col-span-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#54656F]">
                    <FileText className="w-3.5 h-3.5 text-red-600" />
                    <span>Documents / PDFs</span>
                  </div>
                  <p className="text-xl font-bold font-mono-tabular text-[#111B21] mt-1">
                    {(counts.documents ?? 0).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F4F5F3] px-3.5 py-2.5 text-[11px] text-[#3B4A54] space-y-1">
                <div className="flex items-center justify-between">
                  <span>Channel Broadcasts</span>
                  <span className="font-mono-tabular font-semibold">{counts.channelMessages}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Admin Team Chat</span>
                  <span className="font-mono-tabular font-semibold">{counts.adminChatMessages}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Private User Chats</span>
                  <span className="font-mono-tabular font-semibold">{counts.privateChatMessages}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>AI Assistant Chats</span>
                  <span className="font-mono-tabular font-semibold">{counts.aiChatMessages}</span>
                </div>
              </div>

              {counts.missingMedia > 0 && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {counts.missingMedia} referenced media file{counts.missingMedia === 1 ? ' was' : 's were'} no longer available on disk and could not be copied.
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-[#54656F]">
              Saving a snapshot of all channel posts, admin chats, private user messages, AI chats, photos, videos, audio clips, and documents...
            </p>
          )}

          <p className="text-[11px] text-[#54656F] leading-relaxed">
            Everything above is saved securely on the server. Download the ZIP archive to keep a complete offline copy of all messages, photos, videos, audio, and PDF/document files on your device.
          </p>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              disabled={downloading || saving}
              onClick={onDownloadZip}
              className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[var(--theme-primary)] text-white text-xs font-semibold hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {downloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparing ZIP...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Backup (.zip)</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={saving || downloading}
              onClick={onSaveAgain}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D1D7DB] bg-white text-[#111B21] text-xs font-semibold hover:bg-[#F4F5F3] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-[var(--theme-primary)]" />}
              <span>{saving ? 'Saving...' : 'Save Again'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
