import { CheckCircle2, Info, LogOut, Search, ShieldCheck, X } from 'lucide-react';
import type { MessageFilter, SupportUserSession } from '../types';
import { useChannelLogo } from '../utils/appearanceContext';
import { isValidImageSource } from '../utils/formatters';
import { ChannelAvatar } from './ChannelAvatar';

interface ChannelSidebarProps {
  channelName: string;
  description: string;
  totalFollowers: number;
  publishedCount: number;
  isFollowing: boolean;
  followPending: boolean;
  searchQuery: string;
  filter: MessageFilter;
  isAdminMode: boolean;
  visitorSession?: SupportUserSession | null;
  onVisitorLogout?: () => void;
  onToggleFollow: () => void;
  onSearchChange: (val: string) => void;
  onFilterChange: (filter: MessageFilter) => void;
  onProfileClick: () => void;
  onOpenInfoModal: () => void;
  onOpenAdminModal: () => void;
  onExitAdminMode: () => void;
}

export function ChannelSidebar({
  channelName,
  description,
  totalFollowers,
  publishedCount,
  isFollowing,
  followPending,
  searchQuery,
  filter,
  isAdminMode,
  visitorSession,
  onVisitorLogout,
  onToggleFollow,
  onSearchChange,
  onFilterChange,
  onProfileClick,
  onOpenInfoModal,
  onOpenAdminModal,
  onExitAdminMode,
}: ChannelSidebarProps) {
  const logoUrl = useChannelLogo();
  return (
    <aside className="hidden lg:flex lg:flex-col w-[348px] xl:w-[376px] shrink-0 bg-white border-r border-[#E4E7E4] h-dvh overflow-y-auto">
      <div className="p-6 border-b border-[#F0F2F5]">
        <div
          onClick={onProfileClick}
          className="flex flex-col items-center text-center cursor-pointer select-none group"
          title="Click to view Channel Info"
        >
          <ChannelAvatar
            size="lg"
            className="ring-4 ring-[#008069]/10 group-hover:ring-[var(--theme-primary)]/30 transition-all mb-3.5"
          />
          <h2 className="text-xl font-bold text-[#111B21] group-hover:text-[var(--theme-primary)] transition-colors flex items-center justify-center gap-1.5 leading-snug">
            <span>{channelName}</span>
            <CheckCircle2
              className="w-5 h-5 text-[var(--theme-primary)] shrink-0"
              aria-label="Verified channel"
            />
          </h2>
          <p className="text-xs text-[#667781] mt-1 font-mono-tabular">
            {totalFollowers.toLocaleString()} followers · {publishedCount}{' '}
            {publishedCount === 1 ? 'update' : 'updates'}
          </p>
        </div>

        <button
          type="button"
          disabled={followPending}
          onClick={onToggleFollow}
          className={`mt-5 w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            isFollowing
              ? 'bg-[#F0F2F5] text-[var(--theme-primary)] border border-[var(--theme-primary)]/30 hover:bg-[#E4E7EB]'
              : 'bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)]'
          }`}
        >
          {followPending ? 'Updating...' : isFollowing ? 'Following ✓' : 'Follow Channel'}
        </button>

        <div className="mt-2.5">
          <button
            type="button"
            onClick={onOpenInfoModal}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D1D7DB] bg-white hover:bg-[#F4F5F3] text-xs font-semibold text-[#3B4A54] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
            <span>Channel Info</span>
          </button>
        </div>

        <p className="mt-4 text-xs text-[#54656F] leading-relaxed text-center">{description}</p>
      </div>

      <div className="p-5 space-y-4 flex-1">
        <div>
          <label htmlFor="desktop-feed-search" className="sr-only">
            Search channel updates
          </label>
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#667781] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="desktop-feed-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search video alerts..."
              className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-[#F4F5F3] border border-transparent text-sm text-[#111B21] placeholder:text-[#667781] focus:bg-white focus:border-[var(--theme-primary)] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#667781] hover:text-[#111B21] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter channel updates"
          className="grid grid-cols-3 gap-1 p-1 bg-[#F0F2F5] rounded-xl"
        >
          {(['all', 'media', 'links'] as const).map((tab) => {
            const label = tab === 'all' ? 'All' : tab === 'media' ? 'Media' : 'Links';
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(tab)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#111B21] shadow-xs font-semibold'
                    : 'text-[#54656F] hover:text-[#111B21]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#F0F2F5]">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F8F9F8] border border-[#E9EDEF]">
            <img
              src={logoUrl}
              alt="Channel alerts icon"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover shrink-0 bg-white"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111B21]">Video Alerts & Updates</p>
              <p className="text-[11px] text-[#667781] leading-snug">
                Tap profile picture or name for Channel Info, video alerts & polls.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-[#F0F2F5] bg-[#FAFBFB] space-y-2.5">
        {!isAdminMode && visitorSession && (
          <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white border border-[#E4E7E4]">
            <div className="flex items-center gap-2.5 min-w-0">
              {isValidImageSource(visitorSession.avatarData) && (
                <img
                  src={visitorSession.avatarData}
                  alt={visitorSession.username}
                  className="w-8 h-8 rounded-full object-cover border border-black/10 shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111B21] truncate">
                  {visitorSession.username}
                </p>
                <p className="text-[10px] text-[#667781] truncate">
                  {visitorSession.email || 'Private chat ready'}
                </p>
              </div>
            </div>
            {onVisitorLogout && (
              <button
                type="button"
                onClick={onVisitorLogout}
                title="Sign Out"
                aria-label="Sign Out"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-[#54656F] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {isAdminMode ? (
          <button
            type="button"
            onClick={onExitAdminMode}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#111B21] text-white hover:bg-[#23313B] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Close Admin Panel</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAdminModal}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#D1D7DB] bg-white text-xs font-medium text-[#54656F] hover:text-[var(--theme-primary)] hover:border-[var(--theme-primary)]/40 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin Panel</span>
          </button>
        )}
      </div>
    </aside>
  );
}
