function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 15000);
}

function triggerDirectAttachmentDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function mimeToImageExtension(mime: string): string {
  const normalized = mime.split(';')[0].trim().toLowerCase();
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/gif') return 'gif';
  return 'jpg';
}

function dataUriToBlob(dataUri: string): { blob: Blob; ext: string } | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUri.trim()
  );
  if (!match) return null;
  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {
    blob: new Blob([bytes], { type: mime }),
    ext: mimeToImageExtension(mime),
  };
}

export async function downloadCleanImage(
  src: string,
  authToken?: string | null,
  filePrefix = 'JaniruTechAcademy-photo'
): Promise<void> {
  const trimmed = src.trim();
  if (!trimmed) {
    throw new Error('No image available to download.');
  }

  const stamp = Date.now();

  if (trimmed.startsWith('data:image/')) {
    const converted = dataUriToBlob(trimmed);
    if (!converted) {
      throw new Error('Unsupported image format for download.');
    }
    triggerBlobDownload(converted.blob, `${filePrefix}-${stamp}.${converted.ext}`);
    return;
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('blob:')) {
    const res = await fetch(trimmed, { cache: 'no-store', credentials: 'include' });
    if (!res.ok) {
      throw new Error('Could not download image file.');
    }
    const blob = await res.blob();
    const ext = mimeToImageExtension(blob.type || 'image/jpeg');
    triggerBlobDownload(blob, `${filePrefix}-${stamp}.${ext}`);
    return;
  }

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const res = await fetch(`/api/media/proxy-download?url=${encodeURIComponent(trimmed)}`, {
      cache: 'no-store',
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Could not download external image.');
    }
    const blob = await res.blob();
    const ext = mimeToImageExtension(blob.type || 'image/jpeg');
    triggerBlobDownload(blob, `${filePrefix}-${stamp}.${ext}`);
    return;
  }

  throw new Error('Unsupported image source.');
}

export interface VideoInfo {
  exists: boolean;
  sizeBytes: number;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  browserPlayable: boolean;
  isShortPreview: boolean;
}

export type VideoDownloadResult = 'completed' | 'started' | 'cancelled';

export function formatVideoDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '';
  }
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatMediaBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function extractLocalVideoFilename(videoUrl: string): string | null {
  const pathPart = videoUrl.trim().split('?')[0].split('#')[0];
  const match = /^\/api\/media\/video\/([a-zA-Z0-9._-]+)$/.exec(pathPart);
  return match ? match[1] : null;
}

export async function fetchVideoInfo(
  videoUrl: string,
  authToken?: string | null,
  signal?: AbortSignal
): Promise<{ status: 'ok'; info: VideoInfo } | { status: 'missing' } | { status: 'error' }> {
  const filename = extractLocalVideoFilename(videoUrl);
  if (!filename) {
    return { status: 'error' };
  }
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  try {
    const res = await fetch(`/api/media/video-info/${encodeURIComponent(filename)}`, {
      method: 'GET',
      credentials: 'include',
      headers,
      signal,
    });
    if (res.status === 404) {
      return { status: 'missing' };
    }
    if (!res.ok) {
      return { status: 'error' };
    }
    const data = (await res.json()) as Partial<VideoInfo>;
    if (!data || data.exists !== true) {
      return { status: 'missing' };
    }
    return {
      status: 'ok',
      info: {
        exists: true,
        sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
        durationSec: typeof data.durationSec === 'number' ? data.durationSec : null,
        width: typeof data.width === 'number' ? data.width : null,
        height: typeof data.height === 'number' ? data.height : null,
        browserPlayable: data.browserPlayable !== false,
        isShortPreview: data.isShortPreview === true,
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'error' };
    }
    return { status: 'error' };
  }
}

const VIDEO_DOWNLOAD_CHUNK_BYTES = 2 * 1024 * 1024;
const MAX_IN_MEMORY_VIDEO_BYTES = 60 * 1024 * 1024; // Safe ceiling across phones & laptops
const MAX_DOWNLOAD_RETRIES = 6;

interface FileSystemWritableLike {
  write: (data: Uint8Array | Blob | ArrayBuffer) => Promise<void>;
  close: () => Promise<void>;
  abort?: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<FileSystemWritableLike>;
}

