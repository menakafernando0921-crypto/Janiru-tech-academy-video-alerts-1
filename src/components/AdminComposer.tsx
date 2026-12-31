import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  FileText,
  Film,
  ImagePlus,
  Info,
  Loader2,
  Palette,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MAX_TEXT_LENGTH, type BackupSummary, type ChannelMessage } from '../types';
import type { AudioAttachmentDraft } from '../utils/audioUpload';
import {
  DOCUMENT_FILE_INPUT_ACCEPT,
  validateDocumentFile,
} from '../utils/documentUpload';
import {
  compressImageFile,
  formatAudioClock,
  formatMessageTime,
  isAllowedVideoFile,
  isSafeHttpUrl,
  VIDEO_FILE_INPUT_ACCEPT,
} from '../utils/formatters';
import {
  AudioAttachmentPreview,
  AudioComposerButtons,
  AudioRecordingBanner,
  useAudioRecorder,
} from './AudioRecorderControl';
import { DocumentAttachmentPreview } from './DocumentAttachmentPreview';
import { EmojiPickerPopover } from './EmojiPickerPopover';

export interface PollDraftPayload {
  question: string;
  allowMultiple: boolean;
  options: string[];
}

interface AdminComposerProps {
  scheduledMessages: ChannelMessage[];
  onPublishNow: (payload: {
    text: string;
    imageData: string;
    videoFile: File | null;
    audioDraft: AudioAttachmentDraft | null;
    documentFile: File | null;
    poll: PollDraftPayload | null;
    onVideoProgress?: (pct: number) => void;
  }) => Promise<void>;
  onSchedule: (payload: {
    text: string;
    imageData: string;
    videoFile: File | null;
    audioDraft: AudioAttachmentDraft | null;
    documentFile: File | null;
    poll: PollDraftPayload | null;
    publishAt: number;
    onVideoProgress?: (pct: number) => void;
  }) => Promise<void>;
  onPromoteScheduled: (messageId: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onOpenThemeModal: () => void;
  onOpenInfoModal: () => void;
  onSaveAll: () => void;
  savingAll?: boolean;
  lastBackup?: BackupSummary | null;
  onCloseAdmin: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AdminComposer({
  scheduledMessages,
  onPublishNow,
  onSchedule,
  onPromoteScheduled,
  onDeleteMessage,
  onOpenThemeModal,
  onOpenInfoModal,
  onSaveAll,
  savingAll = false,
  lastBackup = null,
  onCloseAdmin,
  onNotify,
}: AdminComposerProps) {
  const [text, setText] = useState('');
  const [imageData, setImageData] = useState('');
  const [imageLabel, setImageLabel] = useState('');
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [audioDraft, setAudioDraft] = useState<AudioAttachmentDraft | null>(null);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [showPollBuilder, setShowPollBuilder] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [scheduleInput, setScheduleInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  useEffect(() => {
    const currentAudioUrl = audioDraft?.previewUrl;
    return () => {
      if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
    };
  }, [audioDraft]);

  const {
    isRecording,
    recordingSec,
    levels,
    processingAudio,
    startRecording,
    stopRecording,
    cancelRecording,
    handleAudioFileSelected,
  } = useAudioRecorder({
    onAttached: (draft) => setAudioDraft(draft),
    onNotify,
  });

  const clearVideo = () => {
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setVideoUploadPct(null);
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const clearAudio = () => {
    setAudioDraft(null);
  };

  const clearDocument = () => {
    setDocumentFile(null);
    if (documentInputRef.current) documentInputRef.current.value = '';
  };

  const resetForm = () => {
    setText('');
    setImageData('');
    setImageLabel('');
    setImageUrlDraft('');
    setShowUrlInput(false);
    clearVideo();
    clearAudio();
    clearDocument();
    setShowPollBuilder(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setScheduleInput('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImage(true);
    try {
      const compressed = await compressImageFile(file);
      setImageData(compressed);
      setImageLabel(file.name);
      setShowUrlInput(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to process image.', 'error');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size <= 0) {
      onNotify('Selected video file is empty.', 'error');
      return;
    }
    if (!isAllowedVideoFile(file)) {
      onNotify('Please select a valid video file (MP4, WebM, MOV, MKV, AVI, or Ogg).', 'error');
      return;
    }
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
    setVideoUploadPct(null);
  };

  const handleDocumentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateDocumentFile(file);
    if (err) {
      onNotify(err, 'error');
      return;
    }
    setDocumentFile(file);
  };

  const handleApplyImageUrl = () => {
    const trimmed = imageUrlDraft.trim();
    if (!trimmed.startsWith('https://') || !isSafeHttpUrl(trimmed)) {
      onNotify('Please enter a valid https:// image URL.', 'error');
      return;
    }
    setImageData(trimmed);
    setImageLabel('External image URL');
    setShowUrlInput(false);
  };

  const buildPollPayload = (): PollDraftPayload | null => {
    if (!showPollBuilder) return null;
    const question = pollQuestion.trim();
    const options = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!question || options.length < 2) {
      throw new Error('Poll requires a question and at least 2 options.');
    }
    return {
      question,
      allowMultiple: pollAllowMultiple,
      options,
    };
  };

  const handleSendNow = async () => {
    const trimmedText = text.trim();
    let poll: PollDraftPayload | null = null;
    try {
      poll = buildPollPayload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid poll details.', 'error');
      return;
    }

    if (!trimmedText && !imageData && !videoFile && !audioDraft && !documentFile && !poll) {
      onNotify('Please enter a message, attach media or a document, or create a poll.', 'error');
      return;
    }
    if (trimmedText.length > MAX_TEXT_LENGTH) {
      onNotify(`Message cannot exceed ${MAX_TEXT_LENGTH} characters.`, 'error');
      return;
    }

    setSubmitting(true);
    if (videoFile) setVideoUploadPct(0);
    try {
      await onPublishNow({
        text: trimmedText,
        imageData,
        videoFile,
        audioDraft,
        documentFile,
        poll,
        onVideoProgress: setVideoUploadPct,
      });
      resetForm();
      onNotify('Update published to channel.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send update.', 'error');
    } finally {
      setSubmitting(false);
      setVideoUploadPct(null);
    }
  };

  const handleSchedule = async () => {
    const trimmedText = text.trim();
    let poll: PollDraftPayload | null = null;
    try {
      poll = buildPollPayload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid poll details.', 'error');
      return;
    }

    if (!trimmedText && !imageData && !videoFile && !audioDraft && !documentFile && !poll) {
      onNotify('Please enter a message, attach media or a document, or create a poll.', 'error');
      return;
    }
    if (!scheduleInput) {
      onNotify('Please choose a future date and time to schedule.', 'error');
      return;
    }
    const publishAt = new Date(scheduleInput).getTime();
    if (Number.isNaN(publishAt) || publishAt <= Date.now()) {
      onNotify('Please select a future date and time.', 'error');
      return;
    }

    setSubmitting(true);
    if (videoFile) setVideoUploadPct(0);
    try {
      await onSchedule({
        text: trimmedText,
        imageData,
        videoFile,
        audioDraft,
        documentFile,
        poll,
        publishAt,
        onVideoProgress: setVideoUploadPct,
      });
      resetForm();
      onNotify('Broadcast scheduled successfully.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to schedule update.', 'error');
    } finally {
      setSubmitting(false);
      setVideoUploadPct(null);
    }
  };

  return (
    <section
      aria-label="Admin Control Panel"
      className="bg-[#F6F7F6] border-t-2 border-[var(--theme-primary)] px-4 py-3 shrink-0 max-h-[55dvh] overflow-y-auto"
    >
      <div className="max-w-3xl mx-auto space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--theme-primary)]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Admin Control Panel</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={savingAll}
              onClick={onSaveAll}
              title={
                lastBackup
                  ? `Last saved: ${new Date(lastBackup.savedAt).toLocaleString()} — click to save all chats, photos, videos & audio`
                  : 'Save all chats, messages, photos, videos & audio'
              }
              className="min-h-[34px] px-3 py-1 rounded-lg bg-[var(--theme-primary)] text-white text-xs font-semibold hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              {savingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingAll ? 'Saving...' : 'Save All'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenInfoModal}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D1D7DB] bg-white text-xs font-semibold text-[#111B21] hover:bg-[#F0F2F5] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
              <span>Information</span>
            </button>
            <button
              type="button"
              onClick={onOpenThemeModal}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D1D7DB] bg-white text-xs font-semibold text-[#111B21] hover:bg-[#F0F2F5] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Palette className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
              <span>Logo, Theme & Wallpaper</span>
            </button>
            <button
              type="button"
              onClick={onCloseAdmin}
              className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium text-[#54656F] hover:text-[#111B21] hover:bg-black/5 transition-colors cursor-pointer whitespace-nowrap"
            >
              Exit Admin
            </button>
          </div>
        </div>

        <div className="relative">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_TEXT_LENGTH}
            rows={2}
            placeholder="Write announcement, video description, or poll message..."
            className="w-full rounded-xl border border-[#D1D7DB] bg-white px-3.5 py-2.5 text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[var(--theme-primary)] focus:ring-2 focus:ring-[var(--theme-primary)]/15 resize-none"
          />
          <span className="font-mono-tabular text-[11px] text-[#667781] absolute right-3 bottom-2 pointer-events-none">
            {text.length}/{MAX_TEXT_LENGTH}
          </span>
        </div>

        {imageData && (
          <div className="flex items-center justify-between gap-3 bg-white border border-[#D1D7DB] rounded-xl p-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={imageData}
                alt="Attachment preview"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover shrink-0 border border-black/10"
              />
              <span className="text-xs text-[#3B4A54] truncate">
                {imageLabel || 'Attached media'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setImageData('');
                setImageLabel('');
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              aria-label="Remove attached image"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {videoFile && videoPreviewUrl && (
          <div className="flex items-center justify-between gap-3 bg-white border border-[#D1D7DB] rounded-xl p-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <video
                src={videoPreviewUrl}
                muted
                className="w-16 h-11 rounded-lg object-cover shrink-0 bg-black"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111B21] truncate">{videoFile.name}</p>
                <p className="text-[11px] text-[#667781] font-mono-tabular">
                  {videoUploadPct !== null
                    ? `Uploading video... ${videoUploadPct}%`
                    : videoFile.size >= 1024 * 1024 * 1024
                      ? `${(videoFile.size / (1024 * 1024 * 1024)).toFixed(2)} GB video`
                      : `${(videoFile.size / (1024 * 1024)).toFixed(1)} MB video`}
                </p>
              </div>
            </div>
            {!submitting && (
              <button
                type="button"
                onClick={clearVideo}
                aria-label="Remove attached video"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {isRecording && (
          <AudioRecordingBanner
            recordingSec={recordingSec}
            levels={levels}
            onCancel={cancelRecording}
            onStop={stopRecording}
          />
        )}

        {!isRecording && audioDraft && (
          <AudioAttachmentPreview
            draft={audioDraft}
            uploading={submitting}
            onRemove={clearAudio}
          />
        )}

        {documentFile && (
          <DocumentAttachmentPreview
            file={documentFile}
            uploading={submitting}
            onRemove={clearDocument}
          />
        )}

        {showPollBuilder && (
          <div className="bg-white border border-[#D1D7DB] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111B21] inline-flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[var(--theme-primary)]" />
                <span>Create WhatsApp-Style Poll</span>
              </span>
              <button
                type="button"
                onClick={() => setShowPollBuilder(false)}
                className="text-xs text-[#667781] hover:text-red-600 cursor-pointer"
              >
                Remove Poll
              </button>
            </div>
            <input
              type="text"
              maxLength={200}
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Poll question..."
              className="w-full rounded-lg border border-[#D1D7DB] px-3 py-1.5 text-xs text-[#111B21] focus:outline-none focus:border-[var(--theme-primary)]"
            />
            <div className="grid sm:grid-cols-2 gap-1.5">
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  <input
                    type="text"
                    maxLength={100}
                    value={opt}
                    onChange={(e) =>
                      setPollOptions((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 min-w-0 rounded-lg border border-[#D1D7DB] px-2.5 py-1.5 text-xs"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove option"
                      className="p-1 text-[#667781] hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((p) => [...p, ''])}
                  className="text-[var(--theme-primary)] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add option</span>
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 text-[#3B4A54] cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                />
                <span>Allow multiple answers</span>
              </label>
            </div>
          </div>
        )}

        {showUrlInput && (
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={imageUrlDraft}
              onChange={(e) => setImageUrlDraft(e.target.value)}
              placeholder="https://example.com/thumbnail.jpg"
              className="flex-1 min-w-0 rounded-lg border border-[#D1D7DB] bg-white px-3 py-2 text-xs text-[#111B21] focus:outline-none focus:border-[#008069]"
            />
            <button
              type="button"
              onClick={handleApplyImageUrl}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#008069] text-white text-xs font-medium hover:bg-[#006B58] cursor-pointer whitespace-nowrap"
            >
              Attach
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <EmojiPickerPopover
              onSelect={(emoji) => setText((prev) => prev + emoji)}
              buttonLabel="Add emoji"
              align="left"
              direction="up"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              id="broadcast-image-upload"
            />
            <label
              htmlFor="broadcast-image-upload"
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D1D7DB] bg-white text-xs font-medium text-[#3B4A54] hover:bg-[#F0F2F5] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ImagePlus className="w-4 h-4 text-[var(--theme-primary)]" />
              <span>{processingImage ? 'Compressing...' : 'Photo'}</span>
            </label>

            <input
              ref={videoInputRef}
              type="file"
              accept={VIDEO_FILE_INPUT_ACCEPT}
              onChange={handleVideoChange}
              className="hidden"
              id="broadcast-video-upload"
            />
            <label
              htmlFor="broadcast-video-upload"
              className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#D1D7DB] bg-white text-xs font-medium text-[#3B4A54] hover:bg-[#F0F2F5] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Film className="w-4 h-4 text-[#027EB5]" />
              <span>Video</span>
            </label>

            <AudioComposerButtons
              inputId="broadcast-audio-upload"
              isRecording={isRecording}
              processingAudio={processingAudio}
              disabled={submitting}
              showLabels
              onStartRecording={() => void startRecording()}
              onStopRecording={stopRecording}
              onFileSelected={(e) => void handleAudioFileSelected(e)}
            />

            <input
              ref={documentInputRef}
              type="file"
              accept={DOCUMENT_FILE_INPUT_ACCEPT}
              onChange={handleDocumentChange}
              className="hidden"
              id="broadcast-document-upload"
            />
            <label
              htmlFor="broadcast-document-upload"
              title="Attach PDF or document (up to 50 MB)"
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D1D7DB] bg-white text-xs font-medium text-[#3B4A54] hover:bg-[#F0F2F5] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-red-600" />
              <span>PDF / Doc</span>
            </label>

            <button
              type="button"
              onClick={() => setShowPollBuilder((prev) => !prev)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                showPollBuilder
                  ? 'border-[var(--theme-primary)] bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)]'
                  : 'border-[#D1D7DB] bg-white text-[#3B4A54] hover:bg-[#F0F2F5]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Poll</span>
            </button>

            <button
              type="button"
              onClick={() => setShowUrlInput((prev) => !prev)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#D1D7DB] bg-white text-xs font-medium text-[#3B4A54] hover:bg-[#F0F2F5] transition-colors cursor-pointer whitespace-nowrap"
            >
              Image URL
            </button>
          </div>

          <input
            type="datetime-local"
            value={scheduleInput}
            onChange={(e) => setScheduleInput(e.target.value)}
            aria-label="Select date and time to schedule"
            className="min-h-[38px] rounded-xl border border-[#D1D7DB] bg-white px-3 py-1 text-xs text-[#3B4A54] focus:outline-none focus:border-[var(--theme-primary)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={submitting || processingImage || processingAudio || isRecording}
            onClick={() => void handleSendNow()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-semibold hover:bg-[var(--theme-primary-hover)] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Uploading...' : 'Send Now'}</span>
          </button>

          <button
            type="button"
            disabled={submitting || processingImage || processingAudio || isRecording}
            onClick={() => void handleSchedule()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#027EB5] text-white text-sm font-semibold hover:bg-[#026A99] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <CalendarClock className="w-4 h-4" />
            <span>Schedule</span>
          </button>
        </div>

        {scheduledMessages.length > 0 && (
          <div className="bg-white border border-[#D1D7DB] rounded-xl p-2.5">
            <div className="flex items-center justify-between mb-1.5 px-1">
              <span className="text-xs font-semibold text-[#3B4A54]">
                Scheduled Queue ({scheduledMessages.length})
              </span>
              <span className="text-[11px] text-[#667781]">Auto-publishes on schedule</span>
            </div>
            <div className="max-h-24 overflow-y-auto divide-y divide-[#F0F2F5]">
              {scheduledMessages.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-1.5 px-1 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono-tabular font-medium text-[#027EB5] mr-2">
                      {formatMessageTime(item.publishAt)}
                    </span>
                    <span className="text-[#3B4A54] truncate inline-block align-bottom max-w-[220px]">
                      {item.text ||
                        (item.poll
                          ? `[Poll] ${item.poll.question}`
                          : item.documentUrl
                            ? `[Document: ${item.documentName || 'File'}]`
                            : item.audioUrl
                              ? item.audioDurationSec
                                ? `[Audio Clip · ${formatAudioClock(item.audioDurationSec)}]`
                                : '[Audio Clip]'
                              : item.videoUrl
                                ? '[Video Attachment]'
                                : '[Image Attachment]')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onPromoteScheduled(item.id)}
                      title="Publish now"
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#D9FDD3] text-[#006B58] font-medium hover:bg-[#C3F8BA] transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Publish</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMessage(item.id)}
                      aria-label="Cancel scheduled message"
                      className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[#667781] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
