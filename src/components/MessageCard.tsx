import { useState } from 'react';
import {
  BarChart3,
  Check,
  ExternalLink,
  ImageOff,
  Pin,
  PinOff,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import {
  WHATSAPP_REACTION_EMOJIS,
  type ChannelMessage,
  type ReactionType,
  type UserReactionState,
} from '../types';
import { isValidBroadcastDocumentUrl } from '../utils/documentUpload';
import {
  formatMessageTime,
  isValidBroadcastAudioUrl,
  isValidBroadcastVideoUrl,
  isValidImageSource,
  parseTextSegments,
} from '../utils/formatters';
import { AudioClipPlayer } from './AudioClipPlayer';
import { DocumentAttachmentCard } from './DocumentAttachmentCard';
import type { PdfPreviewTarget } from './DocumentPreviewModal';
import { MediaDownloadButton } from './MediaDownloadButton';
import { VideoAttachmentPlayer } from './VideoAttachmentPlayer';

interface MessageCardProps {
  message: ChannelMessage;
  userReactions: UserReactionState;
  isAdminMode: boolean;
  reactingKey: string | null;
  isHighlighted?: boolean;
  isPinning?: boolean;
  authToken?: string | null;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onReact: (message: ChannelMessage, type: ReactionType) => void;
  onEmojiReact: (message: ChannelMessage, emoji: string) => void;
  onVotePoll: (message: ChannelMessage, optionId: string) => void;
  onTogglePin?: (message: ChannelMessage) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onImageClick: (src: string, options?: { alreadyWatermarked?: boolean }) => void;
  onPreviewPdf?: (doc: PdfPreviewTarget) => void;
  registerNode?: (id: string, node: HTMLElement | null) => void;
}

export function MessageCard({
  message,
  userReactions,
  isAdminMode,
  reactingKey,
  isHighlighted = false,
  isPinning = false,
  authToken,
  onNotify,
  onReact,
  onEmojiReact,
  onVotePoll,
  onTogglePin,
  onDelete,
  onImageClick,
  onPreviewPdf,
  registerNode,
}: MessageCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);

  const segments = parseTextSegments(message.text);
  const hasValidImage = isValidImageSource(message.imageData);
  const hasValidVideo = isValidBroadcastVideoUrl(message.videoUrl);
  const hasValidAudio = isValidBroadcastAudioUrl(message.audioUrl);
  const hasValidDocument = isValidBroadcastDocumentUrl(message.documentUrl);
  const isReactingThis = reactingKey?.startsWith(`${message.id}_`) ?? false;

  const userEmojis = userReactions.emojis ?? [];
  const userPollVotes = userReactions.pollVotes ?? [];
  const emojiEntries = Object.entries(message.emojiReactions ?? {}).filter(([, c]) => c > 0);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(message.id);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article
      ref={(el) => registerNode?.(message.id, el)}
      className={`rounded-2xl rounded-tl-sm border p-2.5 max-w-[min(88%,580px)] self-start transition-all duration-300 ${
        isHighlighted
          ? 'bg-[var(--theme-bubble-self)]/45 border-[var(--theme-primary)] ring-2 ring-[var(--theme-primary)] shadow-md'
          : 'bg-white border-black/[0.06] shadow-[0_1px_2px_rgba(17,27,33,0.08)] hover:shadow-[0_2px_6px_rgba(17,27,33,0.09)]'
      }`}
    >
      {message.pinned && (
        <div className="flex items-center gap-1 px-1.5 pb-1 text-[10px] font-semibold text-[var(--theme-accent-text)]">
          <Pin className="w-3 h-3 shrink-0" />
          <span>Pinned</span>
        </div>
      )}
      {hasValidImage && (
        <div className="relative mb-2 overflow-hidden rounded-xl bg-[#F4F5F3]">
          {imgFailed ? (
            <div className="h-44 flex flex-col items-center justify-center gap-1.5 text-[#667781] text-xs px-4">
              <ImageOff className="w-5 h-5" />
              <span>Media preview unavailable</span>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onImageClick(message.imageData)}
                className="relative block w-full text-left cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#008069] rounded-xl overflow-hidden"
                aria-label="View attached image full screen"
              >
                <img
                  src={message.imageData}
                  alt="Channel video alert media"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full max-h-80 object-cover block"
                />
              </button>
              <MediaDownloadButton
                kind="image"
                src={message.imageData}
                authToken={authToken}
                onNotify={onNotify}
                className="absolute top-2 right-2 z-[3]"
              />
            </>
          )}
        </div>
      )}

      {hasValidVideo && message.videoUrl && (
        <div className="mb-2">
          <VideoAttachmentPlayer
            src={message.videoUrl}
            authToken={authToken}
            onNotify={onNotify}
            maxHeightClass="max-h-96"
            containerClassName="rounded-xl"
          />
        </div>
      )}

      {hasValidAudio && message.audioUrl && (
        <AudioClipPlayer
          src={message.audioUrl}
          durationSec={message.audioDurationSec}
        />
      )}

      {hasValidDocument && message.documentUrl && (
        <DocumentAttachmentCard
          url={message.documentUrl}
          fileName={message.documentName}
          fileSize={message.documentSize}
          mimeType={message.documentMime}
          authToken={authToken}
          onNotify={onNotify}
          onPreviewPdf={onPreviewPdf}
        />
      )}

      {message.text && (
        <div className="px-1.5 py-0.5 text-[15px] leading-[1.55] text-[#111B21] whitespace-pre-wrap break-words">
          {segments.map((seg, idx) =>
            seg.type === 'link' ? (
              <a
                key={`${idx}-${seg.value}`}
                href={seg.value}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#027EB5] hover:text-[#015D87] underline underline-offset-2 inline-flex items-center gap-0.5 break-all"
              >
                <span>{seg.value}</span>
                <ExternalLink className="w-3.5 h-3.5 inline shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <span key={idx}>{seg.value}</span>
            )
          )}
        </div>
      )}

      {message.poll && (
        <div className="mt-2 mx-1 rounded-xl bg-[#F8F9FA] border border-[#E4E7E4] p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#111B21] flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[var(--theme-primary)] shrink-0" />
                <span>{message.poll.question}</span>
              </p>
              <p className="text-[11px] text-[#667781] mt-0.5">
                {message.poll.allowMultiple ? 'Select one or more' : 'Select one'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {(() => {
              const totalVotes = message.poll.options.reduce((s, o) => s + o.votesCount, 0);
              return message.poll.options.map((opt) => {
                const selected = userPollVotes.includes(opt.id);
                const pct = totalVotes > 0 ? Math.round((opt.votesCount / totalVotes) * 100) : 0;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onVotePoll(message, opt.id)}
                    className={`w-full text-left rounded-xl border p-2.5 relative overflow-hidden transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--theme-primary)] bg-white'
                        : 'border-[#D1D7DB] bg-white hover:bg-[#FAFBFB]'
                    }`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-[var(--theme-bubble-self)]/70 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#111B21]">
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[var(--theme-primary)] border-[var(--theme-primary)] text-white'
                              : 'border-[#8696A0] bg-white'
                          }`}
                        >
                          {selected && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span>{opt.text}</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#54656F] shrink-0">
                        {opt.votesCount} ({pct}%)
                      </span>
                    </div>
                  </button>
                );
              });
            })()}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 px-1.5 pt-1 relative">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isReactingThis}
            onClick={() => onReact(message, 'likes')}
            aria-pressed={userReactions.likes}
            aria-label={`Like update, ${message.likesCount} likes`}
            className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--theme-primary)] ${
              userReactions.likes
                ? 'bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] font-semibold'
                : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E4E7EB]'
            }`}
          >
            <span aria-hidden="true">👍</span>
            <span className="font-mono-tabular">{message.likesCount}</span>
          </button>

          <button
            type="button"
            disabled={isReactingThis}
            onClick={() => onReact(message, 'hearts')}
            aria-pressed={userReactions.hearts}
            aria-label={`Love update, ${message.heartsCount} hearts`}
            className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#008069] ${
              userReactions.hearts
                ? 'bg-rose-50 text-rose-700 font-semibold'
                : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E4E7EB]'
            }`}
          >
            <span aria-hidden="true">❤️</span>
            <span className="font-mono-tabular">{message.heartsCount}</span>
          </button>

          {emojiEntries.map(([emoji, count]) => {
            const active = userEmojis.includes(emoji);
            return (
              <button
                key={emoji}
                type="button"
                disabled={isReactingThis}
                onClick={() => onEmojiReact(message, emoji)}
                aria-pressed={active}
                className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] font-semibold'
                    : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E4E7EB]'
                }`}
              >
                <span>{emoji}</span>
                <span className="font-mono-tabular">{count}</span>
              </button>
            );
          })}

          <div className="relative">
            <button
              type="button"
              disabled={isReactingThis}
              onClick={() => setShowEmojiTray((prev) => !prev)}
              aria-label="Add WhatsApp emoji reaction"
              title="React with emoji"
              className="min-h-[36px] min-w-[36px] px-2 rounded-xl bg-[#F0F2F5] text-[#54656F] hover:bg-[#E4E7EB] flex items-center justify-center transition-colors cursor-pointer"
            >
              <SmilePlus className="w-4 h-4" />
            </button>

            {showEmojiTray && (
              <div className="absolute bottom-full left-0 mb-1.5 z-30 bg-white border border-[#D1D7DB] rounded-2xl shadow-xl px-2 py-1.5 flex items-center gap-1">
                {WHATSAPP_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onEmojiReact(message, emoji);
                      setShowEmojiTray(false);
                    }}
                    className={`w-8 h-8 rounded-xl hover:bg-[#F0F2F5] text-lg flex items-center justify-center cursor-pointer ${
                      userEmojis.includes(emoji) ? 'bg-[var(--theme-bubble-self)]' : ''
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <time
            dateTime={new Date(message.publishAt).toISOString()}
            className="font-mono-tabular text-[11px] text-[#667781] whitespace-nowrap"
          >
            {formatMessageTime(message.publishAt)}
          </time>

          {isAdminMode && (
            <div className="flex items-center gap-1">
              {onTogglePin && message.published && (
                <button
                  type="button"
                  disabled={isPinning}
                  onClick={() => void onTogglePin(message)}
                  aria-label={message.pinned ? 'Unpin broadcast' : 'Pin broadcast'}
                  title={message.pinned ? 'Unpin message' : 'Pin message'}
                  className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                    message.pinned
                      ? 'text-[var(--theme-accent-text)] bg-[var(--theme-bubble-self)] hover:bg-[var(--theme-bubble-self)]/80'
                      : 'text-[#667781] hover:text-[var(--theme-primary)] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {message.pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                </button>
              )}

              {confirmDelete ? (
                <>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleConfirmDelete()}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {deleting ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#F0F2F5] text-[#54656F] text-xs font-medium hover:bg-[#E4E7EB] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete broadcast"
                  title="Delete broadcast"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