interface WindowWithSavePicker extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandleLike>;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Download cancelled', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Download cancelled', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseContentRangeStart(header: string | null): number | null {
  if (!header) return null;
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(header.trim());
  if (!match) return null;
  const start = Number(match[1]);
  return Number.isSafeInteger(start) && start >= 0 ? start : null;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

function isMissingError(err: unknown): boolean {
  return err instanceof Error && err.message.toLowerCase().includes('not found');
}

function retryDelayMs(attempt: number): number {
  return Math.min(5000, 500 * Math.pow(1.6, attempt));
}

async function probeVideoDownloadMeta(
  trimmedUrl: string,
  baseHeaders: Record<string, string>,
  signal?: AbortSignal
): Promise<{
  totalBytes: number;
  contentType: string;
  supportsRanges: boolean;
  etag: string | null;
}> {
  try {
    const headRes = await fetch(trimmedUrl, {
      method: 'HEAD',
      cache: 'no-store',
      credentials: 'include',
      headers: baseHeaders,
      signal,
    });
    if (headRes.status === 404) {
      throw new Error('Video file was not found on the server.');
    }
    if (headRes.ok) {
      const lenHeader = Number(headRes.headers.get('content-length'));
      const totalBytes = Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : 0;
      const headType = headRes.headers.get('content-type');
      const contentType = headType ? headType.split(';')[0].trim() : 'video/mp4';
      const supportsRanges = headRes.headers.get('accept-ranges')?.toLowerCase() === 'bytes';
      const rawEtag = headRes.headers.get('etag');
      const etag = rawEtag && !rawEtag.trim().startsWith('W/') ? rawEtag.trim() : null;
      return { totalBytes, contentType, supportsRanges, etag };
    }
  } catch (err) {
    if (isAbortError(err) || isMissingError(err)) {
      throw err;
    }
  }

  // Fallback probe via 1-byte Range GET in case a proxy strips HEAD metadata.
  try {
    const probeRes = await fetch(trimmedUrl, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
      headers: { ...baseHeaders, Range: 'bytes=0-0' },
      signal,
    });
    if (probeRes.status === 404) {
      throw new Error('Video file was not found on the server.');
    }
    if (probeRes.status === 206) {
      const cr = probeRes.headers.get('content-range') || '';
      const totalMatch = /\/(\d+)$/.exec(cr.trim());
      const totalBytes = totalMatch ? Number(totalMatch[1]) : 0;
      const contentType = probeRes.headers.get('content-type')?.split(';')[0].trim() || 'video/mp4';
      const rawEtag = probeRes.headers.get('etag');
      const etag = rawEtag && !rawEtag.trim().startsWith('W/') ? rawEtag.trim() : null;
      await probeRes.body?.cancel().catch(() => {});
      return {
        totalBytes: Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : 0,
        contentType,
        supportsRanges: true,
        etag,
      };
    }
    if (probeRes.ok) {
      const lenHeader = Number(probeRes.headers.get('content-length'));
      const totalBytes = Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : 0;
      const contentType = probeRes.headers.get('content-type')?.split(';')[0].trim() || 'video/mp4';
      const supportsRanges = probeRes.headers.get('accept-ranges')?.toLowerCase() === 'bytes';
      await probeRes.body?.cancel().catch(() => {});
      return { totalBytes, contentType, supportsRanges, etag: null };
    }
  } catch (err) {
    if (isAbortError(err) || isMissingError(err)) {
      throw err;
    }
  }

  return { totalBytes: 0, contentType: 'video/mp4', supportsRanges: false, etag: null };
}

async function fetchRangeChunkWithResume(
  trimmedUrl: string,
  offset: number,
  end: number,
  baseHeaders: Record<string, string>,
  etag: string | null,
  signal?: AbortSignal
): Promise<
  | { kind: 'partial'; bytes: Uint8Array; etag: string | null }
  | { kind: 'full'; res: Response }
  | { kind: 'failed'; error: Error }
