import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CornerUpLeft,
  FileText,
  Film,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Pin,
  PinOff,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { SupportChatMessage, SupportThreadSummary, SupportUserSession } from '../types';
import { useAppearance } from '../utils/appearanceContext';
import {
  compressImageFile,
  formatAudioClock,
  isAllowedVideoFile,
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
import { VideoAttachmentPlayer } from './VideoAttachmentPlayer';
import { WallpaperVideoLayer } from './WallpaperVideoLayer';

interface SupportChatViewProps {
  mode: 'user' | 'admin';
  authToken: string | null;
  userSession?: SupportUserSession | null;
  onJoined?: (session: SupportUserSession) => void;
  onSwitchUser?: () => void;
  onSessionExpired?: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onImageClick: (src: string) => void;
  onPreviewPdf?: (doc: PdfPreviewTarget) => void;
  isActive?: boolean;
  onUnreadChange?: (count: number) => void;
}

interface SwipeableBubbleProps {
  msg: SupportChatMessage;
  isSelf: boolean;
  isHighlighted: boolean;
  isAdminMode: boolean;
  isPinning?: boolean;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onReply: (msg: SupportChatMessage) => void;
  onTogglePin: (msgId: string) => void;
  onJumpToQuote: (targetId: string) => void;
  onDelete?: (id: string) => void;
  onImageClick: (src: string) => void;
  onPreviewPdf?: (doc: PdfPreviewTarget) => void;
  registerNode: (id: string, node: HTMLDivElement | null) => void;
}

function SwipeableSupportBubble({
  msg,
  isSelf,
  isHighlighted,
  isAdminMode,
  isPinning = false,
  authToken,
  onNotify,
  onReply,
  onTogglePin,
  onJumpToQuote,
  onDelete,
  onImageClick,
  onPreviewPdf,
  registerNode,
}: SwipeableBubbleProps) {
  const [dragX, setDragX] = useState(0);
  const pointerStartRef = useRef<{ id: number; x: number; y: number; locked: 'h' | 'v' | null } | null>(
    null
  );
  const triggeredRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, video, audio')) return;

    pointerStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      locked: null,
    };
    triggeredRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        start.locked = 'v';
        return;
      }
      if (dx > 10 && Math.abs(dx) > Math.abs(dy)) {
        start.locked = 'h';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture is unsupported
        }
      } else {
        return;
      }
    }

    if (start.locked === 'h') {
      const clamped = Math.max(0, Math.min(68, dx));
      setDragX(clamped);
      if (clamped >= 44) {
        triggeredRef.current = true;
      }
    }
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    if (start.locked === 'h') {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }
    if (triggeredRef.current) {
      onReply(msg);
    }
    pointerStartRef.current = null;
    triggeredRef.current = false;
    setDragX(0);
  };

  const segments = parseTextSegments(msg.text);
  const hasImage = isValidImageSource(msg.imageData);
  const hasVideo = isValidBroadcastVideoUrl(msg.videoUrl);
  const hasAudio = isValidBroadcastAudioUrl(msg.audioUrl);
  const hasDocument = isValidBroadcastDocumentUrl(msg.documentUrl);
  const timeText = new Date(msg.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      ref={(el) => registerNode(msg.id, el)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishSwipe}
      onPointerCancel={finishSwipe}
      style={{ touchAction: 'pan-y' }}
      className={`relative flex flex-col transition-colors duration-500 rounded-xl ${
        dragX > 0 ? 'select-none' : 'select-text'
      } ${isSelf ? 'items-end' : 'items-start'} ${
        isHighlighted
          ? 'ring-2 ring-[var(--theme-primary)] bg-[var(--theme-bubble-self)]/70 p-1 -m-1'
          : ''
      }`}
    >
      {dragX > 6 && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, dragX / 44) }}
          className="absolute left-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[var(--theme-primary)] text-white flex items-center justify-center shadow-sm pointer-events-none"
        >
          <CornerUpLeft className="w-3.5 h-3.5" />
        </div>
      )}

      <div
        style={{
          transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
          transition: dragX === 0 ? 'transform 180ms ease-out' : 'none',
        }}
        className={`group max-w-[min(88%,620px)] rounded-xl px-3.5 py-2 border border-black/[0.06] shadow-[0_1px_1px_rgba(0,0,0,0.06)] ${
          isSelf ? 'bg-[var(--theme-bubble-self)] rounded-tr-xs' : 'bg-white rounded-tl-xs'
        }`}
      >
        {msg.pinned && (
          <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--theme-accent-text)] mb-1">
            <Pin className="w-3 h-3 shrink-0" />
            <span>Pinned</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2.5 mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {msg.senderRole === 'user' && isValidImageSource(msg.senderAvatar || '') && (
              <img
                src={msg.senderAvatar}
                alt={msg.senderName}
                className="w-5 h-5 rounded-full object-cover border border-black/10 shrink-0"
              />
            )}
            <span
              className={`text-[11px] font-semibold truncate ${
                msg.senderRole === 'admin' ? 'text-[var(--theme-accent-text)]' : 'text-[#027EB5]'
              }`}
            >
              {msg.senderRole === 'admin' ? msg.senderName || 'Admin' : msg.senderName}
            </span>
            {msg.senderRole === 'admin' &&
              msg.threadUsernameKey === 'channel' && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--theme-primary)]/10 text-[var(--theme-accent-text)] truncate">
                  All Members
                </span>
              )}
            {isAdminMode &&
              msg.senderRole === 'admin' &&
              msg.threadUsername &&
              msg.threadUsernameKey !== 'channel' && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#E3F2FD] text-[#027EB5] truncate">
                  to {msg.threadUsername}
                </span>
              )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={isPinning}
              onClick={() => onTogglePin(msg.id)}
              title={msg.pinned ? 'Unpin message' : 'Pin message'}
              aria-label={msg.pinned ? 'Unpin message' : 'Pin message'}
              className={`p-0.5 rounded cursor-pointer disabled:opacity-50 transition-colors ${
                msg.pinned
                  ? 'text-[var(--theme-accent-text)] bg-black/[0.05]'
                  : 'opacity-75 group-hover:opacity-100 text-[#54656F] hover:text-[var(--theme-primary)]'
              }`}
            >
              {msg.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onReply(msg)}
              title="Swipe right or click to reply"
              aria-label="Reply to message"
              className="opacity-75 group-hover:opacity-100 text-[#54656F] hover:text-[var(--theme-primary)] p-0.5 rounded cursor-pointer"
            >
              <CornerUpLeft className="w-3.5 h-3.5" />
            </button>
            {isAdminMode && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(msg.id)}
                aria-label="Delete message"
                className="opacity-70 group-hover:opacity-100 text-[#667781] hover:text-red-600 p-0.5 rounded cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {msg.replyToId && msg.replyToText && (
          <button
            type="button"
            onClick={() => onJumpToQuote(msg.replyToId!)}
            title="Click to jump to original message"
            className="w-full text-left mb-1.5 rounded-lg bg-black/[0.05] hover:bg-black/[0.08] border-l-4 border-[var(--theme-primary)] px-2.5 py-1.5 transition-colors cursor-pointer block"
          >
            <div className="text-[10px] font-semibold text-[var(--theme-accent-text)] truncate">
              {msg.replyToSender || 'Message'}
            </div>
            <div className="text-[11px] text-[#3B4A54] line-clamp-2 break-words">
              {msg.replyToText}
            </div>
          </button>
        )}

        {hasImage && (
          <div className="relative mb-1.5 rounded-lg overflow-hidden border border-black/5">
            <button
              type="button"
              onClick={() => onImageClick(msg.imageData)}
              className="relative block w-full cursor-zoom-in"
              aria-label="Preview attached image"
            >
              <img
                src={msg.imageData}
                alt="Support chat attachment"
                referrerPolicy="no-referrer"
                className="w-full max-h-44 object-cover block"
              />
            </button>
            <MediaDownloadButton
              kind="image"
              src={msg.imageData}
              authToken={authToken}
              onNotify={onNotify}
              className="absolute top-2 right-2 z-[3]"
            />
          </div>
        )}

        {hasVideo && msg.videoUrl && (
          <div className="mb-1.5">
            <VideoAttachmentPlayer
              src={msg.videoUrl}
              authToken={authToken}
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
            authToken={authToken}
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
          <time className="font-mono-tabular text-[10px] text-[#667781]">{timeText}</time>
        </div>
      </div>
    </div>
  );
}

