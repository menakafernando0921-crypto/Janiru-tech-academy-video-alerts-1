import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  MessageSquare,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { AiChatMessage } from '../types';
import { useAppearance } from '../utils/appearanceContext';
import {
  DOCUMENT_FILE_INPUT_ACCEPT,
  isValidBroadcastDocumentUrl,
  uploadDocumentFile,
  validateDocumentFile,
  type UploadedDocumentMeta,
} from '../utils/documentUpload';
import { parseTextSegments } from '../utils/formatters';
import { downloadCleanImage } from '../utils/mediaDownload';
import {
  applySubtleWatermarkToDataUrl,
  renderSvgWithSubtleWatermark,
  WATERMARK_TEXT,
} from '../utils/watermark';
import { DocumentAttachmentCard } from './DocumentAttachmentCard';
import { DocumentAttachmentPreview } from './DocumentAttachmentPreview';
import type { PdfPreviewTarget } from './DocumentPreviewModal';
import { PinnedMessagesBar, type PinnedBarItem } from './PinnedMessagesBar';
import { WallpaperVideoLayer } from './WallpaperVideoLayer';

type AssistantMode = 'chat' | 'image';
type ImageAspectOption = '1:1' | '16:9' | '4:3' | '3:4';

interface AiAssistantViewProps {
  authToken?: string | null;
  onImageClick?: (src: string, options?: { alreadyWatermarked?: boolean }) => void;
  onPreviewPdf?: (doc: PdfPreviewTarget) => void;
}

type FailedAction =
  | {
      type: 'chat';
      prompt: string;
      imageData?: string | null;
      documentMeta?: UploadedDocumentMeta | null;
    }
  | { type: 'image'; prompt: string };

