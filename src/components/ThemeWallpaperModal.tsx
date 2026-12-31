import { useEffect, useRef, useState } from 'react';
import { Check, Film, ImagePlus, Palette, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import {
  CHANNEL_AVATAR_URL,
  type ChannelAppearance,
  type ThemePresetId,
  type WallpaperPresetId,
} from '../types';
import {
  compressLogoFile,
  compressWallpaperFile,
  isAllowedVideoFile,
  isValidImageSource,
  isValidLogoSource,
  VIDEO_FILE_INPUT_ACCEPT,
} from '../utils/formatters';
import {
  DEFAULT_APPEARANCE,
  isSafeVideoWallpaperUrl,
  THEME_PRESETS,
  WALLPAPER_PRESETS,
} from '../utils/theme';
import { ChannelAvatar } from './ChannelAvatar';

interface ThemeWallpaperModalProps {
  isOpen: boolean;
  appearance: ChannelAppearance;
  logoUrl: string;
  onSave: (
    next: ChannelAppearance,
    videoFile?: File | null,
    nextLogoUrl?: string
  ) => Promise<void>;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ThemeWallpaperModal({
  isOpen,
  appearance,
  logoUrl,
  onSave,
  onClose,
  onNotify,
}: ThemeWallpaperModalProps) {
  const [draftLogoUrl, setDraftLogoUrl] = useState<string>(logoUrl || CHANNEL_AVATAR_URL);
  const [themeId, setThemeId] = useState<ThemePresetId>(appearance.themeId);
  const [wallpaperId, setWallpaperId] = useState<WallpaperPresetId>(appearance.wallpaperId);
  const [customWallpaperData, setCustomWallpaperData] = useState<string>(
    appearance.customWallpaperData
  );
  const [customVideoUrl, setCustomVideoUrl] = useState<string>(appearance.customVideoUrl);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const revokePreviewUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      setDraftLogoUrl(logoUrl || CHANNEL_AVATAR_URL);
      setThemeId(appearance.themeId);
      setWallpaperId(appearance.wallpaperId);
      setCustomWallpaperData(appearance.customWallpaperData);
      setCustomVideoUrl(appearance.customVideoUrl);
      setPendingVideoFile(null);
    } else {
      revokePreviewUrl();
    }
  }, [isOpen, appearance, logoUrl]);

  useEffect(() => {
    return () => {
      revokePreviewUrl();
    };
  }, []);

  if (!isOpen) return null;

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    try {
      const compressed = await compressLogoFile(file);
      setDraftLogoUrl(compressed);
      onNotify('New organization logo ready. Click Save & Apply to publish to all users.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to process logo image.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleUploadWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    try {
      const compressed = await compressWallpaperFile(file);
      setCustomWallpaperData(compressed);
      setWallpaperId('custom');
      onNotify('Custom image wallpaper ready. Click Save & Apply to publish.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to process image wallpaper.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleSelectVideoWallpaper = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size <= 0) {
      onNotify('Selected video file is empty.', 'error');
      return;
    }
    if (!isAllowedVideoFile(file)) {
      onNotify('Please select an MP4, WebM, MOV, MKV, AVI, or Ogg video file.', 'error');
      return;
    }

    revokePreviewUrl();
    const previewUrl = URL.createObjectURL(file);
    objectUrlRef.current = previewUrl;
    setPendingVideoFile(file);
    setCustomVideoUrl(previewUrl);
    setWallpaperId('custom-video');
    onNotify('Video wallpaper ready. Click Save & Apply to publish.', 'info');
  };

  const handleSave = async () => {
    if (!isValidLogoSource(draftLogoUrl)) {
      onNotify('Please choose a valid organization logo image.', 'error');
      return;
    }
    if (wallpaperId === 'custom' && !isValidImageSource(customWallpaperData)) {
      onNotify('Please upload a valid image wallpaper from your device first.', 'error');
      return;
    }
    if (
      wallpaperId === 'custom-video' &&
      !pendingVideoFile &&
      !isSafeVideoWallpaperUrl(customVideoUrl)
    ) {
      onNotify('Please upload a video file from your device first.', 'error');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          themeId,
          wallpaperId,
          customWallpaperData,
          customVideoUrl: pendingVideoFile ? '' : customVideoUrl,
        },
        wallpaperId === 'custom-video' ? pendingVideoFile : null,
        draftLogoUrl
      );
      revokePreviewUrl();
      setPendingVideoFile(null);
      onNotify('Logo, theme & wallpaper updated for all users!', 'success');
      onClose();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to update branding, theme & wallpaper.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    revokePreviewUrl();
    setDraftLogoUrl(CHANNEL_AVATAR_URL);
    setThemeId(DEFAULT_APPEARANCE.themeId);
    setWallpaperId(DEFAULT_APPEARANCE.wallpaperId);
    setCustomWallpaperData('');
    setCustomVideoUrl('');
    setPendingVideoFile(null);
    if (logoInputRef.current) logoInputRef.current.value = '';
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-wallpaper-title"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl border border-black/10 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <header className="bg-[var(--theme-primary)] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 shrink-0" />
            <div>
              <h2 id="theme-wallpaper-title" className="text-sm font-semibold">
                Branding, Theme & Wallpapers
              </h2>
              <p className="text-[11px] text-white/85">
                Update organization logo, colors, images, or video wallpapers instantly for all users
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close branding settings"
            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-white/90 hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-5 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-[#111B21] uppercase tracking-wider">
                Organization Logo
              </h3>
              {draftLogoUrl !== CHANNEL_AVATAR_URL && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftLogoUrl(CHANNEL_AVATAR_URL);
                    if (logoInputRef.current) logoInputRef.current.value = '';
                  }}
                  className="text-[11px] font-medium text-[#54656F] hover:text-[#111B21] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Logo</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E4E7E4] bg-[#F8F9F8]">
              <div className="flex items-center gap-3 min-w-0">
                <ChannelAvatar
                  size="md"
                  srcOverride={draftLogoUrl}
                  className="ring-2 ring-[var(--theme-primary)]/20"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111B21] truncate">
                    Channel & Brand Logo
                  </p>
                  <p className="text-[11px] text-[#667781] truncate">
                    Updates immediately across all connected users
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                <input
                  ref={logoInputRef}
                  id="custom-logo-upload"
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadLogo(e)}
                  className="hidden"
                />
                <label
                  htmlFor="custom-logo-upload"
                  className="min-h-[38px] px-3 py-2 rounded-xl border border-[#D1D7DB] bg-white hover:bg-[#F0F2F5] text-xs font-medium text-[#111B21] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
                  <span>{processing ? 'Processing...' : 'Change Logo'}</span>
                </label>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#111B21] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
              <span>Color Theme</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {THEME_PRESETS.map((preset) => {
                const active = themeId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setThemeId(preset.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? 'border-[#111B21] bg-[#F4F5F3] shadow-xs'
                        : 'border-[#E4E7E4] bg-white hover:border-[#C5CBC8]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-white ${
                        preset.id === 'emerald'
                          ? 'bg-[#008069]'
                          : preset.id === 'ocean'
                            ? 'bg-[#027EB5]'
                            : preset.id === 'royal'
                              ? 'bg-[#6D28D9]'
                              : preset.id === 'midnight'
                                ? 'bg-[#1E293B]'
                                : 'bg-[#BE123C]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span className="text-xs font-medium text-[#111B21] truncate">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-[#111B21] uppercase tracking-wider">
                Channel & Chat Wallpaper
              </h3>
              <button
                type="button"
                onClick={handleReset}
                className="text-[11px] font-medium text-[#54656F] hover:text-[#111B21] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {WALLPAPER_PRESETS.map((wp) => {
                const active = wallpaperId === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => setWallpaperId(wp.id)}
                    className={`rounded-xl border p-1.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[var(--theme-primary)] ring-2 ring-[var(--theme-primary)]/20 bg-white'
                        : 'border-[#E4E7E4] bg-white hover:border-[#C5CBC8]'
                    }`}
                  >
                    <div
                      className={`h-14 rounded-lg mb-1.5 border border-black/10 relative flex items-center justify-center ${wp.previewClass}`}
                    >
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[var(--theme-primary)] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <span className="block text-[11px] font-medium text-[#111B21] truncate px-0.5">
                      {wp.label}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  if (customWallpaperData) {
                    setWallpaperId('custom');
                  } else {
                    imageInputRef.current?.click();
                  }
                }}
                className={`rounded-xl border p-1.5 text-left transition-all cursor-pointer ${
                  wallpaperId === 'custom'
                    ? 'border-[var(--theme-primary)] ring-2 ring-[var(--theme-primary)]/20 bg-white'
                    : 'border-[#E4E7E4] bg-white hover:border-[#C5CBC8]'
                }`}
              >
                <div className="h-14 rounded-lg mb-1.5 border border-dashed border-[#B6C0C6] bg-[#F8F9F8] relative flex items-center justify-center overflow-hidden">
                  {customWallpaperData && isValidImageSource(customWallpaperData) ? (
                    <>
                      <img
                        src={customWallpaperData}
                        alt="Custom wallpaper preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {wallpaperId === 'custom' && (
                        <span className="absolute w-5 h-5 rounded-full bg-[var(--theme-primary)] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </>
                  ) : (
                    <ImagePlus className="w-5 h-5 text-[#54656F]" />
                  )}
                </div>
                <span className="block text-[11px] font-medium text-[#111B21] truncate px-0.5">
                  Photo
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isSafeVideoWallpaperUrl(customVideoUrl)) {
                    setWallpaperId('custom-video');
                  } else {
                    videoInputRef.current?.click();
                  }
                }}
                className={`rounded-xl border p-1.5 text-left transition-all cursor-pointer ${
                  wallpaperId === 'custom-video'
                    ? 'border-[var(--theme-primary)] ring-2 ring-[var(--theme-primary)]/20 bg-white'
                    : 'border-[#E4E7E4] bg-white hover:border-[#C5CBC8]'
                }`}
              >
                <div className="h-14 rounded-lg mb-1.5 border border-dashed border-[#B6C0C6] bg-[#F8F9F8] relative flex items-center justify-center overflow-hidden">
                  {isSafeVideoWallpaperUrl(customVideoUrl) ? (
                    <>
                      <video
                        key={customVideoUrl}
                        src={customVideoUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      {wallpaperId === 'custom-video' && (
                        <span className="absolute w-5 h-5 rounded-full bg-[var(--theme-primary)] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </>
                  ) : (
                    <Film className="w-5 h-5 text-[#54656F]" />
                  )}
                </div>
                <span className="block text-[11px] font-medium text-[#111B21] truncate px-0.5">
                  Live Video
                </span>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                ref={imageInputRef}
                id="custom-wallpaper-upload"
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadWallpaper(e)}
                className="hidden"
              />
              <label
                htmlFor="custom-wallpaper-upload"
                className="min-h-[38px] px-3 py-2 rounded-xl border border-[#D1D7DB] bg-[#F8F9F8] hover:bg-[#F0F2F5] text-xs font-medium text-[#111B21] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[var(--theme-primary)]" />
                <span>
                  {processing
                    ? 'Optimizing...'
                    : customWallpaperData
                      ? 'Change Photo (PC / Phone)'
                      : 'Upload Photo (PC / Phone)'}
                </span>
              </label>

              <input
                ref={videoInputRef}
                id="custom-video-wallpaper-upload"
                type="file"
                accept={VIDEO_FILE_INPUT_ACCEPT}
                onChange={handleSelectVideoWallpaper}
                className="hidden"
              />
              <label
                htmlFor="custom-video-wallpaper-upload"
                className="min-h-[38px] px-3 py-2 rounded-xl border border-[#D1D7DB] bg-[#F8F9F8] hover:bg-[#F0F2F5] text-xs font-medium text-[#111B21] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Film className="w-4 h-4 text-[var(--theme-primary)]" />
                <span>
                  {customVideoUrl ? 'Change Video (PC / Phone)' : 'Upload Video (PC / Phone)'}
                </span>
              </label>
            </div>
            <p className="text-[11px] text-[#667781] mt-1.5">
              Upload photos or live looping videos (MP4, WebM, MOV, MKV, Ogg — any length/size) from your computer or phone.
            </p>
          </div>
        </div>

        <footer className="px-5 py-3.5 bg-[#F6F7F6] border-t border-[#E4E7E4] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium text-[#54656F] hover:bg-black/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || processing}
            onClick={() => void handleSave()}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {saving ? 'Uploading & Saving...' : 'Save & Apply'}
          </button>
        </footer>
      </div>
    </div>
  );
}
