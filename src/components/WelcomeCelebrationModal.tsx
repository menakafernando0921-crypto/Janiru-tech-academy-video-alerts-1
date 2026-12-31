import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';
import type { SupportUserSession } from '../types';
import { isValidImageSource } from '../utils/formatters';
import { ChannelAvatar } from './ChannelAvatar';

interface WelcomeCelebrationModalProps {
  session: SupportUserSession | null;
  channelName: string;
  onDismiss: () => void;
}

const CONFETTI_PARTICLES = [
  { id: 'c1', x: -125, y: -95, rotate: -38, color: '#10B981', size: 10, shape: 'pill' },
  { id: 'c2', x: 118, y: -98, rotate: 42, color: '#F59E0B', size: 9, shape: 'dot' },
  { id: 'c3', x: -145, y: -22, rotate: 24, color: '#3B82F6', size: 9, shape: 'pill' },
  { id: 'c4', x: 142, y: -18, rotate: -30, color: '#EC4899', size: 10, shape: 'dot' },
  { id: 'c5', x: -102, y: 78, rotate: 55, color: '#8B5CF6', size: 9, shape: 'pill' },
  { id: 'c6', x: 108, y: 74, rotate: -48, color: '#14B8A6', size: 9, shape: 'dot' },
  { id: 'c7', x: -48, y: -122, rotate: 16, color: '#FBBF24', size: 8, shape: 'pill' },
  { id: 'c8', x: 54, y: -126, rotate: -22, color: '#34D399', size: 8, shape: 'dot' },
  { id: 'c9', x: -75, y: 105, rotate: -34, color: '#60A5FA', size: 8, shape: 'dot' },
  { id: 'c10', x: 76, y: 102, rotate: 38, color: '#F472B6', size: 8, shape: 'pill' },
] as const;

export function WelcomeCelebrationModal({
  session,
  channelName,
  onDismiss,
}: WelcomeCelebrationModalProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!session) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [session, onDismiss]);

  return (
    <AnimatePresence>
      {session && (
        <motion.div
          key="welcome-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.05 : 0.25 }}
          onClick={onDismiss}
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-celebration-heading"
          className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 overflow-hidden"
        >
          <motion.div
            key="welcome-card"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-white border border-black/10 shadow-2xl overflow-visible p-6 sm:p-8 text-center"
          >
            {!prefersReducedMotion &&
              CONFETTI_PARTICLES.map((p, idx) => (
                <motion.span
                  key={p.id}
                  aria-hidden="true"
                  initial={{ opacity: 0, x: 0, y: -24, scale: 0.2, rotate: 0 }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    x: [0, p.x * 0.72, p.x],
                    y: [-24, p.y - 12, p.y + 18],
                    scale: [0.3, 1.15, 0.9],
                    rotate: [0, p.rotate, p.rotate * 1.5],
                  }}
                  transition={{
                    duration: 1.75,
                    delay: 0.1 + idx * 0.035,
                    ease: 'easeOut',
                  }}
                  style={{
                    backgroundColor: p.color,
                    width: p.shape === 'pill' ? `${p.size * 1.5}px` : `${p.size}px`,
                    height: `${p.size}px`,
                  }}
                  className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 rounded-full z-20 shadow-xs"
                />
              ))}

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close welcome message"
              className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full text-[#667781] hover:text-[#111B21] hover:bg-[#F0F2F5] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] text-xs font-semibold mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Welcome to {channelName}</span>
            </div>

            <div className="relative mx-auto w-28 h-28 flex items-center justify-center mb-5">
              {!prefersReducedMotion && (
                <>
                  <motion.span
                    aria-hidden="true"
                    animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0, 0.45] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-0 rounded-full bg-[var(--theme-primary)]/25"
                  />
                  <motion.span
                    aria-hidden="true"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
                    className="absolute -inset-1.5 rounded-full border-2 border-dashed border-[var(--theme-primary)]/40"
                  />
                </>
              )}

              <motion.div
                initial={prefersReducedMotion ? {} : { scale: 0.7 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20, delay: 0.08 }}
                className="relative w-24 h-24 rounded-full overflow-hidden ring-4 ring-white shadow-lg bg-[#E9EDEF] flex items-center justify-center"
              >
                {isValidImageSource(session.avatarData) ? (
                  <img
                    src={session.avatarData}
                    alt={session.username}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ChannelAvatar size="lg" />
                )}
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? {} : { scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 18, delay: 0.22 }}
                className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-[var(--theme-primary)] text-white ring-3 ring-white flex items-center justify-center shadow-md"
              >
                <CheckCircle2 className="w-4 h-4" />
              </motion.div>
            </div>

            <motion.h2
              id="welcome-celebration-heading"
              initial={prefersReducedMotion ? {} : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.3 }}
              className="text-2xl font-bold text-[#111B21] tracking-tight break-words"
            >
              Welcome, <span className="text-[var(--theme-primary)]">{session.username}</span>!
            </motion.h2>

            <motion.p
              initial={prefersReducedMotion ? {} : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.3 }}
              className="mt-2 text-sm font-medium text-[#3B4A54]"
            >
              සාදරයෙන් පිළිගනිමු, {session.username}!
            </motion.p>

            <motion.p
              initial={prefersReducedMotion ? {} : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.28, duration: 0.3 }}
              className="mt-2 text-xs text-[#54656F] leading-relaxed max-w-sm mx-auto"
            >
              You are now connected to <strong>{channelName}</strong>. Explore video alerts, vote
              in polls, chat privately with Admin, or ask Janiru Tech Academy AI.
            </motion.p>

            <motion.button
              type="button"
              initial={prefersReducedMotion ? {} : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.34, duration: 0.28 }}
              onClick={onDismiss}
              className="mt-6 w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-semibold shadow-md inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Let&apos;s Explore · පටන් ගමු</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
