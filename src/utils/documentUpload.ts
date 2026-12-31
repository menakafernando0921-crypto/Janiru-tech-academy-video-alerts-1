import { MAX_DOCUMENT_BYTES } from '../types';

export const DOCUMENT_FILE_INPUT_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.zip,.odt,.ods,.odp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv,application/rtf,application/zip';

export const ALLOWED_DOCUMENT_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'rtf',
  'zip',
  'odt',
  'ods',
  'odp',
]);

export interface UploadedDocumentMeta {
  documentUrl: string;
  documentName: string;
  documentSize: number;
  documentMime: string;
}

export function isValidBroadcastDocumentUrl(url?: string): boolean {
  if (!url) return false;
  return /^\/api\/media\/document\/doc-[a-zA-Z0-9-]{8,64}\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv|rtf|zip|odt|ods|odp)$/.test(
    url
  );
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

export function getDocumentExtension(fileName?: string, url?: string): string {
  const source = (fileName || url || '').trim();
  const clean = source.split('?')[0];
  const lastDot = clean.lastIndexOf('.');
  if (lastDot < 0 || lastDot === clean.length - 1) return 'file';
  return clean.slice(lastDot + 1).toLowerCase().slice(0, 8);
}

export function isPdfDocument(fileName?: string, url?: string, mime?: string): boolean {
  if (mime?.toLowerCase().includes('pdf')) return true;
  return getDocumentExtension(fileName, url) === 'pdf';
}

export function getDocumentBadgeStyle(ext: string): {
  label: string;
  bgClass: string;
  textClass: string;
} {
  switch (ext.toLowerCase()) {
    case 'pdf':
      return { label: 'PDF', bgClass: 'bg-red-100', textClass: 'text-red-700' };
    case 'doc':
    case 'docx':
    case 'odt':
    case 'rtf':
      return { label: ext.toUpperCase(), bgClass: 'bg-blue-100', textClass: 'text-blue-700' };
    case 'xls':
    case 'xlsx':
    case 'csv':
    case 'ods':
      return { label: ext.toUpperCase(), bgClass: 'bg-emerald-100', textClass: 'text-emerald-700' };
    case 'ppt':
    case 'pptx':
    case 'odp':
      return { label: ext.toUpperCase(), bgClass: 'bg-amber-100', textClass: 'text-amber-800' };
    case 'zip':
      return { label: 'ZIP', bgClass: 'bg-violet-100', textClass: 'text-violet-700' };
    case 'txt':
      return { label: 'TXT', bgClass: 'bg-slate-200', textClass: 'text-slate-700' };
    default:
      return { label: 'DOC', bgClass: 'bg-[#E4E7EB]', textClass: 'text-[#3B4A54]' };
  }
}

export function validateDocumentFile(file: File): string | null {
  if (!file) return 'Please select a document file.';
  if (file.size <= 0) return 'Selected document file is empty.';
  if (file.size > MAX_DOCUMENT_BYTES) {
    return 'Document exceeds the 50 MB size limit.';
  }
  const ext = getDocumentExtension(file.name);
  if (!ALLOWED_DOCUMENT_EXTENSIONS.has(ext)) {
    return 'Unsupported file type. Allowed: PDF, Word, Excel, PowerPoint, TXT, CSV, RTF, ODF, or ZIP.';
  }
  return null;
}

export async function uploadDocumentFile(
  file: File,
  authToken?: string | null
): Promise<UploadedDocumentMeta> {
  const validationError = validateDocumentFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const headers: Record<string, string> = {
    'Content-Type': file.type || 'application/octet-stream',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Document-Filename': encodeURIComponent(file.name),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch('/api/media/document', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: file,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<UploadedDocumentMeta> & {
    error?: string;
  };
  if (!res.ok || !data.documentUrl) {
    const err = new Error(data.error || 'Failed to upload document.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return {
    documentUrl: data.documentUrl,
    documentName: data.documentName || file.name,
    documentSize: data.documentSize ?? file.size,
    documentMime: data.documentMime || file.type || 'application/octet-stream',
  };
}

export async function downloadDocumentMedia(
  documentUrl: string,
  documentName?: string,
  authToken?: string | null
): Promise<void> {
  const trimmed = documentUrl.trim();
  if (!isValidBroadcastDocumentUrl(trimmed)) {
    throw new Error('Invalid document link.');
  }

  const separator = trimmed.includes('?') ? '&' : '?';
  const downloadHref = `${trimmed}${separator}download=1&name=${encodeURIComponent(documentName || '')}`;

  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(downloadHref, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers,
  });

  if (res.status === 404) {
    throw new Error('Document file was not found on the server.');
  }
  if (!res.ok) {
    throw new Error('Could not download document file.');
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const safeName =
    (documentName || trimmed.split('/').pop() || 'document')
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, '_')
      .trim()
      .slice(0, 120) || 'document';

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = safeName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 10000);
}
