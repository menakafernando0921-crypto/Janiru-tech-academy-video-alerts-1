import { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  buttonLabel?: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
  direction?: 'up' | 'down';
  disabled?: boolean;
}

const EMOJI_CATEGORIES: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
      '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋',
      '😎', '🤩', '🥳', '🤔', '😮', '😢', '😭', '🙏',
    ],
  },
  {
    label: 'Gestures',
    emojis: [
      '👍', '👎', '👏', '🙌', '🤝', '✌️', '🤞', '👌',
      '💪', '👋', '🖐️', '☝️', '🎉', '🔥', '✨', '💯',
    ],
  },
  {
    label: 'Hearts & Tech',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💖',
      '🎬', '📹', '🎥', '💻', '📱', '⚡', '🚀', '🔔',
    ],
  },
];

export function EmojiPickerPopover({
  onSelect,
  buttonLabel = 'Add emoji',
  buttonClassName,
  align = 'left',
  direction = 'up',
  disabled = false,
}: EmojiPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const currentCategory = EMOJI_CATEGORIES[activeTab] ?? EMOJI_CATEGORIES[0];

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={buttonLabel}
        aria-expanded={open}
        title={buttonLabel}
        className={
          buttonClassName ||
          'min-h-[38px] min-w-[38px] rounded-xl border border-[#D1D7DB] bg-white text-[#54656F] hover:text-[var(--theme-primary)] hover:bg-[#F8F9F8] disabled:opacity-50 flex items-center justify-center transition-colors cursor-pointer'
        }
      >
        <Smile className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Emoji picker"
          className={`absolute z-50 w-72 bg-white rounded-2xl border border-[#D1D7DB] shadow-xl p-2.5 ${
            direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          } ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          <div className="flex items-center gap-1 border-b border-[#F0F2F5] pb-2 mb-2">
            {EMOJI_CATEGORIES.map((cat, idx) => (
              <button
                key={cat.label}
                type="button"
                onClick={() => setActiveTab(idx)}
                className={`flex-1 py-1 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === idx
                    ? 'bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)]'
                    : 'text-[#54656F] hover:bg-[#F4F5F3]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-8 gap-1">
            {currentCategory.emojis.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onSelect(emoji);
                  setOpen(false);
                }}
                className="h-8 w-8 rounded-lg hover:bg-[#F0F2F5] active:scale-95 flex items-center justify-center text-lg transition-transform cursor-pointer"
                aria-label={`Insert ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
