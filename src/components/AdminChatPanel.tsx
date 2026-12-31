import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  FileText,
  Film,
  ImagePlus,
  MessageCircle,
  MessageSquare,
  Pin,
  PinOff,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { AdminChatMessage } from '../types';
import {
  compressImageFile,
  formatAudioClock,
  formatMessageTime,
  isAllowedVideoFile,
  isSafeHttpUrl,
  isValidBroadcastAudioUrl,
  isValidBroadcastVideoUrl,
  isValidImageSource,
  parseTextSegments,
  VIDEO_FILE_INPUT_ACCEPT,
} from '../utils/formatters';
import { uploadAudioClip, type AudioAttachmentDraft } from '../utils/audioUpload';
import {
  DOCUMENT_FILE_INPUT_ACCEPT,
  isValidBroadcastDocumentUrl,
  uploadDocumentFile,
  validateDocumentFile,
} from '../utils/documentUpload';
import { subscribeToStreamEvent } from '../utils/streamClient';
import { uploadVideoFileChunked } from '../utils/videoUpload';
import { useAppearance } from '../utils/appearanceContext';
import { AiAssistantView } from './AiAssistantView';
import { AudioClipPlayer } from './AudioClipPlayer';
import {
  AudioAttachmentPreview,
  AudioComposerButtons,
  AudioRecordingBanner,
  useAudioRecorder,
} from './AudioRecorderControl';
import { DocumentAttachmentCard } from './DocumentAttachmentCard';
import { DocumentAttachmentPreview } from './DocumentAttachmentPreview';
import type { PdfPreviewTarget } from './DocumentPreviewModal';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import { MediaDownloadButton } from './MediaDownloadButton';
import { PinnedMessagesBar, type PinnedBarItem } from './PinnedMessagesBar';
import { SupportChatView } from './SupportChatView';
import { VideoAttachmentPlayer } from './VideoAttachmentPlayer';
import { WallpaperVideoLayer } from './WallpaperVideoLayer';

interface AdminChatPanelProps {
  adminToken: string;
  onSessionExpired: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onImageClick: (src: string, options?: { alreadyWatermarked?: boolean }) => void;
  onPreviewPdf?: (doc: PdfPreviewTarget) => void;
}

const ADMIN_NAME_KEY = 'jta_admin_chat_name';

function getSavedAdminName(): string {
  try {
    return localStorage.getItem(ADMIN_NAME_KEY) || 'Admin';
  } catch {
    return 'Admin';
  }
}

