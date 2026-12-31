import type { ChannelAppearance, ThemePresetId, WallpaperPresetId } from '../types';
import { isValidImageSource } from './formatters';

export interface ThemePresetMeta {
  id: ThemePresetId;
  label: string;
  primary: string;
  primaryHover: string;
  bubbleSelf: string;
  accentText: string;
}

export interface WallpaperPresetMeta {
  id: Exclude<WallpaperPresetId, 'custom'>;
  label: string;
  bgColor: string;
  bgImage: string;
  bgSize: string;
  bgRepeat: string;
  previewClass: string;
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'emerald',
    label: 'WhatsApp Emerald',
    primary: '#008069',
    primaryHover: '#006B58',
    bubbleSelf: '#D9FDD3',
    accentText: '#006B58',
  },
  {
    id: 'ocean',
    label: 'Ocean Blue',
    primary: '#027EB5',
    primaryHover: '#01608A',
    bubbleSelf: '#E0F2FE',
    accentText: '#01608A',
  },
  {
    id: 'royal',
    label: 'Royal Violet',
    primary: '#6D28D9',
    primaryHover: '#5B21B6',
    bubbleSelf: '#EDE9FE',
    accentText: '#5B21B6',
  },
  {
    id: 'midnight',
    label: 'Midnight Slate',
    primary: '#1E293B',
    primaryHover: '#0F172A',
    bubbleSelf: '#E2E8F0',
    accentText: '#1E293B',
  },
  {
    id: 'rose',
    label: 'Crimson Rose',
    primary: '#BE123C',
    primaryHover: '#9F1239',
    bubbleSelf: '#FFE4E6',
    accentText: '#9F1239',
  },
];

export const WALLPAPER_PRESETS: WallpaperPresetMeta[] = [
  {
    id: 'classic',
    label: 'Classic Pattern',
    bgColor: '#EFEAE2',
    bgImage: 'radial-gradient(rgba(17, 27, 33, 0.055) 1px, transparent 1px)',
    bgSize: '20px 20px',
    bgRepeat: 'repeat',
    previewClass: 'bg-[#EFEAE2]',
  },
  {
    id: 'mint',
    label: 'Soft Mint',
    bgColor: '#E7F5EE',
    bgImage: 'linear-gradient(135deg, rgba(0, 128, 105, 0.08) 0%, rgba(217, 253, 211, 0.55) 100%)',
    bgSize: 'cover',
    bgRepeat: 'no-repeat',
    previewClass: 'bg-gradient-to-br from-[#E7F5EE] to-[#D9FDD3]',
  },
  {
    id: 'sky',
    label: 'Calm Sky',
    bgColor: '#E8F2F9',
    bgImage: 'linear-gradient(160deg, #EAF4FC 0%, #D3E7F7 100%)',
    bgSize: 'cover',
    bgRepeat: 'no-repeat',
    previewClass: 'bg-gradient-to-br from-[#EAF4FC] to-[#D3E7F7]',
  },
  {
    id: 'warm',
    label: 'Warm Sand',
    bgColor: '#F6ECE1',
    bgImage: 'linear-gradient(135deg, #FAF1E6 0%, #EED8C2 100%)',
    bgSize: 'cover',
    bgRepeat: 'no-repeat',
    previewClass: 'bg-gradient-to-br from-[#FAF1E6] to-[#EED8C2]',
  },
  {
    id: 'dark',
    label: 'Night Dots',
    bgColor: '#0F172A',
    bgImage: 'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)',
    bgSize: '22px 22px',
    bgRepeat: 'repeat',
    previewClass: 'bg-[#0F172A]',
  },
];

export const DEFAULT_APPEARANCE: ChannelAppearance = {
  themeId: 'emerald',
  wallpaperId: 'classic',
  customWallpaperData: '',
  customVideoUrl: '',
};

export function isSafeVideoWallpaperUrl(url: string): boolean {
  if (!url) return false;
  if (/^\/api\/wallpaper\/video(\?v=\d+)?$/.test(url)) return true;
  if (url.startsWith('blob:')) return true;
  return false;
}

export function applyAppearanceToDocument(appearance: ChannelAppearance): void {
  const root = document.documentElement;
  const theme = THEME_PRESETS.find((t) => t.id === appearance.themeId) ?? THEME_PRESETS[0];

  root.style.setProperty('--theme-primary', theme.primary);
  root.style.setProperty('--theme-primary-hover', theme.primaryHover);
  root.style.setProperty('--theme-bubble-self', theme.bubbleSelf);
  root.style.setProperty('--theme-accent-text', theme.accentText);

  if (
    appearance.wallpaperId === 'custom-video' &&
    isSafeVideoWallpaperUrl(appearance.customVideoUrl)
  ) {
    root.style.setProperty('--wallpaper-bg-color', '#0F172A');
    root.style.setProperty('--wallpaper-bg-image', 'none');
    root.style.setProperty('--wallpaper-bg-size', 'cover');
    root.style.setProperty('--wallpaper-bg-repeat', 'no-repeat');
    return;
  }

  if (
    appearance.wallpaperId === 'custom' &&
    appearance.customWallpaperData &&
    !/[\s"'()\\]/.test(appearance.customWallpaperData) &&
    isValidImageSource(appearance.customWallpaperData)
  ) {
    root.style.setProperty('--wallpaper-bg-color', '#1A2226');
    root.style.setProperty(
      '--wallpaper-bg-image',
      `linear-gradient(rgba(0, 0, 0, 0.14), rgba(0, 0, 0, 0.14)), url("${appearance.customWallpaperData}")`
    );
    root.style.setProperty('--wallpaper-bg-size', 'cover');
    root.style.setProperty('--wallpaper-bg-repeat', 'no-repeat');
    return;
  }

  const wallpaper =
    WALLPAPER_PRESETS.find((w) => w.id === appearance.wallpaperId) ?? WALLPAPER_PRESETS[0];
  root.style.setProperty('--wallpaper-bg-color', wallpaper.bgColor);
  root.style.setProperty('--wallpaper-bg-image', wallpaper.bgImage);
  root.style.setProperty('--wallpaper-bg-size', wallpaper.bgSize);
  root.style.setProperty('--wallpaper-bg-repeat', wallpaper.bgRepeat);
}
