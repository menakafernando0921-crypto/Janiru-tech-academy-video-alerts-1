import { useEffect } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  FileText,
  Globe,
  Info,
  Mail,
  Pencil,
  Phone,
  X,
} from 'lucide-react';
import type { ChannelData } from '../types';
import { isSafeHttpUrl, parseTextSegments } from '../utils/formatters';
import { ChannelAvatar } from './ChannelAvatar';

interface ChannelInfoModalProps {
  isOpen: boolean;
  channelData: ChannelData;
  publishedCount: number;
  isFollowing: boolean;
  followPending: boolean;
  isAdminMode: boolean;
  onToggleFollow: () => void;
  onEditInfo: () => void;
  onClose: () => void;
}

export function ChannelInfoModal({
  isOpen,
  channelData,
  publishedCount,
  isFollowing,
  followPending,
  isAdminMode,
  onToggleFollow,
  onEditInfo,
  onClose,
}: ChannelInfoModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const info = channelData.info ?? {
    visible: true,
    about: '',
    contactEmail: '',
    contactPhone: '',
    websiteUrl: '',
    scheduleNote: '',
    customNotes: '',
    customItems: [],
  };
  const isInfoPublic = info.visible !== false;
  const totalFollowers = channelData.baseFollowers + channelData.followerCount;
  const safeWebsite = info.websiteUrl && isSafeHttpUrl(info.websiteUrl) ? info.websiteUrl : '';
  const allCustomItems = Array.isArray(info.customItems) ? info.customItems : [];
  const visibleCustomItems = isAdminMode
    ? allCustomItems
    : allCustomItems.filter((item) => !item.hidden);

  const hasExtraInfo = Boolean(
    info.about ||
      info.scheduleNote ||
      info.contactPhone ||
      info.contactEmail ||
      safeWebsite ||
      info.customNotes ||
      visibleCustomItems.length > 0
  );

  const shouldRenderDetails = hasExtraInfo && (isInfoPublic || isAdminMode);

  const renderLinkedText = (text: string) =>
    parseTextSegments(text).map((seg, i) =>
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
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Channel Information"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] bg-white rounded-2xl shadow-2xl border border-black/10 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="bg-[var(--theme-primary)] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5" />
            <h2 className="text-base font-semibold">Channel Info</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {isAdminMode && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditInfo();
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Manage Info</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close channel info"
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#FAFBFB]">
          {isAdminMode && !isInfoPublic && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>Channel Info details are hidden from visitors right now.</span>
              </span>
            </div>
          )}

          <div className="flex flex-col items-center text-center bg-white rounded-2xl border border-[#E4E7E4] p-5">
            <ChannelAvatar size="lg" className="ring-4 ring-[var(--theme-primary)]/10 mb-3" />
            <h3 className="text-xl font-bold text-[#111B21] inline-flex items-center gap-1.5">
              <span>{channelData.name}</span>
              <CheckCircle2
                className="w-5 h-5 text-[var(--theme-primary)] shrink-0"
                aria-label="Verified channel"
              />
            </h3>
            <p className="text-xs text-[#667781] mt-1 font-mono-tabular">
              Public Channel · {totalFollowers.toLocaleString()} followers · {publishedCount}{' '}
              {publishedCount === 1 ? 'post' : 'posts'}
            </p>
            {channelData.description && (
              <p className="mt-3 text-sm text-[#3B4A54] leading-relaxed">
                {channelData.description}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                type="button"
                disabled={followPending}
                onClick={onToggleFollow}
                className={`min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  isFollowing
                    ? 'bg-[#F0F2F5] text-[var(--theme-primary)] border border-[var(--theme-primary)]/30 hover:bg-[#E4E7EB]'
                    : 'bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)]'
                }`}
              >
                {followPending ? 'Updating...' : isFollowing ? 'Following ✓' : 'Follow Channel'}
              </button>
            </div>
          </div>

          {shouldRenderDetails ? (
            <div className="bg-white rounded-2xl border border-[#E4E7E4] divide-y divide-[#F0F2F5]">
              {info.about && (
                <div className="p-4 space-y-1">
                  <div className="text-xs font-semibold text-[var(--theme-primary)] flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" />
                    <span>About</span>
                  </div>
                  <p className="text-sm text-[#111B21] whitespace-pre-wrap leading-relaxed">
                    {renderLinkedText(info.about)}
                  </p>
                </div>
              )}

              {info.scheduleNote && (
                <div className="p-4 space-y-1">
                  <div className="text-xs font-semibold text-[var(--theme-primary)] flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Class / Upload Schedule</span>
                  </div>
                  <p className="text-sm text-[#111B21] whitespace-pre-wrap leading-relaxed">
                    {renderLinkedText(info.scheduleNote)}
                  </p>
                </div>
              )}

              {(info.contactPhone || info.contactEmail || safeWebsite) && (
                <div className="p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--theme-primary)]">
                    Contact & Links
                  </div>
                  {info.contactPhone && (
                    <div className="flex items-center gap-2.5 text-sm text-[#111B21]">
                      <Phone className="w-4 h-4 text-[#667781] shrink-0" />
                      <span className="font-mono-tabular">{info.contactPhone}</span>
                    </div>
                  )}
                  {info.contactEmail && (
                    <div className="flex items-center gap-2.5 text-sm text-[#111B21]">
                      <Mail className="w-4 h-4 text-[#667781] shrink-0" />
                      <a
                        href={`mailto:${info.contactEmail}`}
                        className="text-[#027EB5] hover:underline break-all"
                      >
                        {info.contactEmail}
                      </a>
                    </div>
                  )}
                  {safeWebsite && (
                    <div className="flex items-center gap-2.5 text-sm text-[#111B21]">
                      <Globe className="w-4 h-4 text-[#667781] shrink-0" />
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#027EB5] hover:underline inline-flex items-center gap-1 break-all"
                      >
                        <span>{safeWebsite}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {info.customNotes && (
                <div className="p-4 space-y-1">
                  <div className="text-xs font-semibold text-[var(--theme-primary)] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Additional Information & Rules</span>
                  </div>
                  <p className="text-sm text-[#111B21] whitespace-pre-wrap leading-relaxed">
                    {renderLinkedText(info.customNotes)}
                  </p>
                </div>
              )}

              {visibleCustomItems.map((item) => (
                <div key={item.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--theme-primary)] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      <span>{item.title}</span>
                    </div>
                    {isAdminMode && item.hidden && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                        Hidden from visitors
                      </span>
                    )}
                  </div>
                  {item.content && (
                    <p className="text-sm text-[#111B21] whitespace-pre-wrap leading-relaxed">
                      {renderLinkedText(item.content)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E4E7E4] p-4 text-center">
              <p className="text-xs text-[#667781]">
                {isAdminMode
                  ? 'No extra channel details visible yet. Tap "Manage Info" above to add, edit, or show details.'
                  : 'Official updates, tutorial alerts, polls, and live classes are shared in this channel.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