export function AdminChatPanel({
  adminToken,
  onSessionExpired,
  onNotify,
  onImageClick,
  onPreviewPdf,
}: AdminChatPanelProps) {
  const appearance = useAppearance();
  const isVideoWallpaper = appearance.wallpaperId === 'custom-video';
  const [activePanel, setActivePanel] = useState<'none' | 'admin-chat' | 'user-chat' | 'ai'>('none');
  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [senderName, setSenderName] = useState<string>(() => getSavedAdminName());
  const [draft, setDraft] = useState('');
  const [imageData, setImageData] = useState('');
  const [imageLabel, setImageLabel] = useState('');
  const [processingImage, setProcessingImage] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [audioDraft, setAudioDraft] = useState<AudioAttachmentDraft | null>(null);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [showScheduler, setShowScheduler] = useState(false);
  const [scheduleInput, setScheduleInput] = useState('');
  const [showQueue, setShowQueue] = useState(false);
  const [sending, setSending] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const activePanelRef = useRef(activePanel);
  activePanelRef.current = activePanel;
  const knownIdsRef = useRef<Set<string> | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const messageNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());

  const fetchAdminChat = useCallback(async () => {
    try {
      const res = await fetch('/api/admin-chat', {
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) return;

      const data = (await res.json()) as { messages: AdminChatMessage[] };
      const list = Array.isArray(data.messages) ? data.messages : [];
      const sorted = list
        .slice()
        .sort((a, b) => (a.publishAt || a.createdAt) - (b.publishAt || b.createdAt));
      setMessages(sorted);
      setLoading(false);

      if (knownIdsRef.current === null) {
        knownIdsRef.current = new Set(sorted.filter((m) => m.published).map((m) => m.id));
      } else {
        let added = 0;
        for (const m of sorted) {
          if (m.published && !knownIdsRef.current.has(m.id)) {
            added += 1;
            knownIdsRef.current.add(m.id);
          }
        }
        if (added > 0 && activePanelRef.current !== 'admin-chat') {
          setUnreadCount((prev) => prev + added);
        }
      }
    } catch {
      setLoading(false);
    }
  }, [adminToken, onSessionExpired]);

  const handleManualRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await fetchAdminChat();
    } finally {
      setRefreshing(false);
    }
  }, [fetchAdminChat, refreshing]);

  useEffect(() => {
    void fetchAdminChat();
  }, [fetchAdminChat]);

  useEffect(() => {
    const unsubAdminChat = subscribeToStreamEvent('admin-chat', () => {
      void fetchAdminChat();
    });
    const unsubConnected = subscribeToStreamEvent('connected', () => {
      void fetchAdminChat();
    });
    return () => {
      unsubAdminChat();
      unsubConnected();
    };
  }, [fetchAdminChat]);

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchAdminChat();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [fetchAdminChat]);

  useEffect(() => {
    const intervalMs = activePanel === 'admin-chat' ? 2000 : 5000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAdminChat();
      }
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [activePanel, fetchAdminChat]);

  const deliveredMessages = useMemo(
    () => messages.filter((m) => m.published),
    [messages]
  );

  const scheduledMessages = useMemo(
    () => messages.filter((m) => !m.published),
    [messages]
  );

  const pinnedItems = useMemo<PinnedBarItem[]>(() => {
    return deliveredMessages
      .filter((m) => Boolean(m.pinned))
      .slice()
      .sort((a, b) => (b.pinnedAt ?? b.publishAt) - (a.pinnedAt ?? a.publishAt))
      .map((m) => ({
        id: m.id,
        senderLabel: m.senderName,
        previewText:
          m.text?.trim() ||
          (m.documentUrl
            ? `[Document: ${m.documentName || 'File'}]`
            : m.audioUrl
              ? m.audioDurationSec
                ? `[Audio Clip · ${formatAudioClock(m.audioDurationSec)}]`
                : '[Audio Clip]'
              : m.videoUrl
                ? '[Video]'
                : '[Image]'),
        pinnedAt: m.pinnedAt ?? m.publishAt,
        canUnpin: true,
      }));
  }, [deliveredMessages]);

  const registerNode = useCallback((id: string, node: HTMLDivElement | null) => {
    if (node) {
      messageNodesRef.current.set(id, node);
    } else {
      messageNodesRef.current.delete(id);
    }
  }, []);

  const handleJumpToMessage = useCallback(
    (targetId: string) => {
      const node = messageNodesRef.current.get(targetId);
      if (!node) {
        onNotify('Pinned message is not available in the view.', 'info');
        return;
      }
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(targetId);
      window.setTimeout(() => {
        setHighlightedId((curr) => (curr === targetId ? null : curr));
      }, 2000);
    },
    [onNotify]
  );

  useEffect(() => {
    if (activePanel === 'admin-chat') {
      setUnreadCount(0);
      void fetchAdminChat();
    }
  }, [activePanel, fetchAdminChat]);

  useEffect(() => {
    if (activePanel === 'admin-chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activePanel, deliveredMessages.length]);

  useEffect(() => {
    if (activePanel === 'none') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePanel('none');
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activePanel]);

  const handleSenderNameChange = (val: string) => {
    setSenderName(val);
    try {
      localStorage.setItem(ADMIN_NAME_KEY, val);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  useEffect(() => {
    const currentAudioUrl = audioDraft?.previewUrl;
    return () => {
      if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
    };
  }, [audioDraft]);

  const {
    isRecording,
    recordingSec,
    levels,
    processingAudio,
    startRecording,
    stopRecording,
    cancelRecording,
    handleAudioFileSelected,
  } = useAudioRecorder({
    onAttached: (draftItem) => setAudioDraft(draftItem),
    onNotify,
  });

  const clearVideo = () => {
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setVideoUploadPct(null);
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const clearDocument = () => {
    setDocumentFile(null);
    if (documentInputRef.current) documentInputRef.current.value = '';
  };

  const resetComposer = () => {
    setDraft('');
    setImageData('');
    setImageLabel('');
    clearVideo();
    setAudioDraft(null);
    clearDocument();
    setImageUrlDraft('');
    setShowUrlInput(false);
    setScheduleInput('');
    setShowScheduler(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImage(true);
    try {
      const compressed = await compressImageFile(file);
      setImageData(compressed);
      setImageLabel(file.name);
      setShowUrlInput(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to process image.', 'error');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size <= 0) {
      onNotify('Selected video file is empty.', 'error');
      return;
    }
    if (!isAllowedVideoFile(file)) {
      onNotify('Please select a valid video file (MP4, WebM, MOV, MKV, AVI, or Ogg).', 'error');
      return;
    }
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
    setVideoUploadPct(null);
  };

  const handleDocumentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateDocumentFile(file);
    if (err) {
      onNotify(err, 'error');
      return;
    }
    setDocumentFile(file);
  };

  const handleApplyImageUrl = () => {
    const trimmed = imageUrlDraft.trim();
    if (!trimmed.startsWith('https://') || !isSafeHttpUrl(trimmed)) {
      onNotify('Please enter a valid https:// image URL.', 'error');
      return;
    }
    setImageData(trimmed);
    setImageLabel('External image URL');
    setShowUrlInput(false);
  };

  const submitChatMessage = async (scheduleMode: boolean) => {
    const trimmed = draft.trim();
    if ((!trimmed && !imageData && !videoFile && !audioDraft && !documentFile) || sending || processingImage || processingAudio || isRecording) return;

    let publishAt = Date.now();
    if (scheduleMode) {
      if (!scheduleInput) {
        onNotify('Please select a date and time to schedule.', 'error');
        return;
      }
      const ts = new Date(scheduleInput).getTime();
      if (Number.isNaN(ts) || ts <= Date.now()) {
        onNotify('Please choose a future date and time.', 'error');
        return;
      }
      publishAt = ts;
    }

    setSending(true);
    try {
      let videoUrl = '';
      if (videoFile) {
        setVideoUploadPct(0);
        const uploaded = await uploadVideoFileChunked(videoFile, 'chat', adminToken, (pct) => {
          setVideoUploadPct(pct);
        });
        if (!uploaded.videoUrl) {
          throw new Error('Failed to upload video.');
        }
        videoUrl = uploaded.videoUrl;
      }

      const uploadedAudio = audioDraft
        ? await uploadAudioClip(audioDraft, adminToken)
        : null;

      const uploadedDoc = documentFile
        ? await uploadDocumentFile(documentFile, adminToken)
        : null;

      const messageId = crypto.randomUUID();
      const effectiveSender = senderName.trim() || 'Admin';

      const res = await fetch('/api/admin-chat', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          id: messageId,
          senderName: effectiveSender,
          text: trimmed,
          imageData,
          videoUrl,
          audioUrl: uploadedAudio?.audioUrl ?? '',
          audioDurationSec: uploadedAudio?.audioDurationSec,
          ...(uploadedDoc ?? {}),
          published: !scheduleMode,
          publishAt,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await res.json()) as { message?: AdminChatMessage; error?: string };
      if (!res.ok || !data.message) {
        onNotify(data.error || 'Failed to send admin chat message.', 'error');
        return;
      }

      const savedMsg = data.message;
      resetComposer();
      if (savedMsg.published) {
        knownIdsRef.current?.add(savedMsg.id);
      } else {
        onNotify('Admin chat message scheduled.', 'success');
      }
      setMessages((prev) =>
        prev.some((m) => m.id === savedMsg.id) ? prev : [...prev, savedMsg]
      );
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        onSessionExpired();
        return;
      }
      onNotify(
        err instanceof Error ? err.message : 'Failed to send admin chat message.',
        'error'
      );
    } finally {
      setSending(false);
      setVideoUploadPct(null);
    }
  };

  const handlePromoteScheduled = async (chatId: string) => {
    try {
      const res = await fetch(`/api/admin-chat/${encodeURIComponent(chatId)}/publish`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        onNotify('Could not send scheduled message.', 'error');
        return;
      }
      await fetchAdminChat();
      onNotify('Scheduled chat message sent.', 'success');
    } catch {
      onNotify('Could not send scheduled message.', 'error');
    }
  };

  const handleDelete = async (chatId: string) => {
    try {
      const res = await fetch(`/api/admin-chat/${encodeURIComponent(chatId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      if (!res.ok) {
        onNotify('Could not delete chat message.', 'error');
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== chatId));
    } catch {
      onNotify('Could not delete chat message.', 'error');
    }
  };

  const handleTogglePin = async (chatId: string, desiredPinned?: boolean) => {
    if (pinningId) return;
    setPinningId(chatId);
    try {
      const res = await fetch(`/api/admin-chat/${encodeURIComponent(chatId)}/pin`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(
          typeof desiredPinned === 'boolean' ? { pinned: desiredPinned } : {}
        ),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        message?: AdminChatMessage;
        error?: string;
      };
      if (!res.ok || !data.message) {
        onNotify(data.error || 'Could not update pin state.', 'error');
        return;
      }

      setMessages((prev) => prev.map((m) => (m.id === data.message!.id ? data.message! : m)));
      onNotify(data.message.pinned ? 'Message pinned.' : 'Message unpinned.', 'success');
    } catch {
      onNotify('Could not update pin state.', 'error');
    } finally {
      setPinningId(null);
    }
  };

  const canSubmit =
    Boolean(draft.trim() || imageData || videoFile || audioDraft || documentFile) &&
    !sending &&
    !processingImage &&
    !processingAudio &&
    !isRecording;

  return (
    <div className="absolute right-4 bottom-4 z-30 flex flex-col items-end">
      <section
        aria-label="Admin Team Chat"
        className={
          activePanel === 'admin-chat'
            ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden'
            : 'hidden'
        }
      >
        <header className="bg-[#111B21] text-white px-4 sm:px-6 py-3 shrink-0 shadow-xs">
          <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Back to channel"
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-semibold leading-tight truncate flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>Admin Team Chat</span>
                </h3>
                <p className="text-[11px] text-white/80 truncate mt-0.5">
                  Private · Visible only inside Admin Panel
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                disabled={refreshing}
                aria-label="Refresh Admin Team Chat"
                title="Refresh messages"
                className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Close Admin Team Chat"
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 sm:px-6 py-2 bg-[#F6F7F6] border-b border-[#E4E7E4] shrink-0">
            <div className="max-w-4xl mx-auto w-full flex flex-wrap items-center gap-2">
              <User className="w-3.5 h-3.5 text-[var(--theme-primary)] shrink-0" aria-hidden="true" />
              <label htmlFor="admin-chat-name" className="text-xs font-medium text-[#54656F] shrink-0">
                Name:
              </label>
              <input
                id="admin-chat-name"
                type="text"
                maxLength={40}
                value={senderName}
                onChange={(e) => handleSenderNameChange(e.target.value)}
                placeholder="Admin"
                className="flex-1 min-w-[120px] max-w-xs bg-white border border-[#D1D7DB] rounded-lg px-2.5 py-1.5 text-xs text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
              />
              {scheduledMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowQueue((prev) => !prev)}
                  className="ml-auto min-h-[30px] px-2.5 py-1 rounded-lg bg-[#027EB5]/10 text-[#027EB5] text-xs font-semibold hover:bg-[#027EB5]/15 cursor-pointer whitespace-nowrap"
                >
                  Queue ({scheduledMessages.length})
                </button>
              )}
            </div>
          </div>

          {showQueue && scheduledMessages.length > 0 && (
            <div className="bg-[#F8FAFB] border-b border-[#E4E7E4] px-4 sm:px-6 py-2 max-h-36 overflow-y-auto shrink-0">
              <div className="max-w-4xl mx-auto w-full divide-y divide-[#E9EDEF]">
                {scheduledMessages.map((item) => (
                  <div key={item.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono-tabular font-medium text-[#027EB5]">
                        {formatMessageTime(item.publishAt)}
                      </div>
                      <div className="text-[#3B4A54] truncate">
                        {item.text ||
                          (item.documentUrl
                            ? `[Document: ${item.documentName || 'File'}]`
                            : item.audioUrl
                              ? item.audioDurationSec
                                ? `[Audio Clip · ${formatAudioClock(item.audioDurationSec)}]`
                                : '[Audio Clip]'
                              : item.videoUrl
                                ? '[Video Attachment]'
                                : '[Image Attachment]')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handlePromoteScheduled(item.id)}
                        title="Send now"
                        className="min-h-[28px] px-2 py-0.5 rounded-md bg-[#D9FDD3] text-[#006B58] font-semibold hover:bg-[#C3F8BA] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Send</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        aria-label="Delete scheduled chat message"
                        className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md text-[#667781] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <PinnedMessagesBar
            items={pinnedItems}
            onJumpToMessage={handleJumpToMessage}
            onUnpin={(id) => void handleTogglePin(id, false)}
          />

          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            <WallpaperVideoLayer overlayClass="bg-black/20" />
            <div
              className={`relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-4 ${
                isVideoWallpaper ? 'bg-transparent' : 'channel-canvas-bg'
              }`}
            >
              <div className="max-w-4xl mx-auto w-full space-y-2.5">
            {loading ? (
              <p className="text-xs text-[#54656F] text-center py-6">Loading chat...</p>
            ) : deliveredMessages.length === 0 ? (
              <div className="bg-white/90 rounded-xl border border-black/[0.06] p-4 text-center my-4">
                <p className="text-xs font-semibold text-[#111B21]">No admin messages yet</p>
                <p className="text-[11px] text-[#54656F] mt-1">
                  Send messages, images, or schedule reminders privately with other admins here.
                </p>
              </div>
            ) : (
              deliveredMessages.map((msg) => {
                const isSelf =
                  (senderName.trim() || 'Admin').toLowerCase() === msg.senderName.toLowerCase();
                const segments = parseTextSegments(msg.text);
                const hasImage = isValidImageSource(msg.imageData);
                const hasVideo = isValidBroadcastVideoUrl(msg.videoUrl);
                const hasAudio = isValidBroadcastAudioUrl(msg.audioUrl);
                const hasDocument = isValidBroadcastDocumentUrl(msg.documentUrl);
                const timeText = new Date(msg.publishAt || msg.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div
                    key={msg.id}
                    ref={(el) => registerNode(msg.id, el)}
                    className={`flex flex-col transition-colors duration-500 rounded-xl ${
                      isSelf ? 'items-end' : 'items-start'
                    } ${
                      highlightedId === msg.id
                        ? 'ring-2 ring-[var(--theme-primary)] bg-[var(--theme-bubble-self)]/70 p-1 -m-1'
                        : ''
                    }`}
                  >
                    <div
                      className={`max-w-[min(86%,620px)] rounded-xl px-3.5 py-2.5 border border-black/[0.06] shadow-[0_1px_1px_rgba(0,0,0,0.06)] ${
                        isSelf ? 'bg-[var(--theme-bubble-self)] rounded-tr-xs' : 'bg-white rounded-tl-xs'
                      }`}
                    >
                      {msg.pinned && (
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--theme-accent-text)] mb-1">
                          <Pin className="w-3 h-3 shrink-0" />
                          <span>Pinned</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <span className="text-[11px] font-semibold text-[var(--theme-accent-text)]">
                          {msg.senderName}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={pinningId === msg.id}
                            onClick={() => void handleTogglePin(msg.id)}
                            aria-label={msg.pinned ? 'Unpin message' : 'Pin message'}
                            title={msg.pinned ? 'Unpin message' : 'Pin message'}
                            className={`p-0.5 rounded transition-colors cursor-pointer disabled:opacity-50 ${
                              msg.pinned
                                ? 'text-[var(--theme-accent-text)] bg-black/[0.05]'
                                : 'opacity-70 hover:opacity-100 text-[#667781] hover:text-[var(--theme-primary)]'
                            }`}
                          >
                            {msg.pinned ? (
                              <PinOff className="w-3.5 h-3.5" />
                            ) : (
                              <Pin className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(msg.id)}
                            aria-label="Delete chat message"
                            className="opacity-70 hover:opacity-100 text-[#667781] hover:text-red-600 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {hasImage && (
                        <div className="relative mb-1.5 rounded-lg overflow-hidden border border-black/5">
                          <button
                            type="button"
                            onClick={() => onImageClick(msg.imageData)}
                            className="relative block w-full cursor-zoom-in"
                            aria-label="Preview chat image"
                          >
                            <img
                              src={msg.imageData}
                              alt="Admin chat attachment"
                              referrerPolicy="no-referrer"
                              className="w-full max-h-44 object-cover block"
                            />
                          </button>
                          <MediaDownloadButton
                            kind="image"
                            src={msg.imageData}
                            authToken={adminToken}
                            onNotify={onNotify}
                            className="absolute top-2 right-2 z-[3]"
                          />
                        </div>
                      )}

                      {hasVideo && msg.videoUrl && (
                        <div className="mb-1.5">
                          <VideoAttachmentPlayer
                            src={msg.videoUrl}
                            authToken={adminToken}
                            onNotify={onNotify}
                            maxHeightClass="max-h-80"
                            containerClassName="rounded-lg border border-black/10"
                          />
                        </div>
                      )}

                      {hasAudio && msg.audioUrl && (
                        <AudioClipPlayer
                          src={msg.audioUrl}
                          durationSec={msg.audioDurationSec}
                          isSelf={isSelf}
                        />
                      )}

                      {hasDocument && msg.documentUrl && (
                        <DocumentAttachmentCard
                          url={msg.documentUrl}
                          fileName={msg.documentName}
                          fileSize={msg.documentSize}
                          mimeType={msg.documentMime}
                          isSelf={isSelf}
                          authToken={adminToken}
                          onNotify={onNotify}
                          onPreviewPdf={onPreviewPdf}
                        />
                      )}

                      {msg.text && (
                        <p className="text-[13px] text-[#111B21] leading-snug whitespace-pre-wrap break-words">
                          {segments.map((seg, i) =>
                            seg.type === 'link' ? (
                              <a
                                key={`${i}-${seg.value}`}
                                href={seg.value}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#027EB5] underline break-all"
                              >
                                {seg.value}
                              </a>
                            ) : (
                              <span key={i}>{seg.value}</span>
                            )
                          )}
                        </p>
                      )}

                      <div className="text-right mt-1">
                        <time className="font-mono-tabular text-[10px] text-[#667781]">
                          {timeText}
                        </time>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
                <div ref={endRef} />
              </div>
            </div>
          </div>

          <div className="bg-[#F0F2F5] border-t border-[#E4E7E4] px-4 sm:px-6 py-3 shrink-0">
            <div className="max-w-4xl mx-auto w-full space-y-2">
            {imageData && (
              <div className="flex items-center justify-between gap-2 bg-white border border-[#D1D7DB] rounded-xl p-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={imageData}
                    alt="Attachment preview"
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-lg object-cover shrink-0 border border-black/10"
                  />
                  <span className="text-[11px] text-[#3B4A54] truncate">
                    {imageLabel || 'Attached image'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setImageData('');
                    setImageLabel('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove attached image"
                  className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {videoFile && videoPreviewUrl && (
              <div className="flex items-center justify-between gap-2 bg-white border border-[#D1D7DB] rounded-xl p-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <video
                    src={videoPreviewUrl}
                    muted
                    className="w-12 h-9 rounded-lg object-cover shrink-0 bg-black"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#111B21] truncate">
                      {videoFile.name}
                    </p>
                    <p className="text-[10px] text-[#667781] font-mono-tabular">
                      {videoUploadPct !== null
                        ? `Uploading video... ${videoUploadPct}%`
                        : videoFile.size >= 1024 * 1024 * 1024
                          ? `${(videoFile.size / (1024 * 1024 * 1024)).toFixed(2)} GB video`
                          : `${(videoFile.size / (1024 * 1024)).toFixed(1)} MB video`}
                    </p>
                  </div>
                </div>
                {!sending && (
                  <button
                    type="button"
                    onClick={clearVideo}
                    aria-label="Remove attached video"
                    className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {isRecording && (
              <AudioRecordingBanner
                recordingSec={recordingSec}
                levels={levels}
                onCancel={cancelRecording}
                onStop={stopRecording}
              />
            )}

            {!isRecording && audioDraft && (
              <AudioAttachmentPreview
                draft={audioDraft}
                uploading={sending}
                onRemove={() => setAudioDraft(null)}
              />
            )}

            {documentFile && (
              <DocumentAttachmentPreview
                file={documentFile}
                uploading={sending}
                onRemove={clearDocument}
              />
            )}

            {showUrlInput && (
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={imageUrlDraft}
                  onChange={(e) => setImageUrlDraft(e.target.value)}
                  placeholder="https://example.com/image.jpg"
                  className="flex-1 min-w-0 rounded-lg border border-[#D1D7DB] bg-white px-2.5 py-1.5 text-xs text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
                />
                <button
                  type="button"
                  onClick={handleApplyImageUrl}
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[var(--theme-primary)] text-white text-xs font-medium hover:bg-[var(--theme-primary-hover)] cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}

            {showScheduler && (
              <div className="flex items-center gap-1.5">
                <input
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  aria-label="Schedule admin chat message date and time"
                  className="flex-1 min-w-0 min-h-[34px] rounded-lg border border-[#D1D7DB] bg-white px-2.5 py-1 text-xs text-[#3B4A54] focus:outline-none focus:border-[#027EB5]"
                />
                <button
                  type="button"
                  disabled={!canSubmit || !scheduleInput}
                  onClick={() => void submitChatMessage(true)}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#027EB5] text-white text-xs font-semibold hover:bg-[#026A99] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Schedule
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitChatMessage(false);
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-1.5"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                id="admin-chat-image-upload"
              />
              <label
                htmlFor="admin-chat-image-upload"
                title="Attach image"
                aria-label="Attach image"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D1D7DB] bg-white text-[var(--theme-primary)] hover:bg-[#F8F9F8] flex items-center justify-center cursor-pointer shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </label>

              <input
                ref={videoInputRef}
                type="file"
                accept={VIDEO_FILE_INPUT_ACCEPT}
                onChange={handleVideoChange}
                className="hidden"
                id="admin-chat-video-upload"
              />
              <label
                htmlFor="admin-chat-video-upload"
                title="Attach video (any length)"
                aria-label="Attach video"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D1D7DB] bg-white text-[#027EB5] hover:bg-[#F8F9F8] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Film className="w-4 h-4" />
              </label>

              <AudioComposerButtons
                inputId="admin-chat-audio-upload"
                isRecording={isRecording}
                processingAudio={processingAudio}
                disabled={sending}
                onStartRecording={() => void startRecording()}
                onStopRecording={stopRecording}
                onFileSelected={(e) => void handleAudioFileSelected(e)}
              />

              <input
                ref={documentInputRef}
                type="file"
                accept={DOCUMENT_FILE_INPUT_ACCEPT}
                onChange={handleDocumentChange}
                className="hidden"
                id="admin-chat-document-upload"
              />
              <label
                htmlFor="admin-chat-document-upload"
                title="Attach PDF or document (up to 50 MB)"
                aria-label="Attach PDF or document"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D1D7DB] bg-white text-red-600 hover:bg-[#F8F9F8] flex items-center justify-center cursor-pointer shrink-0"
              >
                <FileText className="w-4 h-4" />
              </label>

              <button
                type="button"
                onClick={() => setShowUrlInput((prev) => !prev)}
                title="Attach image URL"
                className={`min-h-[44px] px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer shrink-0 ${
                  showUrlInput
                    ? 'border-[var(--theme-primary)] bg-[var(--theme-bubble-self)]/60 text-[var(--theme-accent-text)]'
                    : 'border-[#D1D7DB] bg-white text-[#54656F] hover:bg-[#F8F9F8]'
                }`}
              >
                URL
              </button>

              <button
                type="button"
                onClick={() => setShowScheduler((prev) => !prev)}
                title="Schedule chat message"
                aria-label="Schedule chat message"
                className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 ${
                  showScheduler
                    ? 'border-[#027EB5] bg-[#E1F3FB] text-[#027EB5]'
                    : 'border-[#D1D7DB] bg-white text-[#54656F] hover:bg-[#F8F9F8]'
                }`}
              >
                <CalendarClock className="w-4 h-4" />
              </button>

              <EmojiPickerPopover
                onSelect={(emoji) => setDraft((prev) => prev + emoji)}
                buttonLabel="Add emoji"
                align="left"
                direction="up"
              />

              <input
                type="text"
                maxLength={1000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={processingImage ? 'Processing image...' : 'Message admins...'}
                className="flex-1 min-w-[160px] min-h-[44px] rounded-xl border border-[#D1D7DB] bg-white px-3 py-1.5 text-xs text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[var(--theme-primary)]"
              />

              <button
                type="submit"
                disabled={!canSubmit}
                aria-label="Send admin chat message"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)] disabled:opacity-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label="User Chat"
        className={
          activePanel === 'user-chat'
            ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden'
            : 'hidden'
        }
      >
        <header className="bg-[var(--theme-primary)] text-white px-4 sm:px-6 py-3 shrink-0 shadow-xs">
          <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Back to channel"
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-semibold leading-tight truncate flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>User Chat</span>
                </h3>
                <p className="text-[11px] text-white/85 truncate mt-0.5">
                  Message all members or select a user to reply privately
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Close User Chat"
              className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-h-0">
          <SupportChatView
            mode="admin"
            authToken={adminToken}
            onSessionExpired={onSessionExpired}
            onNotify={onNotify}
            onImageClick={onImageClick}
            onPreviewPdf={onPreviewPdf}
            isActive={activePanel === 'user-chat'}
            onUnreadChange={setSupportUnreadCount}
          />
        </div>
      </section>

      <section
        aria-label="AI Assistant"
        className={
          activePanel === 'ai'
            ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden'
            : 'hidden'
        }
      >
        <header className="bg-[var(--theme-primary)] text-white px-4 sm:px-6 py-3 shrink-0 shadow-xs">
          <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Back to channel"
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-semibold leading-tight truncate flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Janiru Tech Academy AI</span>
                </h3>
                <p className="text-[11px] text-white/85 truncate mt-0.5">
                  Janiru Tech Academy · AI Assistant & Image Studio
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Close AI Assistant"
              className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-h-0">
          <AiAssistantView
            authToken={adminToken}
            onImageClick={onImageClick}
            onPreviewPdf={onPreviewPdf}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() =>
            setActivePanel((prev) => (prev === 'admin-chat' ? 'none' : 'admin-chat'))
          }
          aria-expanded={activePanel === 'admin-chat'}
          className={`min-h-[44px] px-3.5 py-2 rounded-full bg-[#111B21] text-white shadow-lg hover:bg-[#23313B] active:scale-[0.98] transition-all inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
            activePanel === 'admin-chat' ? 'ring-2 ring-white ring-offset-2 ring-offset-black/20' : ''
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>Admin Chat</span>
          {unreadCount > 0 && (
            <span className="font-mono-tabular bg-white text-[#111B21] rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((prev) => (prev === 'user-chat' ? 'none' : 'user-chat'))
          }
          aria-expanded={activePanel === 'user-chat'}
          className={`min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--theme-primary)] text-white shadow-lg hover:bg-[var(--theme-primary-hover)] active:scale-[0.98] transition-all inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
            activePanel === 'user-chat' ? 'ring-2 ring-white ring-offset-2 ring-offset-black/20' : ''
          }`}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>User Chat</span>
          {supportUnreadCount > 0 && (
            <span className="font-mono-tabular bg-white text-[var(--theme-primary)] rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none">
              {supportUnreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActivePanel((prev) => (prev === 'ai' ? 'none' : 'ai'))}
          aria-expanded={activePanel === 'ai'}
          aria-label="Open AI Assistant"
          className={`min-h-[44px] px-3 py-2 rounded-full bg-white text-[#111B21] border border-[#D1D7DB] shadow-lg hover:bg-[#F4F5F3] active:scale-[0.98] transition-all inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
            activePanel === 'ai' ? 'ring-2 ring-[var(--theme-primary)]' : ''
          }`}
        >
          <Sparkles className="w-4 h-4 text-[var(--theme-primary)] shrink-0" />
          <span>AI</span>
        </button>
      </div>
    </div>
  );
}