export function SupportChatView({
  mode,
  authToken,
  userSession,
  onJoined,
  onSwitchUser,
  onSessionExpired,
  onNotify,
  onImageClick,
  onPreviewPdf,
  isActive = true,
  onUnreadChange,
}: SupportChatViewProps) {
  const appearance = useAppearance();
  const isVideoWallpaper = appearance.wallpaperId === 'custom-video';
  const isAdminMode = mode === 'admin';
  const effectiveToken = isAdminMode ? authToken : userSession?.token || null;

  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [threads, setThreads] = useState<SupportThreadSummary[]>([]);
  const [selectedThreadKey, setSelectedThreadKey] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [imageData, setImageData] = useState('');
  const [imageLabel, setImageLabel] = useState('');
  const [processingImage, setProcessingImage] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [audioDraft, setAudioDraft] = useState<AudioAttachmentDraft | null>(null);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<SupportChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [pinningId, setPinningId] = useState<string | null>(null);

  // Gmail + Name visitor entry state for chat login
  const [joinEmail, setJoinEmail] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinAvatar, setJoinAvatar] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinProcessingAvatar, setJoinProcessingAvatar] = useState(false);

  const joinAvatarInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const messageNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const knownIdsRef = useRef<Set<string> | null>(null);
  const unreadRef = useRef(0);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const registerNode = useCallback((id: string, node: HTMLDivElement | null) => {
    if (node) {
      messageNodesRef.current.set(id, node);
    } else {
      messageNodesRef.current.delete(id);
    }
  }, []);

  const fetchMessages = useCallback(async () => {
    if (!effectiveToken) {
      setMessages([]);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/support-chat', {
        cache: 'no-store',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${effectiveToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (res.status === 401) {
        if (isAdminMode) {
          onSessionExpired?.();
        } else {
          onSwitchUser?.();
        }
        return;
      }
      if (!res.ok) return;

      const data = (await res.json()) as {
        messages?: SupportChatMessage[];
        threads?: SupportThreadSummary[];
      };
      const list = Array.isArray(data.messages) ? data.messages : [];
      setMessages(list);
      if (isAdminMode && Array.isArray(data.threads)) {
        setThreads(data.threads);
      }
      setLoading(false);

      if (knownIdsRef.current === null) {
        knownIdsRef.current = new Set(list.map((m) => m.id));
        if (isAdminMode && !isActiveRef.current) {
          const lastAdminReplyByUser = new Map<string, number>();
          for (const m of list) {
            if (m.senderRole === 'admin') {
              const prevTs = lastAdminReplyByUser.get(m.threadUsernameKey) ?? 0;
              if (m.createdAt > prevTs) lastAdminReplyByUser.set(m.threadUsernameKey, m.createdAt);
            }
          }
          let waiting = 0;
          for (const m of list) {
            if (m.senderRole === 'user') {
              const lastReply = lastAdminReplyByUser.get(m.threadUsernameKey) ?? 0;
              if (m.createdAt > lastReply) waiting += 1;
            }
          }
          if (waiting > 0) {
            unreadRef.current = waiting;
            onUnreadChange?.(waiting);
          }
        }
      } else {
        let added = 0;
        for (const m of list) {
          if (!knownIdsRef.current.has(m.id)) {
            knownIdsRef.current.add(m.id);
            const isIncoming = isAdminMode ? m.senderRole === 'user' : m.senderRole === 'admin';
            if (isIncoming) added += 1;
          }
        }
        if (added > 0 && !isActiveRef.current) {
          unreadRef.current += added;
          onUnreadChange?.(unreadRef.current);
        }
      }
    } catch {
      setLoading(false);
    }
  }, [effectiveToken, isAdminMode, onSessionExpired, onSwitchUser, onUnreadChange]);

  useEffect(() => {
    knownIdsRef.current = null;
    unreadRef.current = 0;
    onUnreadChange?.(0);
    if (effectiveToken) {
      setLoading(true);
      void fetchMessages();
    } else {
      setMessages([]);
      setLoading(false);
    }
  }, [effectiveToken, fetchMessages, onUnreadChange]);

  useEffect(() => {
    if (!effectiveToken) return;
    const unsubSupport = subscribeToStreamEvent('support-chat', () => {
      void fetchMessages();
    });
    const unsubConnected = subscribeToStreamEvent('connected', () => {
      void fetchMessages();
    });
    return () => {
      unsubSupport();
      unsubConnected();
    };
  }, [effectiveToken, fetchMessages]);

  useEffect(() => {
    if (!effectiveToken) return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchMessages();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [effectiveToken, fetchMessages]);

  useEffect(() => {
    if (!effectiveToken) return;
    const intervalMs = isActive ? 3500 : 10000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchMessages();
      }
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [effectiveToken, isActive, fetchMessages]);

  useEffect(() => {
    if (isActive) {
      unreadRef.current = 0;
      onUnreadChange?.(0);
      void fetchMessages();
    }
  }, [isActive, onUnreadChange, fetchMessages]);

  useEffect(() => {
    if (isActive) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isActive, messages.length]);


  const handleSelectReply = (msg: SupportChatMessage) => {
    setReplyTo(msg);
    inputRef.current?.focus();
  };

  const handleJumpToQuote = (targetId: string) => {
    const node = messageNodesRef.current.get(targetId);
    if (!node) {
      onNotify('Original message is not available in the view.', 'info');
      return;
    }
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(targetId);
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === targetId ? null : curr));
    }, 1800);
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImage(true);
    try {
      const compressed = await compressImageFile(file);
      setImageData(compressed);
      setImageLabel(file.name);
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveToken || sending || processingImage || processingAudio || isRecording) return;
    const trimmed = draft.trim();
    if (!trimmed && !imageData && !videoFile && !audioDraft && !documentFile) return;

    setSending(true);
    try {
      let videoUrl = '';
      if (videoFile) {
        setVideoUploadPct(0);
        const uploaded = await uploadVideoFileChunked(videoFile, 'chat', effectiveToken, (pct) => {
          setVideoUploadPct(pct);
        });
        if (!uploaded.videoUrl) {
          throw new Error('Failed to upload video.');
        }
        videoUrl = uploaded.videoUrl;
      }

      const uploadedAudio = audioDraft
        ? await uploadAudioClip(audioDraft, effectiveToken)
        : null;

      const uploadedDoc = documentFile
        ? await uploadDocumentFile(documentFile, effectiveToken)
        : null;

      const targetThreadKey = isAdminMode
        ? replyTo
          ? replyTo.threadUsernameKey && replyTo.threadUsernameKey !== 'channel'
            ? replyTo.threadUsernameKey
            : 'channel'
          : selectedThreadKey !== 'all'
            ? selectedThreadKey
            : 'channel'
        : undefined;

      const res = await fetch('/api/support-chat', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${effectiveToken}`,
        },
        body: JSON.stringify({
          text: trimmed,
          imageData,
          videoUrl,
          audioUrl: uploadedAudio?.audioUrl ?? '',
          audioDurationSec: uploadedAudio?.audioDurationSec,
          ...(uploadedDoc ?? {}),
          replyToId: replyTo?.id ?? undefined,
          targetUsernameKey: targetThreadKey,
          targetUsername:
            replyTo && replyTo.threadUsernameKey !== 'channel'
              ? replyTo.threadUsername
              : undefined,
        }),
      });

      if (res.status === 401) {
        if (isAdminMode) onSessionExpired?.();
        else onSwitchUser?.();
        return;
      }

      const data = (await res.json()) as { message?: SupportChatMessage; error?: string };
      if (!res.ok || !data.message) {
        onNotify(data.error || 'Failed to send message.', 'error');
        return;
      }

      knownIdsRef.current?.add(data.message.id);
      setMessages((prev) =>
        prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]
      );
      setDraft('');
      setImageData('');
      setImageLabel('');
      clearVideo();
      setAudioDraft(null);
      clearDocument();
      setReplyTo(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        if (isAdminMode) onSessionExpired?.();
        else onSwitchUser?.();
        return;
      }
      onNotify(err instanceof Error ? err.message : 'Failed to send message.', 'error');
    } finally {
      setSending(false);
      setVideoUploadPct(null);
    }
  };

  const handleDelete = async (msgId: string) => {
    if (!isAdminMode || !effectiveToken) return;
    try {
      const res = await fetch(`/api/support-chat/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${effectiveToken}`,
        },
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      if (!res.ok) {
        onNotify('Could not delete message.', 'error');
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      if (replyTo?.id === msgId) setReplyTo(null);
    } catch {
      onNotify('Could not delete message.', 'error');
    }
  };

  const handleTogglePin = async (msgId: string, desiredPinned?: boolean) => {
    if (!effectiveToken || pinningId) return;
    setPinningId(msgId);
    try {
      const res = await fetch(`/api/support-chat/${encodeURIComponent(msgId)}/pin`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${effectiveToken}`,
        },
        body: JSON.stringify(
          typeof desiredPinned === 'boolean' ? { pinned: desiredPinned } : {}
        ),
      });
      if (res.status === 401) {
        if (isAdminMode) onSessionExpired?.();
        else onSwitchUser?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        message?: SupportChatMessage;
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

  const visibleMessages = useMemo(() => {
    if (!isAdminMode || selectedThreadKey === 'all') return messages;
    if (selectedThreadKey === 'channel') {
      return messages.filter((m) => m.threadUsernameKey === 'channel');
    }
    return messages.filter((m) => m.threadUsernameKey === selectedThreadKey);
  }, [isAdminMode, messages, selectedThreadKey]);

  const activeThreadObj = useMemo(() => {
    if (!isAdminMode || selectedThreadKey === 'all' || selectedThreadKey === 'channel') return null;
    return threads.find((t) => t.usernameKey === selectedThreadKey) ?? null;
  }, [isAdminMode, selectedThreadKey, threads]);

  const channelMsgCount = useMemo(
    () => messages.filter((m) => m.threadUsernameKey === 'channel').length,
    [messages]
  );

  const pinnedItems = useMemo<PinnedBarItem[]>(() => {
    return visibleMessages
      .filter((m) => Boolean(m.pinned))
      .slice()
      .sort((a, b) => (b.pinnedAt ?? b.createdAt) - (a.pinnedAt ?? a.createdAt))
      .map((m) => ({
        id: m.id,
        senderLabel:
          m.senderRole === 'admin'
            ? m.threadUsernameKey && m.threadUsernameKey !== 'channel'
              ? `Admin -> ${m.threadUsername}`
              : m.senderName || 'Admin'
            : m.senderName,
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
        pinnedAt: m.pinnedAt ?? m.createdAt,
        canUnpin: isAdminMode || m.threadUsernameKey === userSession?.usernameKey,
      }));
  }, [visibleMessages, isAdminMode, userSession?.usernameKey]);

  const handleJoinAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setJoinProcessingAvatar(true);
    setJoinError(null);
    try {
      const compressed = await compressImageFile(file);
      setJoinAvatar(compressed);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setJoinProcessingAvatar(false);
    }
  };

  const normalizedJoinEmail = joinEmail.trim().toLowerCase();
  const isJoinGmailValid = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@(?:gmail|googlemail)\.com$/i.test(
    normalizedJoinEmail
  );

  const handleJoinPrivateChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isJoinGmailValid) {
      setJoinError('Please enter a valid working Gmail address (e.g. yourname@gmail.com).');
      return;
    }
    const trimmed = joinName.trim();
    if (trimmed.length < 2 || trimmed.length > 32) {
      setJoinError('Please enter your name (2 to 32 characters).');
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      const res = await fetch('/api/visitor/join', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: normalizedJoinEmail,
          username: trimmed,
          avatarData: joinAvatar || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SupportUserSession> & {
        error?: string;
      };
      if (!res.ok || !data.token || !data.username || !data.usernameKey || !data.email) {
        setJoinError(data.error || 'Could not sign in. Please try again.');
        return;
      }
      const session: SupportUserSession = {
        token: data.token,
        email: data.email,
        username: data.username,
        usernameKey: data.usernameKey,
        avatarData: data.avatarData ?? '',
      };
      setJoinEmail('');
      setJoinName('');
      setJoinAvatar('');
      onJoined?.(session);
      onNotify(`Signed in as ${session.username}!`, 'success');
    } catch {
      setJoinError('Network error. Please try again.');
    } finally {
      setJoining(false);
    }
  };

  if (!isAdminMode && !userSession) {
    return (
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <WallpaperVideoLayer overlayClass="bg-black/20" />
        <div
          className={`relative z-10 flex-1 flex flex-col justify-center p-4 overflow-y-auto ${
            isVideoWallpaper ? 'bg-transparent' : 'channel-canvas-bg'
          }`}
        >
          <form
            onSubmit={(e) => void handleJoinPrivateChat(e)}
            className="max-w-sm mx-auto w-full bg-white/95 rounded-2xl border border-black/10 p-5 sm:p-6 shadow-md space-y-4"
          >
            <div className="text-center space-y-1.5">
              <div className="w-11 h-11 rounded-full bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] flex items-center justify-center mx-auto">
                <UserCheck className="w-5 h-5" />
              </div>
              <h4 className="text-sm sm:text-base font-semibold text-[#111B21]">
                Sign In to Chat with Admin
              </h4>
              <p className="text-xs text-[#54656F] leading-relaxed">
                Enter your Gmail and name to see Admin updates and chat privately with Admin.
              </p>
            </div>

            <div className="flex flex-col items-center gap-2">
              <input
                ref={joinAvatarInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleJoinAvatarChange(e)}
                className="hidden"
                id="private-chat-avatar-input"
              />
              <button
                type="button"
                onClick={() => joinAvatarInputRef.current?.click()}
                disabled={joinProcessingAvatar || joining}
                className="w-16 h-16 rounded-full border-2 border-dashed border-[#CBD2D6] hover:border-[var(--theme-primary)] bg-[#F8F9F8] flex items-center justify-center overflow-hidden cursor-pointer transition-colors"
                aria-label="Add optional profile photo"
              >
                {joinAvatar ? (
                  <img
                    src={joinAvatar}
                    alt="Profile preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImagePlus className="w-5 h-5 text-[#667781]" />
                )}
              </button>
              <span className="text-[11px] text-[#667781]">
                {joinProcessingAvatar ? 'Processing photo...' : 'Optional photo'}
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="private-chat-gmail-input"
                className="block text-xs font-semibold text-[#111B21]"
              >
                Gmail Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#667781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="private-chat-gmail-input"
                  type="email"
                  required
                  autoComplete="email"
                  value={joinEmail}
                  onChange={(e) => {
                    setJoinEmail(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="yourname@gmail.com"
                  autoFocus
                  className="w-full min-h-[44px] rounded-xl border border-[#D1D7DB] bg-white pl-9 pr-3.5 text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[var(--theme-primary)] focus:ring-2 focus:ring-[var(--theme-primary)]/15"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="private-chat-name-input"
                className="block text-xs font-semibold text-[#111B21]"
              >
                Your Name
              </label>
              <input
                id="private-chat-name-input"
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={joinName}
                onChange={(e) => {
                  setJoinName(e.target.value);
                  if (joinError) setJoinError(null);
                }}
                placeholder="e.g. Kasun Perera"
                className="w-full min-h-[44px] rounded-xl border border-[#D1D7DB] bg-white px-3.5 text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[var(--theme-primary)] focus:ring-2 focus:ring-[var(--theme-primary)]/15"
              />
            </div>

            {joinError && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {joinError}
              </p>
            )}

            <button
              type="submit"
              disabled={
                joining ||
                joinProcessingAvatar ||
                !isJoinGmailValid ||
                joinName.trim().length < 2
              }
              className="w-full min-h-[44px] rounded-xl bg-[var(--theme-primary)] text-white text-sm font-semibold hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {joining ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Continue to Chat</span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const hasComposedContent = Boolean(draft.trim() || imageData || videoFile || audioDraft || documentFile);
  const canSend =
    hasComposedContent &&
    !sending &&
    !processingImage &&
    !processingAudio &&
    !isRecording;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 py-2 bg-[#F6F7F6] border-b border-[#E4E7E4] shrink-0 space-y-2">
        <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-2">
        {isAdminMode ? (
          <span className="text-[11px] sm:text-xs text-[#54656F] truncate">
            {activeThreadObj
              ? `Private chat with ${activeThreadObj.displayName}${activeThreadObj.email ? ` (${activeThreadObj.email})` : ''}`
              : selectedThreadKey === 'channel'
                ? 'Messages visible to ALL members'
                : 'Sending to ALL members · Select a user above for private chat'}
          </span>
        ) : (
          <>
            <span className="text-[11px] text-[#3B4A54] inline-flex items-center gap-2 truncate">
              {userSession?.avatarData && isValidImageSource(userSession.avatarData) ? (
                <img
                  src={userSession.avatarData}
                  alt={userSession.username}
                  className="w-6 h-6 rounded-full object-cover border border-black/10 shrink-0"
                />
              ) : (
                <Lock className="w-3 h-3 text-[var(--theme-primary)] shrink-0" />
              )}
              <span className="truncate">
                <strong className="text-[var(--theme-accent-text)]">{userSession?.username}</strong>
                {userSession?.email ? (
                  <span className="text-[#667781] ml-1.5">· {userSession.email}</span>
                ) : null}
              </span>
            </span>
            {onSwitchUser && (
              <button
                type="button"
                onClick={onSwitchUser}
                className="text-[11px] text-[#027EB5] hover:underline font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Sign Out</span>
              </button>
            )}
          </>
        )}
        </div>

        {isAdminMode && (
          <div className="max-w-4xl mx-auto w-full flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => {
                setSelectedThreadKey('all');
                setReplyTo(null);
              }}
              className={`min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                selectedThreadKey === 'all'
                  ? 'bg-[var(--theme-primary)] text-white'
                  : 'bg-white border border-[#D1D7DB] text-[#3B4A54] hover:bg-[#F0F2F5]'
              }`}
            >
              All ({messages.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedThreadKey('channel');
                setReplyTo(null);
              }}
              className={`min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                selectedThreadKey === 'channel'
                  ? 'bg-[var(--theme-primary)] text-white'
                  : 'bg-white border border-[#D1D7DB] text-[#3B4A54] hover:bg-[#F0F2F5]'
              }`}
            >
              All Members ({channelMsgCount})
            </button>
            {threads.map((t) => {
              const active = selectedThreadKey === t.usernameKey;
              return (
                <button
                  key={t.usernameKey}
                  type="button"
                  title={t.email ? `${t.displayName} (${t.email})` : t.displayName}
                  onClick={() => {
                    setSelectedThreadKey(t.usernameKey);
                    setReplyTo(null);
                  }}
                  className={`min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--theme-primary)] text-white font-semibold'
                      : 'bg-white border border-[#D1D7DB] text-[#111B21] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {t.avatarData && isValidImageSource(t.avatarData) && (
                    <img
                      src={t.avatarData}
                      alt=""
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  )}
                  <span className="truncate max-w-[120px]">{t.displayName}</span>
                  <span className={`font-mono-tabular text-[10px] ${active ? 'text-white/85' : 'text-[#667781]'}`}>
                    {t.messageCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <PinnedMessagesBar
        items={pinnedItems}
        onJumpToMessage={handleJumpToQuote}
        onUnpin={(id) => void handleTogglePin(id, false)}
      />

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <WallpaperVideoLayer overlayClass="bg-black/20" />
        <div
          className={`relative z-10 flex-1 overflow-y-auto px-4 py-3 ${
            isVideoWallpaper ? 'bg-transparent' : 'channel-canvas-bg'
          }`}
        >
          <div className="max-w-4xl mx-auto w-full space-y-2.5">
        {loading ? (
          <p className="text-xs text-[#54656F] text-center py-6">Loading messages...</p>
        ) : visibleMessages.length === 0 ? (
          <div className="bg-white/90 rounded-xl border border-black/[0.06] p-4 text-center my-4">
            <p className="text-xs font-semibold text-[#111B21]">
              {isAdminMode
                ? activeThreadObj
                  ? `No messages with ${activeThreadObj.displayName} yet`
                  : 'No private user messages yet'
                : 'Start your private chat with Admin'}
            </p>
            <p className="text-[11px] text-[#54656F] mt-1 leading-relaxed">
              {isAdminMode
                ? 'Every message, photo, video, and audio clip stays private to each user thread and saves automatically.'
                : 'Only you and Admin can see this conversation. Messages stay saved automatically.'}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isSelf = isAdminMode
              ? msg.senderRole === 'admin'
              : msg.senderRole === 'user';
            return (
              <SwipeableSupportBubble
                key={msg.id}
                msg={msg}
                isSelf={isSelf}
                isHighlighted={highlightedId === msg.id}
                isAdminMode={isAdminMode}
                isPinning={pinningId === msg.id}
                authToken={effectiveToken}
                onNotify={onNotify}
                onReply={handleSelectReply}
                onTogglePin={(id) => void handleTogglePin(id)}
                onJumpToQuote={handleJumpToQuote}
                onDelete={isAdminMode ? (id) => void handleDelete(id) : undefined}
                onImageClick={onImageClick}
                onPreviewPdf={onPreviewPdf}
                registerNode={registerNode}
              />
            );
          })
        )}
            <div ref={endRef} />
          </div>
        </div>
      </div>

      <div className="bg-[#F0F2F5] border-t border-[#E4E7E4] px-4 py-2.5 shrink-0">
        <div className="max-w-4xl mx-auto w-full space-y-2">
        {replyTo && (
          <div className="flex items-center justify-between gap-2 bg-white border-l-4 border-[var(--theme-primary)] rounded-lg px-2.5 py-1.5 shadow-2xs">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-[var(--theme-accent-text)] truncate">
                {isAdminMode
                  ? replyTo.threadUsernameKey === 'channel'
                    ? 'Replying to All Members'
                    : `Replying privately to ${replyTo.threadUsername}`
                  : `Replying to ${replyTo.senderRole === 'admin' ? 'Admin' : replyTo.senderName}`}
              </div>
              <div className="text-[11px] text-[#54656F] truncate">
                {replyTo.text ||
                  (replyTo.documentUrl
                    ? `[Document: ${replyTo.documentName || 'File'}]`
                    : replyTo.audioUrl
                      ? '[Audio Clip]'
                      : replyTo.videoUrl
                        ? '[Video Attachment]'
                        : '[Image Attachment]')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md text-[#667781] hover:text-red-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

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
              aria-label="Remove image"
              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 cursor-pointer"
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
                className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 cursor-pointer"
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

        <form onSubmit={(e) => void handleSend(e)} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
            id={`support-image-upload-${mode}`}
          />
          <label
            htmlFor={`support-image-upload-${mode}`}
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
            id={`support-video-upload-${mode}`}
          />
          <label
            htmlFor={`support-video-upload-${mode}`}
            title="Attach video (any length)"
            aria-label="Attach video"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D1D7DB] bg-white text-[#027EB5] hover:bg-[#F8F9F8] flex items-center justify-center cursor-pointer shrink-0"
          >
            <Film className="w-4 h-4" />
          </label>

          <AudioComposerButtons
            inputId={`support-audio-upload-${mode}`}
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
            id={`support-document-upload-${mode}`}
          />
          <label
            htmlFor={`support-document-upload-${mode}`}
            title="Attach PDF or document (up to 50 MB)"
            aria-label="Attach PDF or document"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D1D7DB] bg-white text-red-600 hover:bg-[#F8F9F8] flex items-center justify-center cursor-pointer shrink-0"
          >
            <FileText className="w-4 h-4" />
          </label>

          <EmojiPickerPopover
            onSelect={(emoji) => setDraft((prev) => prev + emoji)}
            buttonLabel="Add emoji"
            align="left"
            direction="up"
          />

          <input
            ref={inputRef}
            type="text"
            maxLength={1200}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              processingImage
                ? 'Processing image...'
                : isAdminMode && replyTo
                  ? replyTo.threadUsernameKey === 'channel'
                    ? 'Reply to All Members...'
                    : `Reply privately to ${replyTo.threadUsername}...`
                  : isAdminMode && activeThreadObj
                    ? `Message ${activeThreadObj.displayName} privately...`
                    : isAdminMode
                      ? 'Send message to ALL members...'
                      : 'Type a message to Admin...'
            }
            className="flex-1 min-w-[160px] min-h-[44px] rounded-xl border border-[#D1D7DB] bg-white px-3 py-1.5 text-xs text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[var(--theme-primary)]"
          />

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)] disabled:opacity-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
        </div>
      </div>
    </div>
  );
}
