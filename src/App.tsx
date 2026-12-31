import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Lock, LogOut, Search, ShieldCheck, X } from 'lucide-react';
import { AdminBackupModal } from './components/AdminBackupModal';
import { AdminChatPanel } from './components/AdminChatPanel';
import { AdminComposer, type PollDraftPayload } from './components/AdminComposer';
import { AdminInfoModal } from './components/AdminInfoModal';
import { AuthModal } from './components/AuthModal';
import { ChannelAvatar } from './components/ChannelAvatar';
import { ChannelInfoModal } from './components/ChannelInfoModal';
import { ChannelSidebar } from './components/ChannelSidebar';
import { DocumentPreviewModal, type PdfPreviewTarget } from './components/DocumentPreviewModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImageLightbox } from './components/ImageLightbox';
import { MessageCard } from './components/MessageCard';
import { PinnedMessagesBar, type PinnedBarItem } from './components/PinnedMessagesBar';
import { ThemeWallpaperModal } from './components/ThemeWallpaperModal';
import { VisitorChatWidget } from './components/VisitorChatWidget';
import { WallpaperVideoLayer } from './components/WallpaperVideoLayer';
import { WelcomeCelebrationModal } from './components/WelcomeCelebrationModal';
import {
  CHANNEL_AVATAR_URL,
  DEFAULT_BASE_FOLLOWERS,
  DEFAULT_CHANNEL_DESCRIPTION,
  DEFAULT_CHANNEL_NAME,
  type BackupSummary,
  type ChannelAppearance,
  type ChannelData,
  type ChannelInfoDetails,
  type ChannelMessage,
  type MessageFilter,
  type ReactionType,
  type SupportUserSession,
  type ToastNotice,
  type UserReactionState,
} from './types';
import { AppearanceProvider, ChannelLogoProvider } from './utils/appearanceContext';
import { uploadAudioClip, type AudioAttachmentDraft } from './utils/audioUpload';
import { uploadDocumentFile } from './utils/documentUpload';
import { containsLink, formatAudioClock, formatDateDivider } from './utils/formatters';
import { applyAppearanceToDocument, DEFAULT_APPEARANCE } from './utils/theme';
import { subscribeToStreamEvent } from './utils/streamClient';
import { uploadVideoFileChunked } from './utils/videoUpload';

function getOrCreateSubscriberId(): string {
  const key = 'jta_subscriber_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = `sub_${crypto.randomUUID().replace(/-/g, '')}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `sub_${Math.random().toString(36).slice(2, 18)}`;
  }
}

const DEFAULT_INFO: ChannelInfoDetails = {
  visible: true,
  about: '',
  contactEmail: '',
  contactPhone: '',
  websiteUrl: '',
  scheduleNote: '',
  customNotes: '',
  customItems: [],
};

