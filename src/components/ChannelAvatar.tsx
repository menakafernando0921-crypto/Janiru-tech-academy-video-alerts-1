import { useEffect, useState } from 'react';
import { CHANNEL_AVATAR_URL, DEFAULT_CHANNEL_NAME } from '../types';
import { useChannelLogo } from '../utils/appearanceContext';

interface ChannelAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  srcOverride?: string;
}

export function ChannelAvatar({ size = 'md', className = '', srcOverride }: ChannelAvatarProps) {
  const contextLogoUrl = useChannelLogo();
  const effectiveSrc = srcOverride || contextLogoUrl || CHANNEL_AVATAR_URL;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [effectiveSrc]);

  const sizeClasses =
    size === 'sm'
      ? 'w-10 h-10 text-sm'
      : size === 'lg'
        ? 'w-20 h-20 text-2xl'
        : 'w-11 h-11 text-base';

  if (imgError) {
    return (
      <div
        aria-label={DEFAULT_CHANNEL_NAME}
        className={`${sizeClasses} rounded-full bg-[var(--theme-primary)] text-white font-display font-bold flex items-center justify-center shrink-0 select-none ${className}`}
      >
        JT
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={DEFAULT_CHANNEL_NAME}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${sizeClasses} rounded-full object-cover shrink-0 bg-white ${className}`}
    />
  );
}