> {
  let lastError: Error = new Error('Video download interrupted.');
  for (let attempt = 0; attempt < MAX_DOWNLOAD_RETRIES; attempt += 1) {
    if (signal?.aborted) {
      throw new DOMException('Download cancelled', 'AbortError');
    }
    try {
      const headers: Record<string, string> = {
        ...baseHeaders,
        Range: `bytes=${offset}-${end}`,
      };
      if (etag) {
        headers['If-Range'] = etag;
      }
      const chunkRes = await fetch(trimmedUrl, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
        headers,
        signal,
      });

      if (chunkRes.status === 404) {
        throw new Error('Video file was not found on the server.');
      }
      if (chunkRes.status === 416) {
        throw new Error('Video range mismatch. Please retry download.');
      }
      if (chunkRes.status === 200) {
        return { kind: 'full', res: chunkRes };
      }
      if (chunkRes.status !== 206) {
        throw new Error(`Video download failed (HTTP ${chunkRes.status}).`);
      }

      const rangeStart = parseContentRangeStart(chunkRes.headers.get('content-range'));
      if (rangeStart !== null && rangeStart !== offset) {
        throw new Error('Server returned an unexpected video byte offset.');
      }

      const rawEtag = chunkRes.headers.get('etag');
      const nextEtag = rawEtag && !rawEtag.trim().startsWith('W/') ? rawEtag.trim() : etag;
      const buf = new Uint8Array(await chunkRes.arrayBuffer());
      if (buf.byteLength === 0) {
        throw new Error('Received empty video chunk.');
      }
      return { kind: 'partial', bytes: buf, etag: nextEtag };
    } catch (err) {
      if (isAbortError(err) || isMissingError(err)) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error('Video download interrupted.');
      if (attempt + 1 < MAX_DOWNLOAD_RETRIES) {
        await waitMs(retryDelayMs(attempt), signal);
      }
    }
  }
  return { kind: 'failed', error: lastError };
}

async function tryDirectToDiskResumableDownload(
  trimmedUrl: string,
  cleanName: string,
  totalBytes: number,
  contentType: string,
  etag: string | null,
  baseHeaders: Record<string, string>,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<'completed' | 'cancelled' | 'unsupported'> {
  const picker = (window as WindowWithSavePicker).showSaveFilePicker;
  if (typeof picker !== 'function') {
    return 'unsupported';
  }
  // Cross-origin or sandboxed preview iframes commonly block File System Access API.
  if (window.self !== window.top) {
    return 'unsupported';
  }

  let handle: FileSystemFileHandleLike;
  try {
    handle = await picker({
      suggestedName: cleanName,
      types: [
        {
          description: 'Video file',
          accept: { [contentType || 'video/mp4']: ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.ogv'] },
        },
      ],
    });
  } catch (err) {
    if (isAbortError(err)) {
      return 'cancelled';
    }
    return 'unsupported';
  }

  const writable = await handle.createWritable();
  let offset = 0;
  let activeEtag = etag;
  onProgress?.(0);

  try {
    while (offset < totalBytes) {
      const end = Math.min(totalBytes - 1, offset + VIDEO_DOWNLOAD_CHUNK_BYTES - 1);
      const chunkResult = await fetchRangeChunkWithResume(
        trimmedUrl,
        offset,
        end,
        baseHeaders,
        activeEtag,
        signal
      );

      if (chunkResult.kind === 'failed') {
        throw chunkResult.error;
      }

      if (chunkResult.kind === 'full') {
        if (offset > 0) {
          throw new Error('Video changed on the server while downloading. Please try again.');
        }
        const reader = chunkResult.res.body?.getReader();
        if (reader) {
          let loaded = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              await writable.write(value);
              loaded += value.byteLength;
              onProgress?.(Math.min(99, Math.round((loaded / totalBytes) * 100)));
            }
          }
        } else {
          const blob = await chunkResult.res.blob();
          await writable.write(blob);
        }
        offset = totalBytes;
        break;
      }

      activeEtag = chunkResult.etag;
      await writable.write(chunkResult.bytes);
      offset += chunkResult.bytes.byteLength;
      onProgress?.(Math.min(99, Math.round((offset / totalBytes) * 100)));
    }

    await writable.close();
    onProgress?.(100);
    return 'completed';
  } catch (err) {
    await writable.abort?.().catch(() => {});
    if (isAbortError(err)) {
      return 'cancelled';
    }
    throw err;
  }
}