async function compressAttachmentImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function AiAssistantView({ authToken, onImageClick, onPreviewPdf }: AiAssistantViewProps) {
  const appearance = useAppearance();
  const isVideoWallpaper = appearance.wallpaperId === 'custom-video';
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<AssistantMode>('chat');
  const [imageAspect, setImageAspect] = useState<ImageAspectOption>('1:1');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedDocument, setAttachedDocument] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAction, setFailedAction] = useState<FailedAction | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const messageNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, errorMsg]);

  const registerNode = useCallback((id: string, node: HTMLDivElement | null) => {
    if (node) {
      messageNodesRef.current.set(id, node);
    } else {
      messageNodesRef.current.delete(id);
    }
  }, []);

  const handleJumpToMessage = useCallback((targetId: string) => {
    const node = messageNodesRef.current.get(targetId);
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(targetId);
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === targetId ? null : curr));
    }, 2000);
  }, []);

  const buildAiHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  }, [authToken]);

  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    const loadSavedHistory = async () => {
      try {
        const res = await fetch('/api/ai/history', {
          cache: 'no-store',
          credentials: 'include',
          headers: buildAiHeaders(),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { messages?: AiChatMessage[] };
        if (!cancelled && Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      } catch {
        // Ignore transient history load failure
      }
    };
    void loadSavedHistory();
    return () => {
      cancelled = true;
    };
  }, [buildAiHeaders]);

  const persistAiMessages = useCallback(
    async (items: AiChatMessage[]) => {
      if (!authToken || items.length === 0) return;
      try {
        await fetch('/api/ai/history', {
          method: 'POST',
          credentials: 'include',
          headers: buildAiHeaders(),
          body: JSON.stringify({ messages: items }),
        });
      } catch {
        // Ignore transient history save failure
      }
    },
    [buildAiHeaders]
  );

  const handleTogglePin = useCallback(
    (msgId: string, desiredPinned?: boolean) => {
      let computedNext: boolean | undefined = desiredPinned;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          const nextPinned =
            typeof desiredPinned === 'boolean' ? desiredPinned : !Boolean(m.pinned);
          computedNext = nextPinned;
          return {
            ...m,
            pinned: nextPinned,
            pinnedAt: nextPinned ? Date.now() : undefined,
          };
        })
      );
      void fetch(`/api/ai/history/${encodeURIComponent(msgId)}/pin`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAiHeaders(),
        body: JSON.stringify(
          typeof computedNext === 'boolean' ? { pinned: computedNext } : {}
        ),
      }).catch(() => {});
    },
    [buildAiHeaders]
  );

  const pinnedItems = useMemo<PinnedBarItem[]>(() => {
    return messages
      .filter((m) => Boolean(m.pinned))
      .slice()
      .sort((a, b) => (b.pinnedAt ?? b.createdAt) - (a.pinnedAt ?? a.createdAt))
      .map((m) => ({
        id: m.id,
        senderLabel: m.role === 'user' ? 'You' : m.imageSourceLabel || `${WATERMARK_TEXT} AI`,
        previewText:
          m.text?.trim() ||
          (m.documentUrl
            ? `[Document: ${m.documentName || 'File'}]`
            : m.imageData
              ? '[Generated Image]'
              : '[Image Attachment]'),
        pinnedAt: m.pinnedAt ?? m.createdAt,
        canUnpin: true,
      }));
  }, [messages]);

  const clearConversation = () => {
    setMessages([]);
    setAttachedImage(null);
    setAttachedDocument(null);
    setErrorMsg(null);
    setFailedAction(null);
    void fetch('/api/ai/history', {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAiHeaders(),
    }).catch(() => {});
  };

  const handleAttachPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPEG, or WebP image file.');
      return;
    }
    setErrorMsg(null);
    setFailedAction(null);
    try {
      const encoded = await compressAttachmentImage(file);
      setAttachedImage(encoded);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load image attachment.');
    }
  };

  const handleAttachDocument = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!authToken) {
      setErrorMsg(
        'Please sign in with your Gmail and name under "Chat with Admin" first to upload PDF or document files.'
      );
      return;
    }
    const validationError = validateDocumentFile(file);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }
    setErrorMsg(null);
    setFailedAction(null);
    setAttachedDocument(file);
  };

  const generateImage = async (rawPrompt: string, isRetry = false) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || loading) return;

    let userMsgToSave: AiChatMessage | null = null;
    if (!isRetry) {
      const userMsg: AiChatMessage = {
        id: `${Date.now()}_u`,
        role: 'user',
        text: `Create image: ${trimmed}`,
        createdAt: Date.now(),
      };
      userMsgToSave = userMsg;
      setMessages((prev) => [...prev, userMsg]);
      setDraft('');
      void persistAiMessages([userMsg]);
    }
    setErrorMsg(null);
    setFailedAction(null);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST',
        credentials: 'include',
        headers: buildAiHeaders(),
        body: JSON.stringify({
          prompt: trimmed,
          aspectRatio: imageAspect,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        kind?: 'raster' | 'svg';
        dataUrl?: string;
        svg?: string;
        width?: number;
        height?: number;
        modelLabel?: string;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(
          res.status === 401
            ? 'Your session expired. Please refresh the page and sign in again.'
            : data.error || 'Could not generate image right now.'
        );
        if (res.status !== 401) {
          setFailedAction({ type: 'image', prompt: trimmed });
        }
        return;
      }

      let watermarkedDataUrl = '';
      if (data.kind === 'raster' && data.dataUrl) {
        watermarkedDataUrl = await applySubtleWatermarkToDataUrl(data.dataUrl);
      } else if (data.kind === 'svg' && data.svg) {
        watermarkedDataUrl = await renderSvgWithSubtleWatermark(
          data.svg,
          data.width || 1024,
          data.height || 1024
        );
      } else {
        setErrorMsg('AI did not return a valid image. Please try another prompt.');
        setFailedAction({ type: 'image', prompt: trimmed });
        return;
      }

      const aiMsg: AiChatMessage = {
        id: `${Date.now()}_a`,
        role: 'model',
        text: trimmed,
        imageData: watermarkedDataUrl,
        imageSourceLabel: data.modelLabel || `${WATERMARK_TEXT} Image Studio`,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      void persistAiMessages(userMsgToSave ? [userMsgToSave, aiMsg] : [aiMsg]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Network error generating AI image. Please try again.'
      );
      setFailedAction({ type: 'image', prompt: trimmed });
    } finally {
      setLoading(false);
    }
  };

  const sendPrompt = async (
    promptText: string,
    retryImage?: string | null,
    isRetry = false,
    retryDocMeta?: UploadedDocumentMeta | null
  ) => {
    const trimmed = promptText.trim();
    const pendingImage = isRetry ? (retryImage ?? null) : attachedImage;
    const pendingDocFile = isRetry ? null : attachedDocument;
    if ((!trimmed && !pendingImage && !pendingDocFile && !retryDocMeta) || loading) return;

    if (!isRetry && mode === 'image') {
      await generateImage(trimmed);
      return;
    }

    if (!isRetry && !pendingImage && !pendingDocFile && /^\/(image|img)\s+/i.test(trimmed)) {
      const cleanPrompt = trimmed.replace(/^\/(image|img)\s+/i, '').trim();
      if (!cleanPrompt) return;
      await generateImage(cleanPrompt);
      return;
    }

    setErrorMsg(null);
    setFailedAction(null);
    setLoading(true);

    let uploadedDoc: UploadedDocumentMeta | null = isRetry ? (retryDocMeta ?? null) : null;
    if (pendingDocFile) {
      if (!authToken) {
        setErrorMsg(
          'Please sign in with your Gmail and name under "Chat with Admin" first to upload PDF or document files.'
        );
        setLoading(false);
        return;
      }
      try {
        uploadedDoc = await uploadDocumentFile(pendingDocFile, authToken);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        setErrorMsg(
          status === 401
            ? 'Please sign in again under "Chat with Admin" to upload PDF or document files.'
            : err instanceof Error
              ? err.message
              : 'Could not upload document.'
        );
        setLoading(false);
        return;
      }
    }

    const displayPrompt =
      trimmed ||
      (uploadedDoc ? `Analyze document: ${uploadedDoc.documentName}` : 'Analyze this photo');
    const historySnapshot = messages
      .filter((m) => !m.imageData && m.text.trim())
      .slice(-16)
      .map((m) => ({
        role: m.role,
        text: m.text,
      }));

    if (!isRetry) {
      const userMsg: AiChatMessage = {
        id: `${Date.now()}_u`,
        role: 'user',
        text: displayPrompt,
        ...(pendingImage ? { attachedImage: pendingImage } : {}),
        ...(uploadedDoc ? uploadedDoc : {}),
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setDraft('');
      setAttachedImage(null);
      setAttachedDocument(null);
      void persistAiMessages([userMsg]);
    }

    const aiMsgId = `${Date.now()}_a`;

    const processLine = (
      clean: string,
      state: { accumulated: string; addedMessage: boolean }
    ): string | null => {
      if (!clean) return null;
      try {
        const evt = JSON.parse(clean) as {
          chunk?: string;
          done?: boolean;
          error?: string;
        };
        if (evt.error) {
          return evt.error;
        }
        if (evt.chunk) {
          state.accumulated += evt.chunk;
          const snapshotText = state.accumulated;
          if (!state.addedMessage) {
            state.addedMessage = true;
            setMessages((prev) => [
              ...prev,
              {
                id: aiMsgId,
                role: 'model',
                text: snapshotText,
                createdAt: Date.now(),
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, text: snapshotText } : m))
            );
          }
        }
      } catch {
        // Ignore malformed NDJSON fragment
      }
      return null;
    };

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        credentials: 'include',
        headers: buildAiHeaders(),
        body: JSON.stringify({
          message: trimmed,
          ...(pendingImage ? { imageData: pendingImage } : {}),
          ...(uploadedDoc ? uploadedDoc : {}),
          history: historySnapshot,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/x-ndjson') || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!res.ok || !data.reply) {
          setErrorMsg(
            res.status === 401
              ? 'Your session expired. Please refresh the page and sign in again.'
              : data.error || 'Could not get a response from AI Assistant.'
          );
          if (res.status !== 401) {
            setFailedAction({
              type: 'chat',
              prompt: trimmed,
              imageData: pendingImage,
              documentMeta: uploadedDoc,
            });
          }
          return;
        }
        const aiReplyMsg: AiChatMessage = {
          id: aiMsgId,
          role: 'model',
          text: data.reply!,
          createdAt: Date.now(),
        };
        setMessages((prev) => [...prev, aiReplyMsg]);
        void persistAiMessages([aiReplyMsg]);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const streamState = { accumulated: '', addedMessage: false };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const streamErr = processLine(line.trim(), streamState);
          if (streamErr) {
            setErrorMsg(streamErr);
            setFailedAction({
              type: 'chat',
              prompt: trimmed,
              imageData: pendingImage,
              documentMeta: uploadedDoc,
            });
            return;
          }
        }
      }

      if (buffer.trim()) {
        const streamErr = processLine(buffer.trim(), streamState);
        if (streamErr) {
          setErrorMsg(streamErr);
          setFailedAction({
            type: 'chat',
            prompt: trimmed,
            imageData: pendingImage,
            documentMeta: uploadedDoc,
          });
          return;
        }
      }

      if (!streamState.addedMessage) {
        setErrorMsg('AI did not return a response. Please try again.');
        setFailedAction({
          type: 'chat',
          prompt: trimmed,
          imageData: pendingImage,
          documentMeta: uploadedDoc,
        });
      } else if (streamState.accumulated.trim()) {
        void persistAiMessages([
          {
            id: aiMsgId,
            role: 'model',
            text: streamState.accumulated,
            createdAt: Date.now(),
          },
        ]);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Network error contacting AI Assistant. Please try again.'
      );
      setFailedAction({
        type: 'chat',
        prompt: trimmed,
        imageData: pendingImage,
        documentMeta: uploadedDoc,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRetryFailed = () => {
    if (!failedAction || loading) return;
    if (failedAction.type === 'image') {
      void generateImage(failedAction.prompt, true);
    } else {
      void sendPrompt(
        failedAction.prompt,
        failedAction.imageData,
        true,
        failedAction.documentMeta
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(draft);
  };

  const handleDownloadMedia = (url: string, filename: string) => {
    const prefix = filename.replace(/\.[^.]+$/, '') || 'janiru-tech-academy';
    void downloadCleanImage(url, authToken, prefix).catch(() => {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
  };

  const canSubmit =
    mode === 'image'
      ? Boolean(draft.trim()) && !loading
      : (Boolean(draft.trim()) || Boolean(attachedImage) || Boolean(attachedDocument)) &&
        !loading;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 py-2 bg-[#F6F7F6] border-b border-[#E4E7E4] shrink-0">
        <div className="max-w-4xl mx-auto w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-white border border-[#DCE1E4] rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => {
                setMode('chat');
                setErrorMsg(null);
                setFailedAction(null);
              }}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'chat'
                  ? 'bg-[var(--theme-primary)] text-white'
                  : 'text-[#54656F] hover:text-[#111B21]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>AI Chat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('image');
                setAttachedImage(null);
                setAttachedDocument(null);
                setErrorMsg(null);
                setFailedAction(null);
              }}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'image'
                  ? 'bg-[var(--theme-primary)] text-white'
                  : 'text-[#54656F] hover:text-[#111B21]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Image Studio</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#54656F] hidden sm:inline">
              {WATERMARK_TEXT} AI
            </span>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearConversation}
                className="text-[11px] text-[#54656F] hover:text-[#111B21] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {mode === 'image' && (
          <div className="max-w-4xl mx-auto w-full mt-2 pt-2 border-t border-[#E4E7E4] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#54656F]">
              {WATERMARK_TEXT} Image Studio
            </span>

            <div className="flex items-center gap-1">
              {(['1:1', '16:9', '4:3', '3:4'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setImageAspect(ratio)}
                  className={`min-h-[26px] px-2 rounded-md font-mono-tabular text-[10px] font-semibold border transition-colors cursor-pointer ${
                    imageAspect === ratio
                      ? 'bg-[var(--theme-primary)] border-[var(--theme-primary)] text-white'
                      : 'bg-white border-[#D1D7DB] text-[#54656F] hover:bg-[#F8F9FA]'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <PinnedMessagesBar
        items={pinnedItems}
        onJumpToMessage={handleJumpToMessage}
        onUnpin={(id) => handleTogglePin(id, false)}
      />

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <WallpaperVideoLayer overlayClass="bg-black/20" />
        <div
          className={`relative z-10 flex-1 overflow-y-auto px-4 py-3 ${
            isVideoWallpaper ? 'bg-transparent' : 'channel-canvas-bg'
          }`}
        >
          <div className="max-w-4xl mx-auto w-full space-y-2.5">
            {messages.length === 0 ? (
              <div className="bg-white/95 rounded-xl border border-black/[0.06] p-4 space-y-3 my-2">
                <div className="text-center">
                  <div className="w-9 h-9 rounded-full bg-[var(--theme-bubble-self)] text-[var(--theme-accent-text)] flex items-center justify-center mx-auto mb-2">
                    {mode === 'image' ? (
                      <ImageIcon className="w-4 h-4" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#111B21]">
                    {mode === 'image'
                      ? `${WATERMARK_TEXT} Image Studio`
                      : `${WATERMARK_TEXT} AI Assistant`}
                  </p>
                  <p className="text-[11px] text-[#54656F] mt-1 leading-relaxed">
                    {mode === 'image'
                      ? `Every created image automatically carries a subtle "${WATERMARK_TEXT}" mark in the bottom-right corner.`
                      : 'Ask coding or tech questions in Sinhala or English, attach photos, PDFs, or text documents to analyze, or switch to Image Studio.'}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  {mode === 'image' ? (
                    <>
                      {[
                        'Modern dark neon coding desk setup with glowing laptop and coffee mug',
                        'Minimalist tech academy YouTube thumbnail background with emerald circuit waves',
                      ].map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => void generateImage(suggestion)}
                          className="text-left text-[11px] text-[var(--theme-accent-text)] bg-[#F4F8F6] hover:bg-[var(--theme-bubble-self)]/70 border border-[var(--theme-primary)]/15 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void sendPrompt('Explain how APIs work simply')}
                        className="text-left text-[11px] text-[var(--theme-accent-text)] bg-[#F4F8F6] hover:bg-[var(--theme-bubble-self)]/70 border border-[var(--theme-primary)]/15 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer"
                      >
                        Explain how APIs work simply
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('image');
                          void generateImage(
                            'Futuristic Sri Lankan software developer workspace at sunset, clean digital art'
                          );
                        }}
                        className="text-left text-[11px] text-[var(--theme-accent-text)] bg-[#F4F8F6] hover:bg-[var(--theme-bubble-self)]/70 border border-[var(--theme-primary)]/15 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Create Image: Futuristic developer workspace</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const segments = parseTextSegments(msg.text);
                const timeText = new Date(msg.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div
                    key={msg.id}
                    ref={(el) => registerNode(msg.id, el)}
                    className={`flex flex-col transition-colors duration-500 rounded-xl ${
                      isUser ? 'items-end' : 'items-start'
                    } ${
                      highlightedId === msg.id
                        ? 'ring-2 ring-[var(--theme-primary)] bg-[var(--theme-bubble-self)]/70 p-1 -m-1'
                        : ''
                    }`}
                  >
                    <div
                      className={`group max-w-[min(88%,620px)] rounded-xl px-3.5 py-2 border border-black/[0.06] shadow-[0_1px_1px_rgba(0,0,0,0.06)] ${
                        isUser
                          ? 'bg-[var(--theme-bubble-self)] rounded-tr-xs'
                          : 'bg-white rounded-tl-xs'
                      }`}
                    >
                      {msg.pinned && (
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--theme-accent-text)] mb-1">
                          <Pin className="w-3 h-3 shrink-0" />
                          <span>Pinned</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <span className="text-[11px] font-semibold text-[var(--theme-accent-text)]">
                          {isUser
                            ? 'You'
                            : msg.imageSourceLabel || `${WATERMARK_TEXT} AI`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(msg.id)}
                          aria-label={msg.pinned ? 'Unpin message' : 'Pin message'}
                          title={msg.pinned ? 'Unpin message' : 'Pin message'}
                          className={`p-0.5 rounded transition-colors cursor-pointer ${
                            msg.pinned
                              ? 'text-[var(--theme-accent-text)] bg-black/[0.05]'
                              : 'opacity-70 group-hover:opacity-100 text-[#667781] hover:text-[var(--theme-primary)]'
                          }`}
                        >
                          {msg.pinned ? (
                            <PinOff className="w-3.5 h-3.5" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {msg.attachedImage && (
                        <div className="relative mb-1.5 rounded-lg overflow-hidden border border-black/10 bg-[#0F172A]">
                          <img
                            src={msg.attachedImage}
                            alt="Uploaded question image"
                            onClick={() => onImageClick?.(msg.attachedImage!)}
                            className="w-full max-h-[220px] object-contain cursor-zoom-in block"
                          />
                        </div>
                      )}

                      {isValidBroadcastDocumentUrl(msg.documentUrl) && msg.documentUrl && (
                        <DocumentAttachmentCard
                          url={msg.documentUrl}
                          fileName={msg.documentName}
                          fileSize={msg.documentSize}
                          mimeType={msg.documentMime}
                          isSelf={isUser}
                          authToken={authToken}
                          onPreviewPdf={onPreviewPdf}
                        />
                      )}

                      {msg.imageData ? (
                        <div className="space-y-2">
                          <div className="relative rounded-lg overflow-hidden border border-black/10 bg-[#0F172A]">
                            <img
                              src={msg.imageData}
                              alt={msg.text}
                              onClick={() =>
                                onImageClick?.(msg.imageData!, { alreadyWatermarked: true })
                              }
                              className="w-full max-h-[380px] object-contain cursor-zoom-in block"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] text-[#54656F] truncate">{msg.text}</p>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadMedia(
                                  msg.imageData!,
                                  `janiru-tech-academy-${msg.id}.png`
                                )
                              }
                              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download PNG</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[13px] text-[#111B21] leading-snug whitespace-pre-wrap break-words">
                          {segments.map((seg, i) =>
                            seg.type === 'link' ? (
                              <a
                                key={`${i}-${seg.value}`}
                                href={seg.value}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#027EB5] underline break-all"
                              >
                                {seg.value}
                              </a>
                            ) : (
                              <span key={i}>{seg.value}</span>
                            )
                          )}
                        </p>
                      )}

                      <div className="text-right mt-1">
                        <time className="font-mono-tabular text-[10px] text-[#667781]">
                          {timeText}
                        </time>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {loading && messages[messages.length - 1]?.role !== 'model' && (
              <div className="flex items-start">
                <div className="bg-white rounded-xl rounded-tl-xs px-3 py-2 border border-black/[0.06] text-xs text-[#54656F]">
                  {mode === 'image' ? 'Creating image...' : 'Thinking...'}
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-[11px] leading-relaxed flex items-center justify-between gap-2"
              >
                <span className="flex-1">{errorMsg}</span>
                {failedAction && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    disabled={loading}
                    className="min-h-[28px] px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            <div ref={endRef} />
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#F0F2F5] border-t border-[#E4E7E4] px-4 py-2.5 shrink-0"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleAttachPhoto}
          className="hidden"
        />
        <input
          ref={documentInputRef}
          type="file"
          accept={DOCUMENT_FILE_INPUT_ACCEPT}
          onChange={handleAttachDocument}
          className="hidden"
        />

        {attachedImage && mode === 'chat' && (
          <div className="max-w-4xl mx-auto w-full mb-2 flex items-center gap-2 bg-white border border-[#DCE1E4] rounded-xl p-1.5">
            <img
              src={attachedImage}
              alt="Selected attachment"
              className="w-10 h-10 rounded-lg object-cover border border-black/10 shrink-0"
            />
            <span className="text-[11px] text-[#54656F] flex-1 truncate">
              Image attached — ask your question
            </span>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove image"
              className="w-7 h-7 rounded-lg text-[#54656F] hover:text-[#111B21] hover:bg-[#F0F2F5] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {attachedDocument && mode === 'chat' && (
          <div className="max-w-4xl mx-auto w-full mb-2">
            <DocumentAttachmentPreview
              file={attachedDocument}
              uploading={loading}
              onRemove={() => setAttachedDocument(null)}
            />
          </div>
        )}

        <div className="max-w-4xl mx-auto w-full flex items-center gap-1.5">
          {mode === 'chat' && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                aria-label="Attach photo to ask AI"
                title="Attach photo to ask AI"
                className="min-h-[38px] px-2.5 rounded-xl border border-[#D1D7DB] bg-white text-[#54656F] hover:text-[#111B21] hover:bg-[#F8F9FA] disabled:opacity-50 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => documentInputRef.current?.click()}
                disabled={loading}
                aria-label="Attach PDF or document to ask AI"
                title="Attach PDF or document (PDF up to 10 MB for AI reading)"
                className="min-h-[38px] px-2.5 rounded-xl border border-[#D1D7DB] bg-white text-red-600 hover:bg-[#F8F9FA] disabled:opacity-50 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <FileText className="w-4 h-4" />
              </button>
            </>
          )}
          <input
            type="text"
            maxLength={mode === 'chat' ? 2000 : 1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              mode === 'image'
                ? 'Describe the image you want to create (English or Sinhala)...'
                : 'Ask Janiru Tech Academy AI (or type /image ...)'
            }
            className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-[#D1D7DB] bg-white px-3 py-1.5 text-xs text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[var(--theme-primary)]"
          />
          <button
            type="submit"
            disabled={!canSubmit}
            aria-label={mode === 'image' ? 'Generate AI Image' : 'Ask AI Assistant'}
            className="min-h-[38px] px-3 rounded-xl bg-[var(--theme-primary)] text-white hover:bg-[var(--theme-primary-hover)] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            {mode === 'image' ? (
              <>
                <ImageIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Create</span>
              </>
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
