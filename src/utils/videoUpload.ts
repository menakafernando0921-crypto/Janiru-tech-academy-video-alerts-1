import { VIDEO_UPLOAD_CHUNK_BYTES, type ChannelAppearance } from '../types';

export interface VideoUploadResult {
  videoUrl?: string;
  appearance?: ChannelAppearance;
}

const MIN_CHUNK_BYTES = 128 * 1024;
const MAX_CHUNK_RETRIES = 4;

async function readErrorPayload(
  res: Response,
  fallback: string
): Promise<{ message: string; parsed: Record<string, unknown> }> {
  try {
    const raw = await res.text();
    if (!raw) {
      return { message: `${fallback} (HTTP ${res.status})`, parsed: {} };
    }
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const msg = typeof parsed.error === 'string' && parsed.error.trim() ? parsed.error : '';
      return { message: msg || `${fallback} (HTTP ${res.status})`, parsed };
    } catch {
      const plain = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
      return {
        message: plain ? `${fallback} (HTTP ${res.status}: ${plain})` : `${fallback} (HTTP ${res.status})`,
        parsed: {},
      };
    }
  } catch {
    return { message: `${fallback} (HTTP ${res.status})`, parsed: {} };
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function uploadVideoFileChunked(
  file: File,
  target: 'broadcast' | 'wallpaper' | 'chat',
  authToken?: string | null,
  onProgress?: (percent: number) => void
): Promise<VideoUploadResult> {
  if (!file || file.size <= 0) {
    throw new Error('Selected video file is empty.');
  }

  const buildHeaders = (extra?: Record<string, string>) => {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
      ...(extra || {}),
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  };

  const initRes = await fetch('/api/media/video/init', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      target,
      contentType: file.type || 'application/octet-stream',
      fileName: file.name,
      totalBytes: file.size,
    }),
  });

  if (!initRes.ok) {
    const { message } = await readErrorPayload(initRes, 'Could not initialize video upload.');
    const err = new Error(message) as Error & { status?: number };
    err.status = initRes.status;
    throw err;
  }

  const initData = (await initRes.json().catch(() => ({}))) as {
    uploadId?: string;
    error?: string;
  };
  if (!initData.uploadId) {
    throw new Error(initData.error || 'Could not initialize video upload.');
  }

  const totalBytes = file.size;
  let offset = 0;
  let activeChunkBytes = VIDEO_UPLOAD_CHUNK_BYTES;
  onProgress?.(0);

  while (offset < totalBytes) {
    let chunkUploaded = false;
    let lastErr: (Error & { status?: number }) | null = null;

    for (let attempt = 0; attempt < MAX_CHUNK_RETRIES; attempt += 1) {
      const end = Math.min(totalBytes, offset + activeChunkBytes);
      const chunk = file.slice(offset, end);

      try {
        const chunkRes = await fetch(
          `/api/media/video/chunk/${encodeURIComponent(initData.uploadId)}`,
          {
            method: 'POST',
            credentials: 'include',
            headers: buildHeaders({
              'Content-Type': 'application/octet-stream',
              'X-Chunk-Offset': String(offset),
            }),
            body: chunk,
          }
        );

        if (chunkRes.ok) {
          await chunkRes.json().catch(() => ({}));
          offset = end;
          const pct = Math.min(99, Math.round((offset / totalBytes) * 100));
          onProgress?.(pct);
          chunkUploaded = true;
          break;
        }

        const { message } = await readErrorPayload(chunkRes, 'Video upload interrupted.');
        const err = new Error(message) as Error & { status?: number };
        err.status = chunkRes.status;
        lastErr = err;

        if (chunkRes.status === 413 && activeChunkBytes > MIN_CHUNK_BYTES && attempt + 1 < MAX_CHUNK_RETRIES) {
          activeChunkBytes = Math.max(MIN_CHUNK_BYTES, Math.floor(activeChunkBytes / 2));
          continue;
        }

        if (
          [408, 429, 500, 502, 503, 504].includes(chunkRes.status) &&
          attempt + 1 < MAX_CHUNK_RETRIES
        ) {
          await waitMs((attempt + 1) * 450);
          continue;
        }

        throw err;
      } catch (caught) {
        if (caught && typeof caught === 'object' && 'status' in caught) {
          throw caught;
        }
        lastErr =
          caught instanceof Error
            ? (caught as Error & { status?: number })
            : new Error('Network error during video upload.');
        if (attempt + 1 < MAX_CHUNK_RETRIES) {
          await waitMs((attempt + 1) * 500);
          continue;
        }
      }
    }

    if (!chunkUploaded) {
      throw lastErr || new Error('Video upload interrupted.');
    }
  }

  const completeRes = await fetch(
    `/api/media/video/complete/${encodeURIComponent(initData.uploadId)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(),
    }
  );

  if (!completeRes.ok) {
    const { message } = await readErrorPayload(completeRes, 'Failed to finalize uploaded video.');
    const err = new Error(message) as Error & { status?: number };
    err.status = completeRes.status;
    throw err;
  }

  const completeData = (await completeRes.json().catch(() => ({}))) as VideoUploadResult & {
    error?: string;
  };
  onProgress?.(100);
  return completeData;
}
