import { useAppearance } from '../utils/appearanceContext';
import { isSafeVideoWallpaperUrl } from '../utils/theme';

interface WallpaperVideoLayerProps {
  overlayClass?: string;
}

export function WallpaperVideoLayer({ overlayClass = 'bg-black/15' }: WallpaperVideoLayerProps) {
  const appearance = useAppearance();

  if (
    appearance.wallpaperId !== 'custom-video' ||
    !isSafeVideoWallpaperUrl(appearance.customVideoUrl)
  ) {
    return null;
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0" aria-hidden="true">
      <video
        key={appearance.customVideoUrl}
        src={appearance.customVideoUrl}
        autoPlay
        loop
        muted
        playsInline
        className="w-full h-full object-cover"
      />
      <div className={`absolute inset-0 ${overlayClass}`} />
    </div>
  );
}
