import { EMAIL_REGEX, MAX_IMAGE_BYTES, MAX_IMAGE_DIMENSION, PHONE_REGEX } from './constants';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_REGEX.test(raw.trim());
}

export function isValidPhone(raw: string): boolean {
  const trimmed = raw.trim();
  return !trimmed || PHONE_REGEX.test(trimmed);
}

export function normalizeDateValue(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '';
  const ymd = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymd) return ymd[1];
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return str;
}

export function getTodayInputDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(raw: string): string {
  const normalized = normalizeDateValue(raw);
  if (!normalized) return 'Unknown date';
  const parts = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dateObj = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(normalized);
  if (Number.isNaN(dateObj.getTime())) return normalized;
  return dateObj.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function timeAgo(iso: string): string {
  if (!iso) return 'Just now';
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  if (diffDay < 30) {
    const weeks = Math.floor(diffDay / 7);
    return `${weeks}w ago`;
  }
  return formatDisplayDate(iso);
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export interface EncodedPhotoBlob {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  sizeKB: number;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode image as JPEG.'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Resizes an image file on-device to JPEG under 300 KB.
 * Drawing to canvas also strips EXIF / GPS location metadata.
 */
export async function resizeImageToJpegBlob(file: File): Promise<EncodedPhotoBlob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load this image. Please try another photo.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not prepare image processor.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.85;
    let blob = await canvasToJpegBlob(canvas, quality);
    while (blob.size > MAX_IMAGE_BYTES && quality > 0.3) {
      quality = Math.max(0.3, Number((quality - 0.12).toFixed(2)));
      blob = await canvasToJpegBlob(canvas, quality);
    }

    if (blob.size > MAX_IMAGE_BYTES) {
      throw new Error('Photo is still over 300 KB after compression. Please use a simpler photo.');
    }

    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      width,
      height,
      sizeKB: Math.max(1, Math.round(blob.size / 1024)),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function captureVideoFrameToJpegBlob(
  video: HTMLVideoElement,
  mirror = false
): Promise<EncodedPhotoBlob> {
  const srcWidth = video.videoWidth;
  const srcHeight = video.videoHeight;
  if (!srcWidth || !srcHeight) {
    throw new Error('Camera feed is not ready yet. Please wait a second and try again.');
  }

  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare photo capture.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, width, height);

  let quality = 0.85;
  let blob = await canvasToJpegBlob(canvas, quality);
  while (blob.size > MAX_IMAGE_BYTES && quality > 0.3) {
    quality = Math.max(0.3, Number((quality - 0.12).toFixed(2)));
    blob = await canvasToJpegBlob(canvas, quality);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error('Photo is still over 300 KB after compression. Please retake.');
  }

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    width,
    height,
    sizeKB: Math.max(1, Math.round(blob.size / 1024)),
  };
}

export function buildPostUrl(id: string): string {
  return `${window.location.origin}/post/${encodeURIComponent(id)}`;
}

/**
 * WhatsApp share message with item name, place, and link only.
 */
export function buildWhatsAppShareUrl(itemName: string, place: string, postUrl: string): string {
  const text = `${itemName} — ${place}\n${postUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