async function tryInMemoryResumableRangeDownload(
  trimmedUrl: string,
  cleanName: string,
  totalBytes: number,
  contentType: string,
  etag: string | null,
  baseHeaders: Record<string, string>,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<boolean> {
  onProgress?.(0);
  const parts: BlobPart[] = [];
  let offset = 0;
  let activeEtag = etag;

  while (offset < totalBytes) {
    const end = Math.min(totalBytes - 1, offset + VIDEO_DOWNLOAD_CHUNK_BYTES - 1);
    const chunkResult = await fetchRangeChunkWithResume(
      trimmedUrl,
      offset,
      end,
      baseHeaders,
      activeEtag,
      signal
    );

    if (chunkResult.kind === 'failed') {
      return false;
    }

    if (chunkResult.kind === 'full') {
      if (offset > 0) {
        // File changed mid-download; restart safely from full response if small enough.
        const fullBlob = await chunkResult.res.blob();
        onProgress?.(100);
        triggerBlobDownload(fullBlob, cleanName);
        return true;
      }
      const fullBlob = await chunkResult.res.blob();
      onProgress?.(100);
      triggerBlobDownload(fullBlob, cleanName);
      return true;
    }

    activeEtag = chunkResult.etag;
    parts.push(chunkResult.bytes as BlobPart);
    offset += chunkResult.bytes.byteLength;
    onProgress?.(Math.min(99, Math.round((offset / totalBytes) * 100)));
  }

  const finalBlob = new Blob(parts, { type: contentType });
  onProgress?.(100);
  triggerBlobDownload(finalBlob, cleanName);
  return true;
}

export async function downloadVideoMedia(
  videoUrl: string,
  authToken?: string | null,
  onProgress?: (percent: number) => void,
  filePrefix = 'JaniruTechAcademy-video',
  signal?: AbortSignal
): Promise<VideoDownloadResult> {
  const trimmed = videoUrl.trim();
  if (!trimmed) {
    throw new Error('No video available to download.');
  }

  const separator = trimmed.includes('?') ? '&' : '?';
  const downloadHref = `${trimmed}${separator}download=1`;

  const pathPart = trimmed.split('?')[0];
  const rawName = pathPart.split('/').pop() || '';
  const cleanName = /^[a-zA-Z0-9._-]+$/.test(rawName)
    ? `JaniruTechAcademy-${rawName}`
    : `${filePrefix}-${Date.now()}.mp4`;

  const baseHeaders: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (authToken) {
    baseHeaders.Authorization = `Bearer ${authToken}`;
  }

  const { totalBytes, contentType, supportsRanges, etag } = await probeVideoDownloadMeta(
    trimmed,
    baseHeaders,
    signal
  );

  // Desktop Chromium/Edge direct-to-disk streaming for large files (zero RAM bloat + exact byte-offset resume).
  if (totalBytes > MAX_IN_MEMORY_VIDEO_BYTES && supportsRanges) {
    const diskOutcome = await tryDirectToDiskResumableDownload(
      trimmed,
      cleanName,
      totalBytes,
      contentType,
      etag,
      baseHeaders,
      onProgress,
      signal
    );
    if (diskOutcome === 'completed' || diskOutcome === 'cancelled') {
      return diskOutcome;
    }
  }

  // Mobile & desktop safe in-memory resumable byte-range download for videos <= 60 MB.
  if (totalBytes > 0 && totalBytes <= MAX_IN_MEMORY_VIDEO_BYTES && supportsRanges) {
    try {
      const ok = await tryInMemoryResumableRangeDownload(
        trimmed,
        cleanName,
        totalBytes,
        contentType,
        etag,
        baseHeaders,
        onProgress,
        signal
      );
      if (ok) return 'completed';
    } catch (err) {
      if (isAbortError(err)) return 'cancelled';
      if (isMissingError(err)) throw err;
    }
  }

  // Reliable resumable native browser download (server emits ETag, Last-Modified, If-Range, Accept-Ranges, private no-cache).
  triggerDirectAttachmentDownload(downloadHref, cleanName);
  return 'started';
}
