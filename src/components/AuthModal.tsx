import { useEffect, useRef, useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  hasPasscode: boolean;
  loading: boolean;
  errorMessage: string | null;
  onUnlock: (passcode: string) => Promise<void>;
  onSetupPasscode: (passcode: string) => Promise<void>;
  onClose: () => void;
}

export function AuthModal({
  isOpen,
  hasPasscode,
  loading,
  errorMessage,
  onUnlock,
  onSetupPasscode,
  onClose,
}: AuthModalProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPasscode('');
      setConfirmPasscode('');
      setLocalError(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen, hasPasscode]);

  if (!isOpen) return null;

  const displayError = localError || errorMessage;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmed = passcode.trim();
    if (!trimmed) {
      setLocalError('Please enter the passcode.');
      return;
    }

    if (!hasPasscode) {
      if (trimmed.length < 4) {
        setLocalError('Passcode must be at least 4 characters.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setLocalError('Passcodes do not match.');
        return;
      }
      await onSetupPasscode(trimmed);
      return;
    }

    await onUnlock(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl border border-black/10 p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#008069]/10 text-[#008069] flex items-center justify-center shrink-0">
              {hasPasscode ? (
                <KeyRound className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 id="auth-modal-title" className="text-base font-semibold text-[#111B21]">
                {hasPasscode ? 'Admin Verification' : 'Set Admin Passcode'}
              </h2>
              <p className="text-xs text-[#667781]">Janiru Tech Academy</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#667781] hover:bg-[#F0F2F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {!hasPasscode && (
            <p className="text-xs text-[#54656F] leading-relaxed">
              Create your admin passcode for first-time setup. Once saved, only this passcode is
              needed to unlock the Admin Control Panel.
            </p>
          )}

          <div>
            <label htmlFor="admin-passcode-input" className="sr-only">
              Admin Passcode
            </label>
            <input
              ref={inputRef}
              id="admin-passcode-input"
              type="password"
              autoComplete="current-password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={hasPasscode ? 'Enter Passcode' : 'New Admin Passcode'}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D1D7DB] bg-white text-center text-base tracking-widest text-[#111B21] placeholder:tracking-normal placeholder:text-sm placeholder:text-[#667781] focus:outline-none focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15"
            />
          </div>

          {!hasPasscode && (
            <div>
              <label htmlFor="admin-passcode-confirm" className="sr-only">
                Confirm Admin Passcode
              </label>
              <input
                id="admin-passcode-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="Confirm Passcode"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D1D7DB] bg-white text-center text-base tracking-widest text-[#111B21] placeholder:tracking-normal placeholder:text-sm placeholder:text-[#667781] focus:outline-none focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15"
              />
            </div>
          )}

          {displayError && (
            <p role="alert" className="text-xs text-red-600 text-center font-medium">
              {displayError}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#F0F2F5] text-[#3B4A54] text-sm font-medium hover:bg-[#E4E7EB] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#008069] text-white text-sm font-semibold hover:bg-[#006B58] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Checking...' : hasPasscode ? 'Unlock' : 'Save & Unlock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
