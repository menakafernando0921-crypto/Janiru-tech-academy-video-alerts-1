export const CHANNEL_AVATAR_URL = '/assets/aistudio/chanel_profile_picture_a34f46ad.jpeg';
export const DEFAULT_CHANNEL_NAME = 'Janiru Tech Academy';
export const DEFAULT_CHANNEL_DESCRIPTION =
  'Official broadcast channel for new tech tutorials, coding walkthroughs, and live video premiere alerts.';
export const DEFAULT_BASE_FOLLOWERS = 1240;

export const MAX_TEXT_LENGTH = 4000;
export const MAX_IMAGE_DATA_LENGTH = 700000;
export const MAX_WALLPAPER_DATA_LENGTH = 950000;
export const MAX_LOGO_DATA_LENGTH = 500000;
export const VIDEO_UPLOAD_CHUNK_BYTES = 512 * 1024;
export const MAX_AUDIO_DURATION_SEC = 120;
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

export type ThemePresetId = 'emerald' | 'ocean' | 'royal' | 'midnight' | 'rose';
export type WallpaperPresetId =
  | 'classic'
  | 'mint'
  | 'sky'
  | 'warm'
  | 'dark'
  | 'custom'
  | 'custom-video';

export interface ChannelAppearance {
  themeId: ThemePresetId;
  wallpaperId: WallpaperPresetId;
  customWallpaperData: string;
  customVideoUrl: string;
}

export interface CustomInfoItem {
  id: string;
  title: string;
  content: string;
  hidden?: boolean;
}

export interface ChannelInfoDetails {
  visible?: boolean;
  about: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  scheduleNote: string;
  customNotes: string;
  customItems?: CustomInfoItem[];
}

export interface ChannelData {
  name: string;
  description: string;
  baseFollowers: number;
  followerCount: number;
  logoUrl: string;
  info: ChannelInfoDetails;
}

export interface PollOption {
  id: string;
  text: string;
  votesCount: number;
}

export interface ChannelPoll {
  question: string;
  allowMultiple: boolean;
  options: PollOption[];
}

export interface DocumentAttachmentFields {
  documentUrl?: string;
  documentName?: string;
  documentSize?: number;
  documentMime?: string;
}

export interface ChannelMessage extends DocumentAttachmentFields {
  id: string;
  text: string;
  imageData: string;
  videoUrl?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  poll?: ChannelPoll | null;
  published: boolean;
  publishAt: number;
  likesCount: number;
  heartsCount: number;
  emojiReactions?: Record<string, number>;
  pinned?: boolean;
  pinnedAt?: number;
}

export type ReactionType = 'likes' | 'hearts';

export const WHATSAPP_REACTION_EMOJIS = ['😂', '😮', '😢', '🙏', '🔥', '🎉', '👏'] as const;

export interface UserReactionState {
  likes: boolean;
  hearts: boolean;
  emojis?: string[];
  pollVotes?: string[];
}

export type MessageFilter = 'all' | 'media' | 'links';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export interface AdminChatMessage extends DocumentAttachmentFields {
  id: string;
  senderName: string;
  text: string;
  imageData: string;
  videoUrl?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  published: boolean;
  publishAt: number;
  createdAt: number;
  pinned?: boolean;
  pinnedAt?: number;
}

export interface SupportChatMessage extends DocumentAttachmentFields {
  id: string;
  threadUsernameKey: string;
  threadUsername: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  senderAvatar?: string;
  text: string;
  imageData: string;
  videoUrl?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  replyToId: string | null;
  replyToSender: string | null;
  replyToText: string | null;
  createdAt: number;
  pinned?: boolean;
  pinnedAt?: number;
}

export interface SupportUserSession {
  token: string;
  email: string;
  username: string;
  usernameKey: string;
  avatarData: string;
}

export interface AiChatMessage extends DocumentAttachmentFields {
  id: string;
  role: 'user' | 'model';
  text: string;
  imageData?: string;
  attachedImage?: string;
  imageSourceLabel?: string;
  createdAt: number;
  pinned?: boolean;
  pinnedAt?: number;
}

export interface SupportThreadSummary {
  usernameKey: string;
  displayName: string;
  email?: string;
  avatarData?: string;
  messageCount: number;
  lastAt: number;
}

export interface BackupCounts {
  messages: number;
  channelMessages: number;
  adminChatMessages: number;
  privateChatMessages: number;
  aiChatMessages: number;
  photos: number;
  videos: number;
  audio: number;
  documents: number;
  missingMedia: number;
}

export interface BackupSummary {
  savedAt: number;
  counts: BackupCounts;
}

