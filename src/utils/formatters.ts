import {
  CHANNEL_AVATAR_URL,
  MAX_IMAGE_DATA_LENGTH,
  MAX_LOGO_DATA_LENGTH,
} from '../types';

export function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  return `${time} · ${day}`;
}

export function formatDateDivider(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86400000);

  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff < 0) return `Scheduled · ${date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`;
  return date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidImageSource(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('https://')) return isSafeHttpUrl(src);
  if (src.startsWith('data:image/')) {
    return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
  }
  return false;
}

export function isValidLogoSource(src: string): boolean {
  if (!src) return false;
  if (src === CHANNEL_AVATAR_URL) return true;
  return isValidImageSource(src);
}

export const VIDEO_FILE_INPUT_ACCEPT =
  'video/*,.mp4,.webm,.mov,.m4v,.mkv,.ogv,.ogg,.3gp,.3g2,.avi';

export function isAllowedVideoFile(file: File): boolean {
  if (!file) return false;
  if (file.type && file.type.toLowerCase().startsWith('video/')) return true;
  return /\.(mp4|webm|ogv|ogg|mov|m4v|mkv|3gp|3g2|avi)$/i.test(file.name);
}

export function isValidBroadcastVideoUrl(url?: string): boolean {
  if (!url) return false;
  return /^\/api\/media\/video\/video-[a-zA-Z0-9-]{8,64}\.(mp4|webm|ogv|mkv|mov|avi)$/.test(url);
}

export function isValidBroadcastAudioUrl(url?: string): boolean {
  if (!url) return false;
  if (/^\/api\/media\/audio\/audio-[a-zA-Z0-9-]{8,64}\.(webm|ogg|mp3|m4a|wav|aac|flac)$/.test(url)) {
    return true;
  }
  return (
    url.length <= 700000 &&
    /^data:audio\/(?:webm|ogg|mpeg|mp3|mp4|wav|aac|flac|x-m4a);base64,[A-Za-z0-9+/=]+$/i.test(url)
  );
}

export function formatAudioClock(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const clamped = Math.floor(totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface TextSegment {
  type: 'text' | 'link';
  value: string;
}

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/g;

export function parseTextSegments(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(URL_REGEX)) {
    const index = match.index ?? 0;
    const rawUrl = match[0];

    // Strip trailing punctuation like .,!?) if not balanced
    let cleanUrl = rawUrl;
    while (/[.,!?;:]$/.test(cleanUrl)) {
      cleanUrl = cleanUrl.slice(0, -1);
    }

    if (index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, index) });
    }

    if (isSafeHttpUrl(cleanUrl)) {
      segments.push({ type: 'link', value: cleanUrl });
    } else {
      segments.push({ type: 'text', value: cleanUrl });
    }

    lastIndex = index + cleanUrl.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

export function containsLink(text: string): boolean {
  return parseTextSegments(text).some((seg) => seg.type === 'link');
}

export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode the selected image.'));
    image.src = dataUrl;
  });

  const maxDimension = 720;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length > MAX_IMAGE_DATA_LENGTH - 50000 && quality > 0.35) {
    quality -= 0.1;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }

  if (compressed.length > MAX_IMAGE_DATA_LENGTH) {
    throw new Error('Image is still too large after compression. Please pick a smaller image.');
  }

  return compressed;
}

export async function compressWallpaperFile(file: File, maxBytes = 900000): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read the selected wallpaper image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode the selected wallpaper image.'));
    image.src = dataUrl;
  });

  const maxDimension = 1440;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.82;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length > maxBytes && quality > 0.35) {
    quality -= 0.08;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }

  if (compressed.length > maxBytes) {
    throw new Error('Wallpaper image is too large. Please pick a smaller image.');
  }

  return compressed;
}

export async function compressLogoFile(
  file: File,
  maxBytes = MAX_LOGO_DATA_LENGTH - 20000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid logo image file (JPEG, PNG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read the selected logo file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode the selected logo image.'));
    image.src = dataUrl;
  });

  const maxDimension = 512;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  if (file.type === 'image/png' || file.type === 'image/webp') {
    const pngOrWebp = canvas.toDataURL('image/png');
    if (pngOrWebp.length <= maxBytes) {
      return pngOrWebp;
    }
  }

  let quality = 0.88;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length > maxBytes && quality > 0.4) {
    quality -= 0.08;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }

  if (compressed.length > MAX_LOGO_DATA_LENGTH) {
    throw new Error('Logo image is too large. Please pick a smaller image.');
  }

  return compressed;
}
