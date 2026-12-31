import { createContext, useContext } from 'react';
import { CHANNEL_AVATAR_URL, type ChannelAppearance } from '../types';
import { DEFAULT_APPEARANCE } from './theme';

const AppearanceContext = createContext<ChannelAppearance>(DEFAULT_APPEARANCE);

export const AppearanceProvider = AppearanceContext.Provider;

export function useAppearance(): ChannelAppearance {
  return useContext(AppearanceContext);
}

const ChannelLogoContext = createContext<string>(CHANNEL_AVATAR_URL);

export const ChannelLogoProvider = ChannelLogoContext.Provider;

export function useChannelLogo(): string {
  return useContext(ChannelLogoContext);
}