function ChannelApp() {
  const [subscriberId] = useState<string>(() => getOrCreateSubscriberId());
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [hasPasscode, setHasPasscode] = useState<boolean>(true);
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [supportUserSession, setSupportUserSession] = useState<SupportUserSession | null>(null);

  const [channelData, setChannelData] = useState<ChannelData>({
    name: DEFAULT_CHANNEL_NAME,
    description: DEFAULT_CHANNEL_DESCRIPTION,
    baseFollowers: DEFAULT_BASE_FOLLOWERS,
    followerCount: 0,
    logoUrl: CHANNEL_AVATAR_URL,
    info: DEFAULT_INFO,
  });
  const [appearance, setAppearance] = useState<ChannelAppearance>(DEFAULT_APPEARANCE);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [adminInfoModalOpen, setAdminInfoModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [backupSaving, setBackupSaving] = useState(false);
  const [backupDownloading, setBackupDownloading] = useState(false);
  const [lastBackup, setLastBackup] = useState<BackupSummary | null>(null);

  const [isFollowing, setIsFollowing] = useState(false);
  const [followPending, setFollowPending] = useState(false);

  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [userReactions, setUserReactions] = useState<Record<string, UserReactionState>>({});
  const [reactingKey, setReactingKey] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MessageFilter>('all');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [welcomeSession, setWelcomeSession] = useState<SupportUserSession | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    src: string;
    alreadyWatermarked?: boolean;
  } | null>(null);
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewTarget | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [highlightedChannelMsgId, setHighlightedChannelMsgId] = useState<string | null>(null);
  const [pinningChannelMsgId, setPinningChannelMsgId] = useState<string | null>(null);

  const clickCountRef = useRef(0);
  const clickTimerRef = useRef<number | null>(null);
  const singleClickInfoTimerRef = useRef<number | null>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const prevPublishedIdsRef = useRef<Set<string> | null>(null);
  const channelMessageNodesRef = useRef<Map<string, HTMLElement>>(new Map());
  const suppressAutoScrollRef = useRef(false);
  const channelVersionRef = useRef<string | null>(null);
  const fetchSeqRef = useRef(0);

  const notify = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  const activeAuthToken = adminToken || supportUserSession?.token || null;

  const buildVisitorHeaders = useCallback(
    (tokenOverride?: string | null, withJson = false) => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (withJson) {
        headers['Content-Type'] = 'application/json';
      }
      const token = tokenOverride !== undefined ? tokenOverride : activeAuthToken;
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      return headers;
    },
    [activeAuthToken]
  );

  const fetchChannelState = useCallback(
    async (tokenOverride?: string | null, options?: { force?: boolean }) => {
      const seq = ++fetchSeqRef.current;
      const token = tokenOverride !== undefined ? tokenOverride : activeAuthToken;
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const params = new URLSearchParams({ subscriberId });
      if (!options?.force && channelVersionRef.current) {
        params.set('v', channelVersionRef.current);
      }

      const res = await fetch(`/api/channel?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        throw new Error('Failed to load channel updates.');
      }
      const data = (await res.json()) as {
        unchanged?: boolean;
        version?: string;
        requiresVerification?: boolean;
        channel?: ChannelData;
        appearance?: ChannelAppearance;
        isFollowing?: boolean;
        messages?: ChannelMessage[];
        userReactions?: Record<string, UserReactionState>;
      };

      // Ignore stale responses superseded by a newer fetch
      if (seq !== fetchSeqRef.current) return;

      if (data.version) {
        channelVersionRef.current = data.version;
      }
      if (data.unchanged || !data.channel || !Array.isArray(data.messages)) {
        setMessagesLoading(false);
        return;
      }

      setChannelData({
        ...data.channel,
        info: data.channel.info ?? DEFAULT_INFO,
      });
      if (data.appearance) {
        setAppearance(data.appearance);
      }

      setIsFollowing(Boolean(data.isFollowing));
      setMessages(data.messages);
      setUserReactions(data.userReactions || {});
      setMessagesLoading(false);

      const liveIds = new Set(data.messages.filter((m) => m.published).map((m) => m.id));
      if (prevPublishedIdsRef.current !== null && data.isFollowing) {
        for (const msg of data.messages) {
          if (msg.published && !prevPublishedIdsRef.current.has(msg.id)) {
            if ('Notification' in window && Notification.permission === 'granted') {
              try {
                new Notification(data.channel.name || DEFAULT_CHANNEL_NAME, {
                  body: msg.text
                    ? msg.text.slice(0, 120)
                    : msg.poll
                      ? `New Poll: ${msg.poll.question}`
                      : 'New video alert posted!',
                  icon: data.channel.logoUrl || CHANNEL_AVATAR_URL,
                });
              } catch {
                // Ignore restricted notification errors
              }
            }
          }
        }
      }
      prevPublishedIdsRef.current = liveIds;
    },
    [activeAuthToken, subscriberId]
  );

  const fetchAdminStatus = useCallback(async (): Promise<{
    authenticated: boolean;
    token?: string;
  } | null> => {
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch('/api/admin/status', {
        cache: 'no-store',
        credentials: 'include',
        headers,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        hasPasscode: boolean;
        authenticated: boolean;
        token?: string;
      };
      setHasPasscode(data.hasPasscode);
      if (data.authenticated && data.token) {
        setAdminToken(data.token);
        setIsAdminMode(true);
        return { authenticated: true, token: data.token };
      }
      if (!data.authenticated && adminToken) {
        setAdminToken(null);
        setIsAdminMode(false);
      }
      return { authenticated: Boolean(data.authenticated) };
    } catch {
      return null;
    }
  }, [adminToken]);

  const fetchVisitorSession = useCallback(async (): Promise<SupportUserSession | null> => {
    try {
      const res = await fetch('/api/visitor/session', {
        cache: 'no-store',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: SupportUserSession;
      };
      if (data.authenticated && data.user) {
        setSupportUserSession(data.user);
        return data.user;
      }
      setSupportUserSession(null);
      return null;
    } catch {
      return null;
    }
  }, []);

  const fetchBackupStatus = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/admin/backup/status', {
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { lastBackupMeta?: BackupSummary | null };
      if (data.lastBackupMeta) {
        setLastBackup(data.lastBackupMeta);
      }
    } catch {
      // Ignore transient backup status fetch failures
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootstrapSession = async () => {
      try {
        const [adminStatus, visitorUser] = await Promise.all([
          fetchAdminStatus(),
          fetchVisitorSession(),
        ]);
        if (cancelled) return;
        if (adminStatus?.token) {
          void fetchBackupStatus(adminStatus.token);
        }
        const resolvedToken = adminStatus?.token || visitorUser?.token || null;
        await fetchChannelState(resolvedToken, { force: true });
      } catch {
        if (!cancelled) setMessagesLoading(false);
      }
    };
    void bootstrapSession();
    return () => {
      cancelled = true;
    };
    // Run once on initial mount so channel feed loads immediately and sessions restore cleanly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    applyAppearanceToDocument(appearance);
  }, [appearance]);

  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;

    let ogUrlMeta = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.content = canonicalUrl;
  }, []);

  // Real-time Server-Sent Events stream with polling & focus fallback for multi-device sync
  useEffect(() => {
    const refreshSilently = () => {
      void fetchChannelState().catch(() => {});
    };
    const unsubSync = subscribeToStreamEvent('sync', () => {
      void fetchChannelState(undefined, { force: true }).catch(() => {});
    });
    const unsubConnected = subscribeToStreamEvent('connected', refreshSilently);
    const handleFocusOrVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshSilently();
      }
    };
    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshSilently();
      }
    }, 4000);
    return () => {
      unsubSync();
      unsubConnected();
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      window.clearInterval(timer);
    };
  }, [fetchChannelState]);

  const scheduledMessages = useMemo(
    () => messages.filter((m) => !m.published),
    [messages]
  );

  const publishedMessages = useMemo(() => {
    return messages.filter((m) => m.published);
  }, [messages]);

  const filteredMessages = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return publishedMessages.filter((msg) => {
      if (filter === 'media' && !msg.imageData && !msg.videoUrl && !msg.audioUrl && !msg.documentUrl) return false;
      if (filter === 'links' && !containsLink(msg.text)) return false;
      if (term) {
        const hay = [msg.text, msg.poll?.question ?? '', msg.documentName ?? ''].join(' ').toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [publishedMessages, filter, searchQuery]);

  useEffect(() => {
    if (suppressAutoScrollRef.current) {
      suppressAutoScrollRef.current = false;
      return;
    }
    if (!messagesLoading && filteredMessages.length > 0) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messagesLoading, filteredMessages.length]);

  const registerChannelMessageNode = useCallback((id: string, node: HTMLElement | null) => {
    if (node) {
      channelMessageNodesRef.current.set(id, node);
    } else {
      channelMessageNodesRef.current.delete(id);
    }
  }, []);

  const scrollAndHighlightChannelMsg = useCallback((messageId: string) => {
    const node = channelMessageNodesRef.current.get(messageId);
    if (!node) return false;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedChannelMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedChannelMsgId((curr) => (curr === messageId ? null : curr));
    }, 2000);
    return true;
  }, []);

  const handleJumpToChannelMessage = useCallback(
    (messageId: string) => {
      if (scrollAndHighlightChannelMsg(messageId)) return;
      if (searchQuery || filter !== 'all') {
        suppressAutoScrollRef.current = true;
        setSearchQuery('');
        setFilter('all');
        window.setTimeout(() => {
          scrollAndHighlightChannelMsg(messageId);
        }, 80);
      }
    },
    [scrollAndHighlightChannelMsg, searchQuery, filter]
  );

  const pinnedChannelItems = useMemo<PinnedBarItem[]>(() => {
    return publishedMessages
      .filter((m) => Boolean(m.pinned))
      .slice()
      .sort((a, b) => (b.pinnedAt ?? b.publishAt) - (a.pinnedAt ?? a.publishAt))
      .map((m) => ({
        id: m.id,
        previewText:
          m.text?.trim() ||
          (m.poll
            ? `Poll: ${m.poll.question}`
            : m.documentUrl
              ? `[Document: ${m.documentName || 'File'}]`
              : m.audioUrl
                ? m.audioDurationSec
                  ? `[Audio Clip · ${formatAudioClock(m.audioDurationSec)}]`
                  : '[Audio Clip]'
                : m.videoUrl
                  ? '[Video]'
                  : '[Image]'),
        pinnedAt: m.pinnedAt ?? m.publishAt,
        canUnpin: isAdminMode,
      }));
  }, [publishedMessages, isAdminMode]);

  const handleToggleFollow = async () => {
    setFollowPending(true);
    try {
      const res = await fetch('/api/follow', {
        method: 'POST',
        credentials: 'include',
        headers: buildVisitorHeaders(undefined, true),
        body: JSON.stringify({ subscriberId }),
      });
      if (!res.ok) throw new Error('Could not update follow status.');
      const data = (await res.json()) as { isFollowing: boolean; followerCount: number };
      setIsFollowing(data.isFollowing);
      setChannelData((prev) => ({ ...prev, followerCount: data.followerCount }));
      notify(data.isFollowing ? `Following ${channelData.name}!` : 'Unfollowed channel.', 'success');

      if (
        data.isFollowing &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        void Notification.requestPermission().catch(() => {});
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update follow status.', 'error');
    } finally {
      setFollowPending(false);
    }
  };

  const handleReact = async (message: ChannelMessage, type: ReactionType) => {
    const key = `${message.id}_${type}`;
    setReactingKey(key);
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(message.id)}/react`, {
        method: 'POST',
        credentials: 'include',
        headers: buildVisitorHeaders(undefined, true),
        body: JSON.stringify({ subscriberId, type }),
      });
      if (!res.ok) throw new Error('Could not save reaction.');
      const data = (await res.json()) as {
        message: ChannelMessage;
        reactionState: UserReactionState;
      };
      setMessages((prev) => prev.map((m) => (m.id === data.message.id ? data.message : m)));
      setUserReactions((prev) => ({ ...prev, [message.id]: data.reactionState }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save reaction.', 'error');
    } finally {
      setReactingKey(null);
    }
  };

  const handleEmojiReact = async (message: ChannelMessage, emoji: string) => {
    const key = `${message.id}_${emoji}`;
    setReactingKey(key);
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(message.id)}/react`, {
        method: 'POST',
        credentials: 'include',
        headers: buildVisitorHeaders(undefined, true),
        body: JSON.stringify({ subscriberId, emoji }),
      });
      if (!res.ok) throw new Error('Could not save emoji reaction.');
      const data = (await res.json()) as {
        message: ChannelMessage;
        reactionState: UserReactionState;
      };
      setMessages((prev) => prev.map((m) => (m.id === data.message.id ? data.message : m)));
      setUserReactions((prev) => ({ ...prev, [message.id]: data.reactionState }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save emoji reaction.', 'error');
    } finally {
      setReactingKey(null);
    }
  };

  const handleVotePoll = async (message: ChannelMessage, optionId: string) => {
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(message.id)}/vote`, {
        method: 'POST',
        credentials: 'include',
        headers: buildVisitorHeaders(undefined, true),
        body: JSON.stringify({ subscriberId, optionId }),
      });
      if (!res.ok) throw new Error('Could not record vote.');
      const data = (await res.json()) as {
        message: ChannelMessage;
        reactionState: UserReactionState;
      };
      setMessages((prev) => prev.map((m) => (m.id === data.message.id ? data.message : m)));
      setUserReactions((prev) => ({ ...prev, [message.id]: data.reactionState }));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to vote in poll.', 'error');
    }
  };

  const openAdminPrompt = () => {
    if (adminToken) {
      setIsAdminMode(true);
      return;
    }
    setAuthError(null);
    void fetchAdminStatus();
    setAuthModalOpen(true);
  };

  // Single-click opens Channel Info; Triple-click opens Admin Control Panel
  const handleProfileOrNameClick = () => {
    clickCountRef.current += 1;

    if (clickTimerRef.current) {
      window.clearTimeout(clickTimerRef.current);
    }
    if (singleClickInfoTimerRef.current) {
      window.clearTimeout(singleClickInfoTimerRef.current);
    }

    clickTimerRef.current = window.setTimeout(() => {
      clickCountRef.current = 0;
    }, 550);

    if (clickCountRef.current === 1) {
      singleClickInfoTimerRef.current = window.setTimeout(() => {
        setInfoModalOpen(true);
      }, 260);
    } else if (clickCountRef.current >= 3) {
      clickCountRef.current = 0;
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
      if (singleClickInfoTimerRef.current) window.clearTimeout(singleClickInfoTimerRef.current);
      openAdminPrompt();
    }
  };

  const handleUnlockAdmin = async (passcode: string) => {
    setAuthActionLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Incorrect passcode.');
        return;
      }

      setAdminToken(data.token);
      setIsAdminMode(true);
      setAuthModalOpen(false);
      await Promise.all([
        fetchChannelState(data.token, { force: true }),
        fetchBackupStatus(data.token),
      ]);
      notify('Admin Control Panel unlocked.', 'success');
    } catch {
      setAuthError('Could not verify passcode. Please try again.');
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleSetupPasscode = async (passcode: string) => {
    setAuthActionLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not save passcode.');
        return;
      }

      setHasPasscode(true);
      setAdminToken(data.token);
      setIsAdminMode(true);
      setAuthModalOpen(false);
      await Promise.all([
        fetchChannelState(data.token, { force: true }),
        fetchBackupStatus(data.token),
      ]);
      notify('Admin passcode saved and unlocked.', 'success');
    } catch {
      setAuthError('Could not save passcode. Please try again.');
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleAdminSessionExpired = useCallback(() => {
    setIsAdminMode(false);
    setAdminToken(null);
    void fetchChannelState(supportUserSession?.token ?? null, { force: true });
  }, [fetchChannelState, supportUserSession?.token]);

  const handleExitAdminMode = async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {
      // Ignore network errors on logout cleanup
    }
    setIsAdminMode(false);
    setAdminToken(null);
    void fetchChannelState(supportUserSession?.token ?? null, { force: true });
  };

  const handleVisitorJoined = (session: SupportUserSession) => {
    setSupportUserSession(session);
  };

  const handleVisitorLogout = async () => {
    try {
      await fetch('/api/visitor/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {
      // Ignore network errors on logout cleanup
    }
    setSupportUserSession(null);
    notify('Private chat cleared. Enter a name anytime to start again.', 'info');
  };

  const uploadVideoChunked = async (
    file: File,
    target: 'broadcast' | 'wallpaper',
    onProgress?: (pct: number) => void
  ): Promise<{ videoUrl?: string; appearance?: ChannelAppearance }> => {
    if (!adminToken) throw new Error('Admin session expired.');
    let lastShownPct = -1;
    try {
      return await uploadVideoFileChunked(file, target, adminToken, (pct) => {
        onProgress?.(pct);
        if (pct > 0 && pct < 100 && pct - lastShownPct >= 15) {
          lastShownPct = pct;
          notify(`Uploading video... ${pct}%`, 'info');
        }
      });
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        handleAdminSessionExpired();
      }
      throw err;
    }
  };

  const uploadBroadcastVideo = async (
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<string> => {
    const result = await uploadVideoChunked(file, 'broadcast', onProgress);
    if (!result.videoUrl) {
      throw new Error('Failed to upload video.');
    }
    return result.videoUrl;
  };

  // Admin Operations
  const handlePublishNow = async (payload: {
    text: string;
    imageData: string;
    videoFile: File | null;
    audioDraft: AudioAttachmentDraft | null;
    documentFile: File | null;
    poll: PollDraftPayload | null;
    onVideoProgress?: (pct: number) => void;
  }) => {
    if (!adminToken) throw new Error('Admin session expired.');
    const videoUrl = payload.videoFile
      ? await uploadBroadcastVideo(payload.videoFile, payload.onVideoProgress)
      : '';
    const uploadedAudio = payload.audioDraft
      ? await uploadAudioClip(payload.audioDraft, adminToken)
      : null;
    const uploadedDoc = payload.documentFile
      ? await uploadDocumentFile(payload.documentFile, adminToken)
      : null;

    const res = await fetch('/api/messages', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        text: payload.text,
        imageData: payload.imageData,
        videoUrl,
        audioUrl: uploadedAudio?.audioUrl ?? '',
        audioDurationSec: uploadedAudio?.audioDurationSec,
        ...(uploadedDoc ?? {}),
        poll: payload.poll,
        published: true,
        publishAt: Date.now(),
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      if (res.status === 401) handleAdminSessionExpired();
      throw new Error(data.error || 'Failed to publish update.');
    }
    await fetchChannelState(undefined, { force: true });
  };

  const handleSchedule = async (payload: {
    text: string;
    imageData: string;
    videoFile: File | null;
    audioDraft: AudioAttachmentDraft | null;
    documentFile: File | null;
    poll: PollDraftPayload | null;
    publishAt: number;
    onVideoProgress?: (pct: number) => void;
  }) => {
    if (!adminToken) throw new Error('Admin session expired.');
    const videoUrl = payload.videoFile
      ? await uploadBroadcastVideo(payload.videoFile, payload.onVideoProgress)
      : '';
    const uploadedAudio = payload.audioDraft
      ? await uploadAudioClip(payload.audioDraft, adminToken)
      : null;
    const uploadedDoc = payload.documentFile
      ? await uploadDocumentFile(payload.documentFile, adminToken)
      : null;

    const res = await fetch('/api/messages', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        text: payload.text,
        imageData: payload.imageData,
        videoUrl,
        audioUrl: uploadedAudio?.audioUrl ?? '',
        audioDurationSec: uploadedAudio?.audioDurationSec,
        ...(uploadedDoc ?? {}),
        poll: payload.poll,
        published: false,
        publishAt: payload.publishAt,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      if (res.status === 401) handleAdminSessionExpired();
      throw new Error(data.error || 'Failed to schedule update.');
    }
    await fetchChannelState(undefined, { force: true });
  };

  const handlePromoteScheduled = async (messageId: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/messages/${encodeURIComponent(messageId)}/publish`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${adminToken}`,
      },
    });
    if (!res.ok) {
      if (res.status === 401) handleAdminSessionExpired();
      notify('Failed to publish scheduled update.', 'error');
      return;
    }
    await fetchChannelState(undefined, { force: true });
    notify('Scheduled update published now.', 'success');
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${adminToken}`,
      },
    });
    if (!res.ok) {
      if (res.status === 401) handleAdminSessionExpired();
      notify('Failed to delete update.', 'error');
      return;
    }
    await fetchChannelState(undefined, { force: true });
    notify('Update deleted.', 'info');
  };

  const handleTogglePinChannelMessage = async (messageId: string, desiredPinned?: boolean) => {
    if (!adminToken || pinningChannelMsgId) return;
    setPinningChannelMsgId(messageId);
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(messageId)}/pin`, {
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
        handleAdminSessionExpired();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        message?: ChannelMessage;
        error?: string;
      };
      if (!res.ok || !data.message) {
        notify(data.error || 'Failed to update pin state.', 'error');
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === data.message!.id ? data.message! : m)));
      notify(data.message.pinned ? 'Message pinned.' : 'Message unpinned.', 'success');
    } catch {
      notify('Failed to update pin state.', 'error');
    } finally {
      setPinningChannelMsgId(null);
    }
  };

  const handleSaveChannelInfo = async (payload: {
    name: string;
    description: string;
    info: ChannelInfoDetails;
  }) => {
    if (!adminToken) throw new Error('Admin session expired.');
    const res = await fetch('/api/channel/info', {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      channel?: ChannelData;
      error?: string;
    };
    if (!res.ok || !data.channel) {
      if (res.status === 401) handleAdminSessionExpired();
      throw new Error(data.error || 'Failed to save channel information.');
    }
    setChannelData(data.channel);
  };

  const handleSaveAppearance = async (
    nextAppearance: ChannelAppearance,
    videoFile?: File | null,
    nextLogoUrl?: string
  ) => {
    if (!adminToken) throw new Error('Admin session expired.');

    const currentLogo = channelData.logoUrl || CHANNEL_AVATAR_URL;
    if (nextLogoUrl !== undefined && nextLogoUrl !== currentLogo) {
      const logoRes = await fetch('/api/channel/logo', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ logoUrl: nextLogoUrl }),
      });
      const logoData = (await logoRes.json().catch(() => ({}))) as {
        channel?: ChannelData;
        error?: string;
      };
      if (!logoRes.ok || !logoData.channel) {
        if (logoRes.status === 401) handleAdminSessionExpired();
        throw new Error(logoData.error || 'Failed to update organization logo.');
      }
      setChannelData(logoData.channel);
    }

    if (nextAppearance.wallpaperId === 'custom-video' && videoFile) {
      await uploadVideoChunked(videoFile, 'wallpaper');
    }

    const res = await fetch('/api/channel/appearance', {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        themeId: nextAppearance.themeId,
        wallpaperId: nextAppearance.wallpaperId,
        customWallpaperData: nextAppearance.customWallpaperData,
      }),
    });
    const data = (await res.json()) as { appearance?: ChannelAppearance; error?: string };
    if (!res.ok || !data.appearance) {
      if (res.status === 401) handleAdminSessionExpired();
      throw new Error(data.error || 'Failed to update theme & wallpaper.');
    }
    setAppearance(data.appearance);
  };

  const handleSaveAllChats = async () => {
    if (!adminToken || backupSaving) return;
    setBackupSaving(true);
    try {
      const res = await fetch('/api/admin/save-all', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        handleAdminSessionExpired();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as Partial<BackupSummary> & {
        error?: string;
      };
      if (!res.ok || typeof data.savedAt !== 'number' || !data.counts) {
        notify(data.error || 'Could not save all chats and media.', 'error');
        return;
      }
      const summary: BackupSummary = {
        savedAt: data.savedAt,
        counts: data.counts,
      };
      setLastBackup(summary);
      setBackupModalOpen(true);
      notify(
        `Saved ${summary.counts.messages} messages, ${summary.counts.photos} photos, ${summary.counts.videos} videos, ${summary.counts.audio} audio & ${summary.counts.documents ?? 0} documents.`,
        'success'
      );
    } catch {
      notify('Could not save backup. Please try again.', 'error');
    } finally {
      setBackupSaving(false);
    }
  };

  const handleDownloadBackupZip = async () => {
    if (!adminToken || backupDownloading) return;
    setBackupDownloading(true);
    try {
      const res = await fetch('/api/admin/backup/download', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        handleAdminSessionExpired();
        return;
      }
      if (!res.ok) {
        notify('Could not generate backup ZIP file.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `JaniruTechAcademy-backup-${stamp}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      notify('Full backup ZIP download started.', 'success');
    } catch {
      notify('Could not download backup ZIP file.', 'error');
    } finally {
      setBackupDownloading(false);
    }
  };

  const totalFollowers = channelData.baseFollowers + channelData.followerCount;
  const effectiveLogoUrl = channelData.logoUrl || CHANNEL_AVATAR_URL;

  return (
    <ChannelLogoProvider value={effectiveLogoUrl}>
      <AppearanceProvider value={appearance}>
        <div className="h-dvh w-full flex overflow-hidden bg-[#ECE8E0]">
          <ChannelSidebar
            channelName={channelData.name}
            description={channelData.description}
            totalFollowers={totalFollowers}
            publishedCount={publishedMessages.length}
            isFollowing={isFollowing}
            followPending={followPending}
            searchQuery={searchQuery}
            filter={filter}
            isAdminMode={isAdminMode}
            visitorSession={supportUserSession}
            onVisitorLogout={() => void handleVisitorLogout()}
            onToggleFollow={() => void handleToggleFollow()}
            onSearchChange={setSearchQuery}
            onFilterChange={setFilter}
            onProfileClick={handleProfileOrNameClick}
            onOpenInfoModal={() => setInfoModalOpen(true)}
            onOpenAdminModal={openAdminPrompt}
            onExitAdminMode={() => void handleExitAdminMode()}
          />

          <main className="flex-1 flex flex-col min-w-0 h-dvh relative">
            <header className="bg-[var(--theme-primary)] text-white px-4 lg:px-6 h-[60px] flex items-center justify-between gap-3 shrink-0 shadow-xs z-10">
              <div
                onClick={handleProfileOrNameClick}
                className="flex items-center gap-3 min-w-0 cursor-pointer select-none"
                title="Click to view Channel Info"
              >
                <ChannelAvatar size="sm" className="border-2 border-white/90 lg:hidden" />
                <div className="min-w-0">
                  <h1 className="text-base font-semibold flex items-center gap-1.5 truncate">
                    <span className="truncate">{channelData.name}</span>
                    <CheckCircle2
                      className="w-4 h-4 text-white/90 shrink-0"
                      aria-label="Verified channel"
                    />
                  </h1>
                  <p className="text-xs text-white/85 font-mono-tabular truncate lg:hidden">
                    {totalFollowers.toLocaleString()} followers · Tap for info
                  </p>
                  <p className="hidden lg:block text-xs text-white/85 truncate">
                    Video Alerts · Click name for Channel Info
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((prev) => !prev)}
                  aria-label="Search and filter updates"
                  className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-white/90 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Search className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  disabled={followPending}
                  onClick={() => void handleToggleFollow()}
                  className={`lg:hidden min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isFollowing
                      ? 'bg-transparent text-white border border-white/80 hover:bg-white/10'
                      : 'bg-white text-[var(--theme-primary)] hover:bg-[#F0F2F5]'
                  }`}
                >
                  {followPending ? '...' : isFollowing ? 'Following ✓' : 'Follow'}
                </button>

                {isAdminMode ? (
                  <button
                    type="button"
                    onClick={() => void handleExitAdminMode()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span className="hidden sm:inline">Close Admin</span>
                  </button>
                ) : (
                  supportUserSession && (
                    <button
                      type="button"
                      onClick={() => void handleVisitorLogout()}
                      title={`Signed in as ${supportUserSession.username} — Sign out`}
                      aria-label="Sign out"
                      className="lg:hidden min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </header>

            {mobileSearchOpen && (
              <div className="lg:hidden bg-white border-b border-[#E4E7E4] px-4 py-3 space-y-2.5 shrink-0">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#667781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search video alerts..."
                    className="w-full min-h-[40px] pl-9 pr-8 py-1.5 rounded-xl bg-[#F4F5F3] text-sm text-[#111B21] focus:outline-none focus:ring-2 focus:ring-[#008069]/30"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-[#667781]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F0F2F5] rounded-xl">
                  {(['all', 'media', 'links'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        filter === tab
                          ? 'bg-white text-[#111B21] shadow-xs font-semibold'
                          : 'text-[#54656F]'
                      }`}
                    >
                      {tab === 'all' ? 'All' : tab === 'media' ? 'Media' : 'Links'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {toast && (
              <div
                role="status"
                aria-live="polite"
                className={`fixed top-16 right-4 z-[70] max-w-xs px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium border ${
                  toast.tone === 'error'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : toast.tone === 'success'
                      ? 'bg-[#D9FDD3] text-[#006B58] border-[#008069]/20'
                      : 'bg-white text-[#111B21] border-black/10'
                }`}
              >
                {toast.message}
              </div>
            )}

            <PinnedMessagesBar
              items={pinnedChannelItems}
              onJumpToMessage={handleJumpToChannelMessage}
              onUnpin={
                isAdminMode
                  ? (id) => void handleTogglePinChannelMessage(id, false)
                  : undefined
              }
              maxWidthClass="max-w-3xl"
            />

            <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
              <WallpaperVideoLayer overlayClass="bg-black/15" />
              <div
                className={`relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-5 ${
                  appearance.wallpaperId === 'custom-video' ? 'bg-transparent' : 'channel-canvas-bg'
                } ${isAdminMode ? 'pb-16' : ''}`}
              >
                <div className="max-w-3xl mx-auto flex flex-col gap-3">
                  <div className="self-center bg-[#E1F3FB] text-[#54656F] text-xs font-medium px-3.5 py-1.5 rounded-lg shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
                    Channel Updates
                  </div>

                  {messagesLoading ? (
                    <div className="space-y-3 py-2" aria-label="Loading channel updates">
                      {[1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className="bg-white/80 rounded-2xl rounded-tl-sm p-4 max-w-[78%] border border-black/[0.04] space-y-2.5"
                        >
                          <div className="h-3.5 bg-[#E9EDEF] rounded w-3/4" />
                          <div className="h-3.5 bg-[#E9EDEF] rounded w-1/2" />
                          <div className="h-3 bg-[#F0F2F5] rounded w-24 mt-2" />
                        </div>
                      ))}
                    </div>
                  ) : filteredMessages.length === 0 ? (
                    <div className="self-center my-10 max-w-sm bg-white/95 rounded-2xl border border-black/[0.06] p-6 text-center shadow-xs">
                      <p className="text-sm font-semibold text-[#111B21]">
                        {searchQuery || filter !== 'all'
                          ? 'No matching alerts found'
                          : 'No video alerts posted yet'}
                      </p>
                      <p className="text-xs text-[#54656F] mt-1.5 leading-relaxed">
                        {searchQuery || filter !== 'all'
                          ? 'Try clearing your search or switching back to All updates.'
                          : `Follow ${channelData.name} to stay notified as soon as new video alerts are broadcast.`}
                      </p>
                      {(searchQuery || filter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setFilter('all');
                          }}
                          className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-[var(--theme-primary)] text-white text-xs font-semibold hover:bg-[var(--theme-primary-hover)] transition-colors cursor-pointer"
                        >
                          Show All Updates
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredMessages.map((msg, index) => {
                      const prev = index > 0 ? filteredMessages[index - 1] : null;
                      const currentLabel = formatDateDivider(msg.publishAt);
                      const prevLabel = prev ? formatDateDivider(prev.publishAt) : null;
                      const showDivider = currentLabel !== prevLabel;

                      return (
                        <div key={msg.id} className="flex flex-col gap-3">
                          {showDivider && (
                            <div className="self-center bg-white/90 text-[#54656F] text-[11px] font-medium px-3 py-1 rounded-lg border border-black/[0.05]">
                              {currentLabel}
                            </div>
                          )}
                          <MessageCard
                            message={msg}
                            userReactions={
                              userReactions[msg.id] ?? {
                                likes: false,
                                hearts: false,
                                emojis: [],
                                pollVotes: [],
                              }
                            }
                            isAdminMode={isAdminMode}
                            reactingKey={reactingKey}
                            isHighlighted={highlightedChannelMsgId === msg.id}
                            isPinning={pinningChannelMsgId === msg.id}
                            authToken={activeAuthToken}
                            onNotify={notify}
                            onReact={(m, t) => void handleReact(m, t)}
                            onEmojiReact={(m, e) => void handleEmojiReact(m, e)}
                            onVotePoll={(m, optId) => void handleVotePoll(m, optId)}
                            onTogglePin={(m) => handleTogglePinChannelMessage(m.id)}
                            onDelete={handleDeleteMessage}
                            onImageClick={(src, options) =>
                              setLightboxState({ src, alreadyWatermarked: options?.alreadyWatermarked })
                            }
                            onPreviewPdf={setPdfPreview}
                            registerNode={registerChannelMessageNode}
                          />
                        </div>
                      );
                    })
                  )}

                  <div ref={feedEndRef} />
                </div>
              </div>

              {isAdminMode && adminToken ? (
                <AdminChatPanel
                  adminToken={adminToken}
                  onSessionExpired={handleAdminSessionExpired}
                  onNotify={notify}
                  onImageClick={(src, options) =>
                    setLightboxState({ src, alreadyWatermarked: options?.alreadyWatermarked })
                  }
                  onPreviewPdf={setPdfPreview}
                />
              ) : (
                <VisitorChatWidget
                  userSession={supportUserSession}
                  onJoined={handleVisitorJoined}
                  onSwitchUser={() => void handleVisitorLogout()}
                  onNotify={notify}
                  onImageClick={(src, options) =>
                    setLightboxState({ src, alreadyWatermarked: options?.alreadyWatermarked })
                  }
                  onPreviewPdf={setPdfPreview}
                />
              )}
            </div>

            {isAdminMode ? (
              <AdminComposer
                scheduledMessages={scheduledMessages}
                onPublishNow={handlePublishNow}
                onSchedule={handleSchedule}
                onPromoteScheduled={handlePromoteScheduled}
                onDeleteMessage={handleDeleteMessage}
                onOpenThemeModal={() => setThemeModalOpen(true)}
                onOpenInfoModal={() => setAdminInfoModalOpen(true)}
                onSaveAll={() => void handleSaveAllChats()}
                savingAll={backupSaving}
                lastBackup={lastBackup}
                onCloseAdmin={() => void handleExitAdminMode()}
                onNotify={notify}
              />
            ) : (
              <footer className="bg-[#F0F2F5] border-t border-[#E4E7E4] px-4 py-3.5 text-center shrink-0">
                <p className="text-[13px] text-[#54656F] inline-flex items-center justify-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Only admins can send messages in this channel.</span>
                </p>
              </footer>
            )}
          </main>

          <AuthModal
            isOpen={authModalOpen}
            hasPasscode={hasPasscode}
            loading={authActionLoading}
            errorMessage={authError}
            onUnlock={handleUnlockAdmin}
            onSetupPasscode={handleSetupPasscode}
            onClose={() => setAuthModalOpen(false)}
          />

          <ChannelInfoModal
            isOpen={infoModalOpen}
            channelData={channelData}
            publishedCount={publishedMessages.length}
            isFollowing={isFollowing}
            followPending={followPending}
            isAdminMode={isAdminMode}
            onToggleFollow={() => void handleToggleFollow()}
            onEditInfo={() => setAdminInfoModalOpen(true)}
            onClose={() => setInfoModalOpen(false)}
          />

          {isAdminMode && adminToken && (
            <>
              <AdminInfoModal
                isOpen={adminInfoModalOpen}
                channelData={channelData}
                onSave={handleSaveChannelInfo}
                onClose={() => setAdminInfoModalOpen(false)}
                onNotify={notify}
              />

              <ThemeWallpaperModal
                isOpen={themeModalOpen}
                appearance={appearance}
                logoUrl={effectiveLogoUrl}
                onSave={handleSaveAppearance}
                onClose={() => setThemeModalOpen(false)}
                onNotify={notify}
              />

              <AdminBackupModal
                isOpen={backupModalOpen}
                summary={lastBackup}
                saving={backupSaving}
                downloading={backupDownloading}
                onSaveAgain={() => void handleSaveAllChats()}
                onDownloadZip={() => void handleDownloadBackupZip()}
                onClose={() => setBackupModalOpen(false)}
              />
            </>
          )}

          <ImageLightbox
            src={lightboxState?.src ?? null}
            authToken={activeAuthToken}
            onNotify={notify}
            onClose={() => setLightboxState(null)}
          />

          <DocumentPreviewModal
            document={pdfPreview}
            authToken={activeAuthToken}
            onNotify={notify}
            onClose={() => setPdfPreview(null)}
          />

          <WelcomeCelebrationModal
            session={welcomeSession}
            channelName={channelData.name}
            onDismiss={() => setWelcomeSession(null)}
          />
        </div>
      </AppearanceProvider>
    </ChannelLogoProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ChannelApp />
    </ErrorBoundary>
  );
}
