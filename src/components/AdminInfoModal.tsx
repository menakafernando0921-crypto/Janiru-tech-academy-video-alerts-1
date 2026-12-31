import { useEffect, useState } from 'react';
import { Eye, EyeOff, Info, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import type { ChannelData, ChannelInfoDetails, CustomInfoItem } from '../types';
import { isSafeHttpUrl } from '../utils/formatters';

interface AdminInfoModalProps {
  isOpen: boolean;
  channelData: ChannelData;
  onSave: (payload: {
    name: string;
    description: string;
    info: ChannelInfoDetails;
  }) => Promise<void>;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AdminInfoModal({
  isOpen,
  channelData,
  onSave,
  onClose,
  onNotify,
}: AdminInfoModalProps) {
  const [name, setName] = useState(channelData.name);
  const [description, setDescription] = useState(channelData.description);
  const [visible, setVisible] = useState<boolean>(channelData.info?.visible !== false);
  const [about, setAbout] = useState(channelData.info?.about ?? '');
  const [scheduleNote, setScheduleNote] = useState(channelData.info?.scheduleNote ?? '');
  const [contactPhone, setContactPhone] = useState(channelData.info?.contactPhone ?? '');
  const [contactEmail, setContactEmail] = useState(channelData.info?.contactEmail ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(channelData.info?.websiteUrl ?? '');
  const [customNotes, setCustomNotes] = useState(channelData.info?.customNotes ?? '');
  const [customItems, setCustomItems] = useState<CustomInfoItem[]>(
    channelData.info?.customItems ?? []
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(channelData.name);
    setDescription(channelData.description);
    setVisible(channelData.info?.visible !== false);
    setAbout(channelData.info?.about ?? '');
    setScheduleNote(channelData.info?.scheduleNote ?? '');
    setContactPhone(channelData.info?.contactPhone ?? '');
    setContactEmail(channelData.info?.contactEmail ?? '');
    setWebsiteUrl(channelData.info?.websiteUrl ?? '');
    setCustomNotes(channelData.info?.customNotes ?? '');
    setCustomItems(
      Array.isArray(channelData.info?.customItems)
        ? channelData.info.customItems.map((item) => ({ ...item }))
        : []
    );
  }, [isOpen, channelData]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddCustomItem = () => {
    if (customItems.length >= 30) {
      onNotify('Maximum of 30 custom information sections reached.', 'error');
      return;
    }
    setCustomItems((prev) => [
      ...prev,
      {
        id: `info_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: '',
        content: '',
        hidden: false,
      },
    ]);
  };

  const handleUpdateCustomItem = (
    id: string,
    patch: Partial<Pick<CustomInfoItem, 'title' | 'content' | 'hidden'>>
  ) => {
    setCustomItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleRemoveCustomItem = (id: string) => {
    setCustomItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearDetails = () => {
    setAbout('');
    setScheduleNote('');
    setContactPhone('');
    setContactEmail('');
    setWebsiteUrl('');
    setCustomNotes('');
    setCustomItems([]);
    onNotify('Information fields cleared. Click Save Information to apply.', 'info');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanWebsite = websiteUrl.trim();
    if (cleanWebsite && !isSafeHttpUrl(cleanWebsite)) {
      onNotify('Website URL must start with https:// or http://', 'error');
      return;
    }

    const cleanedItems: CustomInfoItem[] = customItems
      .map((item) => ({
        id: item.id,
        title: item.title.trim().slice(0, 100),
        content: item.content.trim().slice(0, 2000),
        hidden: Boolean(item.hidden),
      }))
      .filter((item) => item.title || item.content);

    setSaving(true);
    try {
      await onSave({
        name: name.trim() || channelData.name,
        description: description.trim(),
        info: {
          visible,
          about: about.trim(),
          scheduleNote: scheduleNote.trim(),
          contactPhone: contactPhone.trim(),
          contactEmail: contactEmail.trim(),
          websiteUrl: cleanWebsite,
          customNotes: customNotes.trim(),
          customItems: cleanedItems,
        },
      });
      onNotify(
        visible
          ? 'Channel information saved and visible to visitors.'
          : 'Channel information saved (currently hidden from visitors).',
        'success'
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save channel info.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manage Channel Information"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] bg-white rounded-2xl shadow-2xl border border-black/10 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="bg-[var(--theme-primary)] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5" />
            <div>
              <h2 className="text-base font-semibold leading-tight">
                Manage Channel Information
              </h2>
              <p className="text-[11px] text-white/85">
                Add, edit, show/hide, or remove details in Channel Info
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
              visible
                ? 'bg-[#F4F8F6] border-[var(--theme-primary)]/25'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111B21]">
                {visible ? 'Information is Public (Visible)' : 'Information is Hidden from Visitors'}
              </p>
              <p className="text-[11px] text-[#54656F]">
                {visible
                  ? 'Visitors can see all enabled Channel Info sections when tapping the channel.'
                  : 'Extra details & custom sections are hidden from visitors while kept saved here.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                visible
                  ? 'bg-white border border-[#D1D7DB] text-[#111B21] hover:bg-[#F0F2F5]'
                  : 'bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)]'
              }`}
            >
              {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{visible ? 'Hide from Visitors' : 'Show to Visitors'}</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="info-name" className="block text-xs font-semibold text-[#3B4A54] mb-1">
                Channel Name
              </label>
              <input
                id="info-name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
              />
            </div>

            <div>
              <label htmlFor="info-phone" className="block text-xs font-semibold text-[#3B4A54] mb-1">
                Contact Phone / WhatsApp
              </label>
              <input
                id="info-phone"
                type="text"
                maxLength={60}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+94 77 123 4567"
                className="w-full min-h-[40px] rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="info-desc" className="block text-xs font-semibold text-[#3B4A54] mb-1">
              Short Tagline / Description
            </label>
            <textarea
              id="info-desc"
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short channel tagline..."
              className="w-full rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)] resize-none"
            />
          </div>

          <div>
            <label htmlFor="info-about" className="block text-xs font-semibold text-[#3B4A54] mb-1">
              Detailed About
            </label>
            <textarea
              id="info-about"
              rows={3}
              maxLength={1500}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Write detailed information about Janiru Tech Academy, courses, or announcements..."
              className="w-full rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)] resize-y"
            />
          </div>

          <div>
            <label htmlFor="info-schedule" className="block text-xs font-semibold text-[#3B4A54] mb-1">
              Schedule / Class Times
            </label>
            <input
              id="info-schedule"
              type="text"
              maxLength={400}
              value={scheduleNote}
              onChange={(e) => setScheduleNote(e.target.value)}
              placeholder="e.g. Live classes every Saturday & Sunday at 7:00 PM"
              className="w-full min-h-[40px] rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="info-email" className="block text-xs font-semibold text-[#3B4A54] mb-1">
                Contact Email
              </label>
              <input
                id="info-email"
                type="email"
                maxLength={120}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contact@janiruacademy.com"
                className="w-full min-h-[40px] rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
              />
            </div>

            <div>
              <label htmlFor="info-web" className="block text-xs font-semibold text-[#3B4A54] mb-1">
                Website / YouTube URL
              </label>
              <input
                id="info-web"
                type="url"
                maxLength={300}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://youtube.com/@..."
                className="w-full min-h-[40px] rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="info-notes" className="block text-xs font-semibold text-[#3B4A54] mb-1">
              Custom Notes / Links / Guidelines
            </label>
            <textarea
              id="info-notes"
              rows={3}
              maxLength={2000}
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Add any custom notices, bank details, student rules, or announcements..."
              className="w-full rounded-xl border border-[#D1D7DB] px-3 py-2 text-sm text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)] resize-y"
            />
          </div>

          <div className="pt-2 border-t border-[#E4E7E4] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[#111B21]">
                  Custom Information Sections ({customItems.length})
                </h3>
                <p className="text-[11px] text-[#667781]">
                  Add extra info blocks (e.g. Course Fees, Bank Details, Rules), hide or delete any.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCustomItem}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] border border-[var(--theme-primary)]/25 text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Info</span>
              </button>
            </div>

            {customItems.length > 0 && (
              <div className="space-y-2.5">
                {customItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 space-y-2 ${
                      item.hidden
                        ? 'bg-[#F8F9FA] border-dashed border-[#CBD5E1] opacity-80'
                        : 'bg-[#FAFBFB] border-[#D1D7DB]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={item.title}
                        onChange={(e) =>
                          handleUpdateCustomItem(item.id, { title: e.target.value })
                        }
                        placeholder={`Section ${idx + 1} title (e.g. Bank Details / Course Info)`}
                        className="flex-1 min-w-0 min-h-[34px] rounded-lg border border-[#D1D7DB] bg-white px-2.5 py-1 text-xs font-semibold text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateCustomItem(item.id, { hidden: !item.hidden })
                        }
                        title={item.hidden ? 'Show to visitors' : 'Hide from visitors'}
                        className={`min-h-[32px] px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                          item.hidden
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-white border-[#D1D7DB] text-[#54656F] hover:bg-[#F0F2F5]'
                        }`}
                      >
                        {item.hidden ? (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Hidden</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Shown</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomItem(item.id)}
                        aria-label="Delete information section"
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-[#D1D7DB] bg-white text-[#667781] hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={item.content}
                      onChange={(e) =>
                        handleUpdateCustomItem(item.id, { content: e.target.value })
                      }
                      placeholder="Write details or paste links..."
                      className="w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 py-1.5 text-xs text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)] resize-y"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F0F2F5]">
            <button
              type="button"
              onClick={handleClearDetails}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Details</span>
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D1D7DB] text-xs font-semibold text-[#54656F] hover:bg-[#F4F5F3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Information'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
