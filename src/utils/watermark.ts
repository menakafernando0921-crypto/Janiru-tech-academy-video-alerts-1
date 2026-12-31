export const WATERMARK_TEXT = 'Janiru Tech Academy';

export function drawSubtleWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string = WATERMARK_TEXT
): void {
  const safeText = (label || WATERMARK_TEXT).trim() || WATERMARK_TEXT;
  const baseFontSize = Math.max(9, Math.round(Math.min(width, height) * 0.014));
  const paddingX = Math.max(12, Math.round(width * 0.018));
  const paddingY = Math.max(10, Math.round(height * 0.016));

  ctx.save();
  let fontSize = baseFontSize;
  ctx.font = `500 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  const maxAllowedWidth = Math.max(40, width - paddingX * 2);
  const measuredWidth = ctx.measureText(safeText).width;
  if (measuredWidth > maxAllowedWidth) {
    fontSize = Math.max(8, Math.floor((fontSize * maxAllowedWidth) / measuredWidth));
    ctx.font = `500 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetX = 0.75;
  ctx.shadowOffsetY = 0.75;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.fillText(safeText, width - paddingX, height - paddingY);
  ctx.restore();
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode generated image.'));
    img.src = src;
  });
}

export async function applySubtleWatermarkToDataUrl(dataUrl: string): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const width = img.naturalWidth || 1024;
  const height = img.naturalHeight || 1024;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  ctx.drawImage(img, 0, 0, width, height);
  drawSubtleWatermark(ctx, width, height);
  return canvas.toDataURL('image/png');
}

export async function renderSvgWithSubtleWatermark(
  svgMarkup: string,
  width: number,
  height: number
): Promise<string> {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    drawSubtleWatermark(ctx, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
