import { MAX_AUDIO_BYTES, MAX_AUDIO_DURATION_SEC } from '../types';

export interface AudioAttachmentDraft {
  blob: Blob;
  fileName: string;
  mimeType: string;
  previewUrl: string;
  durationSec: number;
  sourceType: 'recorded' | 'uploaded';
}

let activeAudioElement: HTMLAudioElement | null = null;

export function claimActiveAudioPlayback(audioEl: HTMLAudioElement): void {
  if (activeAudioElement && activeAudioElement !== audioEl) {
    try {
      activeAudioElement.pause();
    } catch {
      // Ignore pause errors on detached elements
    }
  }
  activeAudioElement = audioEl;
}

export function releaseActiveAudioPlayback(audioEl: HTMLAudioElement): void {
  if (activeAudioElement === audioEl) {
    activeAudioElement = null;
  }
}

export function pickSupportedRecordingMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    } catch {
      // Ignore unsupported probe
    }
  }
  return '';
}

export function extensionForAudioMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('ogg') || lower.includes('opus')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('aac')) return 'aac';
  if (lower.includes('flac')) return 'flac';
  return 'webm';
}

export function probeAudioDurationSeconds(objectUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    let settled = false;
    const cleanup = () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('error', onError);
      window.clearTimeout(timer);
      audio.src = '';
    };

    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(dur);
    };

    const onDurationChange = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        finish(audio.duration);
      }
    };

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        finish(audio.duration);
      } else if (audio.duration === Infinity) {
        // Some WebM blobs report Infinity until seeked
        try {
          audio.currentTime = 1e6;
        } catch {
          finish(0);
        }
      } else {
        finish(0);
      }
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Could not read audio file metadata. Please try another audio clip.'));
    };

    const timer = window.setTimeout(() => {
      finish(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0);
    }, 5000);

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('error', onError);
    audio.src = objectUrl;
  });
}

export async function validateAndPrepareAudioFile(file: File): Promise<AudioAttachmentDraft> {
  const hasAllowedExt = /\.(mp3|m4a|aac|wav|ogg|opus|webm|flac)$/i.test(file.name);
  if (!file.type.startsWith('audio/') && !hasAllowedExt) {
    throw new Error('Please choose a valid audio file (MP3, M4A, AAC, WAV, OGG, WebM, or FLAC).');
  }
  if (file.size === 0) {
    throw new Error('Selected audio file is empty.');
  }
  if (file.size > MAX_AUDIO_BYTES) {
    throw new Error('Audio file exceeds the 25 MB size limit for 2-minute voice notes.');
  }

  const previewUrl = URL.createObjectURL(file);
  try {
    const probed = await probeAudioDurationSeconds(previewUrl);
    if (probed > MAX_AUDIO_DURATION_SEC + 0.5) {
      URL.revokeObjectURL(previewUrl);
      throw new Error(
        `Audio clip is ${Math.ceil(probed)} seconds long. Maximum allowed length is 2 minutes (120 seconds).`
      );
    }

    return {
      blob: file,
      fileName: file.name,
      mimeType: file.type || 'audio/mpeg',
      previewUrl,
      durationSec: probed > 0 ? Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, Math.round(probed))) : 0,
      sourceType: 'uploaded',
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

export async function uploadAudioClip(
  draft: AudioAttachmentDraft,
  authToken?: string | null
): Promise<{ audioUrl: string; audioDurationSec?: number }> {
  const headers: Record<string, string> = {
    'Content-Type': draft.mimeType || 'application/octet-stream',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Audio-Filename': encodeURIComponent(draft.fileName),
  };
  if (draft.durationSec > 0) {
    headers['X-Audio-Duration'] = String(
      Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, Math.round(draft.durationSec)))
    );
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch('/api/media/audio', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: draft.blob,
  });

  const data = (await res.json().catch(() => ({}))) as {
    audioUrl?: string;
    durationSec?: number;
    error?: string;
  };

  if (!res.ok || !data.audioUrl) {
    const err = new Error(data.error || 'Failed to upload audio clip.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return {
    audioUrl: data.audioUrl,
    audioDurationSec: data.durationSec ?? (draft.durationSec > 0 ? draft.durationSec : undefined),
  };
}
