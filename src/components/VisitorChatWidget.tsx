import { useEffect, useState } from 'react';
import { ArrowLeft, MessageCircle, Sparkles, X } from 'lucide-react';
import type { SupportUserSession } from '../types';
import { AiAssistantView } from './AiAssistantView';
import type { PdfPreviewTarget } from './DocumentPreviewModal';
import { SupportChatView } from './SupportChatView';

interface VisitorChatWidgetProps {
  userSession: SupportUserSession | null;
  onJoined: (session: SupportUserSession) => void;
  onSwitchUser: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onImageClick: (src: string, options?: { alreadyWatermarked?: boolean }) => void;
  onPreviewPdf?: (doc: PdfPreviewTarget) => void;
}

type VisitorTab = 'admin-support' | 'ai';

export function VisitorChatWidget({
  userSession,
  onJoined,
  onSwitchUser,
  onNotify,
  onImageClick,
  onPreviewPdf,
}: VisitorChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<VisitorTab>('admin-support');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen]);

  return (
    <div className="absolute right-4 bottom-4 z-30 flex flex-col items-end">
      <section
        aria-label="Chat with Admin and AI Assistant"
        className={
          isOpen
            ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden'
            : 'hidden'
        }
      >
        <header className="bg-[var(--theme-primary)] text-white px-4 sm:px-6 pt-3 pb-2.5 shrink-0 shadow-xs">
          <div className="max-w-4xl mx-auto w-full space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Back to channel"
                  className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-semibold leading-tight truncate">
                    {activeTab === 'admin-support' ? 'Chat with Admin' : 'Janiru Tech Academy AI'}
                  </h3>
                  <p className="text-[11px] text-white/85 truncate mt-0.5">
                    {activeTab === 'admin-support'
                      ? 'Admin updates & private chat'
                      : 'Janiru Tech Academy · AI Assistant & Image Studio'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat panel"
                className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/15">
              <button
                type="button"
                onClick={() => setActiveTab('admin-support')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'admin-support'
                    ? 'bg-white text-[var(--theme-accent-text)] shadow-xs'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Chat with Admin</span>
                {unreadCount > 0 && activeTab !== 'admin-support' && (
                  <span className="font-mono-tabular bg-[var(--theme-primary)] text-white rounded-full px-1.5 py-0.5 text-[10px] leading-none">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'ai'
                    ? 'bg-white text-[var(--theme-accent-text)] shadow-xs'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>AI Assistant</span>
              </button>
            </div>
          </div>
        </header>

        <div className={activeTab === 'admin-support' ? 'flex-1 flex flex-col min-h-0' : 'hidden'}>
          <SupportChatView
            mode="user"
            authToken={null}
            userSession={userSession}
            onJoined={onJoined}
            onSwitchUser={onSwitchUser}
            onNotify={onNotify}
            onImageClick={onImageClick}
            onPreviewPdf={onPreviewPdf}
            isActive={isOpen && activeTab === 'admin-support'}
            onUnreadChange={setUnreadCount}
          />
        </div>

        <div className={activeTab === 'ai' ? 'flex-1 flex flex-col min-h-0' : 'hidden'}>
          <AiAssistantView
            authToken={userSession?.token ?? null}
            onImageClick={onImageClick}
            onPreviewPdf={onPreviewPdf}
          />
        </div>
      </section>

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--theme-primary)] text-white shadow-lg hover:bg-[var(--theme-primary-hover)] active:scale-[0.98] transition-all inline-flex items-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
      >
        <MessageCircle className="w-4 h-4 shrink-0" />
        <span>Chat & AI</span>
        {unreadCount > 0 && (
          <span className="font-mono-tabular bg-white text-[var(--theme-primary)] rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none">
            {unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}
