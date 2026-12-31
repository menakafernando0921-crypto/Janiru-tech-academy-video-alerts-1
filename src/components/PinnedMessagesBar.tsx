import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ListFilter, Pin, PinOff } from 'lucide-react';

export interface PinnedBarItem {
  id: string;
  senderLabel?: string;
  previewText: string;
  pinnedAt: number;
  canUnpin?: boolean;
}

interface PinnedMessagesBarProps {
  items: PinnedBarItem[];
  onJumpToMessage: (messageId: string) => void;
  onUnpin?: (messageId: string) => void;
  maxWidthClass?: string;
}

export function PinnedMessagesBar({
  items,
  onJumpToMessage,
  onUnpin,
  maxWidthClass = 'max-w-4xl',
}: PinnedMessagesBarProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const prevTopIdRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const topId = items[0]?.id ?? null;
    if (topId && topId !== prevTopIdRef.current) {
      setActiveIndex(0);
    }
    prevTopIdRef.current = topId;
    if (items.length === 0) {
      setListOpen(false);
    }
  }, [items]);

  useEffect(() => {
    if (!listOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setListOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setListOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [listOpen]);

  if (items.length === 0) return null;

  const safeIndex = Math.min(activeIndex, items.length - 1);
  const current = items[safeIndex];

  const handleBarClick = () => {
    onJumpToMessage(current.id);
    if (items.length > 1) {
      setActiveIndex((safeIndex + 1) % items.length);
    }
  };

  const handleStep = (delta: -1 | 1) => {
    if (items.length <= 1) {
      onJumpToMessage(current.id);
      return;
    }
    const nextIdx = (safeIndex + delta + items.length) % items.length;
    setActiveIndex(nextIdx);
    onJumpToMessage(items[nextIdx].id);
  };

  return (
    <div
      ref={containerRef}
      className="relative z-20 bg-white/95 backdrop-blur-xs border-b border-[#E4E7E4] px-3 sm:px-4 py-1.5 shrink-0 shadow-2xs"
    >
      <div className={`${maxWidthClass} mx-auto w-full flex items-center gap-2`}>
        <button
          type="button"
          onClick={handleBarClick}
          title="Click to jump to this pinned message"
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left border-l-[3px] border-[var(--theme-primary)] pl-2.5 pr-1 py-0.5 rounded-r-lg hover:bg-black/[0.03] transition-colors cursor-pointer"
        >
          <span className="w-6 h-6 rounded-lg bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] flex items-center justify-center shrink-0">
            <Pin className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--theme-accent-text)] leading-tight">
              <span>
                {items.length > 1
                  ? `Pinned #${safeIndex + 1} of ${items.length}`
                  : 'Pinned Message'}
              </span>
              {current.senderLabel && (
                <span className="text-[#54656F] font-medium truncate">
                  · {current.senderLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-[#111B21] truncate leading-snug">
              {current.previewText}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => handleStep(-1)}
                aria-label="Previous pinned message"
                title="Previous pinned message"
                className="min-h-[30px] min-w-[28px] rounded-lg border border-[#DCE1E4] bg-white text-[#54656F] hover:text-[#111B21] hover:bg-[#F4F5F3] flex items-center justify-center cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleStep(1)}
                aria-label="Next pinned message"
                title="Next pinned message"
                className="min-h-[30px] min-w-[28px] rounded-lg border border-[#DCE1E4] bg-white text-[#54656F] hover:text-[#111B21] hover:bg-[#F4F5F3] flex items-center justify-center cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setListOpen((prev) => !prev)}
                aria-expanded={listOpen}
                aria-label={`View all ${items.length} pinned messages`}
                title="View all pinned messages"
                className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  listOpen
                    ? 'bg-[var(--theme-primary)] border-[var(--theme-primary)] text-white'
                    : 'bg-white border-[#DCE1E4] text-[var(--theme-accent-text)] hover:bg-[#F4F5F3]'
                }`}
              >
                <ListFilter className="w-3.5 h-3.5" />
                <span className="font-mono-tabular">{items.length}</span>
              </button>
            </>
          )}

          {current.canUnpin && onUnpin && (
            <button
              type="button"
              onClick={() => onUnpin(current.id)}
              aria-label="Unpin message"
              title="Unpin this message"
              className="min-h-[30px] min-w-[30px] rounded-lg border border-[#DCE1E4] bg-white text-[#667781] hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
            >
              <PinOff className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {listOpen && items.length > 1 && (
        <div
          className={`${maxWidthClass} mx-auto w-full mt-1.5 bg-white border border-[#D1D7DB] rounded-xl shadow-xl overflow-hidden`}
        >
          <div className="px-3 py-1.5 bg-[#F8F9FA] border-b border-[#E4E7E4] flex items-center justify-between text-[11px] font-semibold text-[#54656F]">
            <span>All Pinned Messages ({items.length})</span>
            <span className="font-normal">Tap any message to jump</span>
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-[#EEF1F3]">
            {items.map((item, idx) => {
              const isCurrent = idx === safeIndex;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 px-2.5 py-2 ${
                    isCurrent ? 'bg-[var(--theme-bubble-self)]/45' : 'hover:bg-[#F8F9FA]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setListOpen(false);
                      onJumpToMessage(item.id);
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--theme-accent-text)]">
                      <span className="font-mono-tabular">#{idx + 1}</span>
                      {item.senderLabel && (
                        <span className="text-[#54656F] truncate">· {item.senderLabel}</span>
                      )}
                    </div>
                    <p className="text-xs text-[#111B21] truncate">{item.previewText}</p>
                  </button>
                  {item.canUnpin && onUnpin && (
                    <button
                      type="button"
                      onClick={() => onUnpin(item.id)}
                      aria-label="Unpin message"
                      title="Unpin"
                      className="min-h-[28px] min-w-[28px] rounded-lg text-[#667781] hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
