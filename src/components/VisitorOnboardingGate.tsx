import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Mail,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import type { SupportUserSession } from '../types';
import { useAppearance } from '../utils/appearanceContext';
import { compressLogoFile, isValidImageSource } from '../utils/formatters';
import { ChannelAvatar } from './ChannelAvatar';
import { WallpaperVideoLayer } from './WallpaperVideoLayer';

interface VisitorOnboardingGateProps {
  channelName: string;
  channelDescription: string;
  onVerified: (session: SupportUserSession) => void;
  onOpenAdmin: () => void;
}

type OnboardingStep = 'gmail' | 'profile';

export function VisitorOnboardingGate({
  channelName,
  channelDescription,
  onVerified,
  onOpenAdmin,
}: VisitorOnboardingGateProps) {
  const appearance = useAppearance();
  const isVideoWallpaper = appearance.wallpaperId === 'custom-video';

  const [step, setStep] = useState<OnboardingStep>('gmail');
  const [gmail, setGmail] = useState('');
  const [onboardingToken, setOnboardingToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarData, setAvatarData] = useState('');
  const [processingAvatar, setProcessingAvatar] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  const normalizedEmail = gmail.trim().toLowerCase();
  const isGmailFormatValid = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@(?:gmail|googlemail)\.com$/i.test(
    normalizedEmail
  );

  const handleContinueWithGmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isGmailFormatValid) {
      setErrorMsg('Please enter a valid working Gmail address (e.g. yourname@gmail.com).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/visitor/verify-gmail', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        verified?: boolean;
        email?: string;
        onboardingToken?: string;
        error?: string;
      };
      if (!res.ok || !data.verified || !data.onboardingToken) {
        setErrorMsg(data.error || 'Could not validate your Gmail address.');
        return;
      }

      setGmail(data.email || normalizedEmail);
      setOnboardingToken(data.onboardingToken);
      setStep('profile');
      setInfoMsg('Add your profile picture and display name to enter.');
    } catch {
      setErrorMsg('Network error checking your Gmail address. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setProcessingAvatar(true);
    try {
      const compressed = await compressLogoFile(file);
      setAvatarData(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process profile picture.');
    } finally {
      setProcessingAvatar(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isValidImageSource(avatarData)) {
      setErrorMsg('Please upload a profile picture first.');
      return;
    }

    const cleanedName = displayName.replace(/\s+/g, ' ').trim();
    if (cleanedName.length < 2 || cleanedName.length > 32) {
      setErrorMsg('Please enter your name (2 to 32 characters).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/visitor/complete-profile', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Authorization: `Bearer ${onboardingToken}`,
        },
        body: JSON.stringify({
          username: cleanedName,
          avatarData,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SupportUserSession> & {
        error?: string;
      };

      if (!res.ok || !data.token || !data.username || !data.usernameKey || !data.avatarData || !data.email) {
        setErrorMsg(data.error || 'Could not save your profile. Please try again.');
        return;
      }

      onVerified({
        token: data.token,
        email: data.email,
        username: data.username,
        usernameKey: data.usernameKey,
        avatarData: data.avatarData,
      });
    } catch {
      setErrorMsg('Network error saving profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col overflow-hidden bg-[#ECE8E0]">
      <WallpaperVideoLayer overlayClass="bg-black/25" />
      <div
        className={`relative z-10 flex-1 flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto ${
          isVideoWallpaper ? 'bg-transparent' : 'channel-canvas-bg'
        }`}
      >
        <div className="w-full max-w-md bg-white/95 backdrop-blur-sm rounded-3xl border border-black/10 shadow-xl overflow-hidden">
          <div className="bg-[var(--theme-primary)] text-white px-6 py-5 text-center">
            <div className="flex justify-center mb-3">
              <ChannelAvatar size="lg" className="ring-4 ring-white/25" />
            </div>
            <h1 className="text-lg font-bold inline-flex items-center justify-center gap-1.5">
              <span>{channelName}</span>
              <CheckCircle2 className="w-4 h-4 text-white/90 shrink-0" />
            </h1>
            <p className="text-xs text-white/85 mt-1 leading-relaxed line-clamp-2">
              {channelDescription}
            </p>
          </div>

          <div className="px-6 pt-5 pb-2">
            <div className="grid grid-cols-2 gap-2 text-center">
              {[
                { key: 'gmail', label: '1. Gmail' },
                { key: 'profile', label: '2. Profile' },
              ].map((item, idx) => {
                const currentIdx = step === 'gmail' ? 0 : 1;
                const active = idx === currentIdx;
                const done = idx < currentIdx;
                return (
                  <div
                    key={item.key}
                    className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-[var(--theme-bubble-self)] border-[var(--theme-primary)]/40 text-[var(--theme-accent-text)]'
                        : done
                          ? 'bg-[#E8F8F0] border-[#008069]/20 text-[#006B58]'
                          : 'bg-[#F4F5F3] border-transparent text-[#667781]'
                    }`}
                  >
                    {item.label}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-6 pt-3 space-y-4">
            {infoMsg && (
              <div className="rounded-xl bg-[#E8F8F0] border border-[#008069]/20 px-3.5 py-2.5 text-xs text-[#006B58] leading-relaxed">
                {infoMsg}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed"
              >
                {errorMsg}
              </div>
            )}

            {step === 'gmail' && (
              <form onSubmit={(e) => void handleContinueWithGmail(e)} className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#111B21]">
                    Enter Your Gmail to Continue
                  </h2>
                  <p className="text-xs text-[#54656F] mt-1 leading-relaxed">
                    Enter your working Gmail address to set up your profile and join the channel and chats.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="visitor-gmail-input"
                    className="block text-xs font-semibold text-[#3B4A54] mb-1.5"
                  >
                    Working Gmail Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#667781] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="visitor-gmail-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={gmail}
                      onChange={(e) => {
                        setGmail(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="yourname@gmail.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#D1D7DB] bg-white text-sm text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[var(--theme-primary)]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !gmail.trim()}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {loading ? 'Checking Gmail...' : 'Continue'}
                </button>
              </form>
            )}

            {step === 'profile' && (
              <form onSubmit={(e) => void handleCompleteProfile(e)} className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#111B21]">
                      Complete Your Profile
                    </h2>
                    <p className="text-xs text-[#54656F] mt-1">
                      Using <strong className="text-[#111B21]">{normalizedEmail}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('gmail');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-xs font-medium text-[#027EB5] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Change</span>
                  </button>
                </div>

                <div className="flex flex-col items-center gap-2.5">
                  <input
                    ref={avatarInputRef}
                    id="visitor-avatar-upload"
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarUpload(e)}
                    className="hidden"
                  />
                  <label
                    htmlFor="visitor-avatar-upload"
                    className="relative w-24 h-24 rounded-full border-2 border-dashed border-[var(--theme-primary)]/50 bg-[#F4F5F3] hover:bg-[#ECEFED] flex items-center justify-center overflow-hidden cursor-pointer transition-colors group"
                    title="Upload profile picture"
                  >
                    {isValidImageSource(avatarData) ? (
                      <img
                        src={avatarData}
                        alt="Your profile preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserCircle2 className="w-12 h-12 text-[#8696A0]" />
                    )}
                    <span className="absolute inset-x-0 bottom-0 py-1 bg-black/55 text-white text-[10px] font-semibold flex items-center justify-center gap-1">
                      <Camera className="w-3 h-3" />
                      <span>{processingAvatar ? '...' : avatarData ? 'Change' : 'Upload'}</span>
                    </span>
                  </label>
                  <span className="text-[11px] text-[#667781]">
                    Profile picture is required
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="visitor-display-name"
                    className="block text-xs font-semibold text-[#3B4A54] mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="visitor-display-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g. Kasun Perera"
                    className="w-full min-h-[44px] rounded-xl border border-[#D1D7DB] bg-white px-3.5 py-2 text-sm text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[var(--theme-primary)]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || processingAvatar || !avatarData || displayName.trim().length < 2}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {loading ? 'Saving Profile...' : 'Enter Channel & Chat'}
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-[#E9EDEF] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#667781]">
                Protected channel access
              </span>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-xs font-semibold text-[var(--theme-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Login</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
