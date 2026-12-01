import { ImageCompressionMeta } from '../types/service';

export interface CompressedImageResult {
  compressedFile: File;
  dataUrlPreview: string;
  meta: ImageCompressionMeta;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพที่อัปโหลดได้'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถแปลงไฟล์ภาพได้'));
      }
    };
    reader.onerror = () => reject(new Error('เกิดข้อผิดพลาดในการอ่านข้อมูลภาพ'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses an uploaded image file to the smallest practical WebP/JPEG payload
 * (max dimension 900px, progressive quality reduction targeting <= 85KB)
 * to conserve Supabase Storage space and mobile bandwidth.
 */
export async function compressImageFile(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาอัปโหลดเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP)');
  }

  const img = await loadImageElement(file);
  const maxDimension = 900;
  let targetWidth = img.naturalWidth || img.width;
  let targetHeight = img.naturalHeight || img.height;

  if (targetWidth > maxDimension || targetHeight > maxDimension) {
    if (targetWidth >= targetHeight) {
      targetHeight = Math.round((targetHeight * maxDimension) / targetWidth);
      targetWidth = maxDimension;
    } else {
      targetWidth = Math.round((targetWidth * maxDimension) / targetHeight);
      targetHeight = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, targetWidth);
  canvas.height = Math.max(1, targetHeight);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการบีบอัดภาพด้วย Canvas');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Prefer WebP for minimal file size; fall back to JPEG if WebP encoding isn't supported
  let mimeType = 'image/webp';
  let bestBlob = await canvasToBlob(canvas, mimeType, 0.65);

  if (!bestBlob || bestBlob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    bestBlob = await canvasToBlob(canvas, mimeType, 0.68);
  }

  if (!bestBlob) {
    throw new Error('การบีบอัดไฟล์รูปภาพล้มเหลว');
  }

  // Iteratively reduce quality if file is still larger than 85 KB
  let quality = 0.55;
  while (bestBlob.size > 85 * 1024 && quality >= 0.35) {
    const candidate = await canvasToBlob(canvas, mimeType, quality);
    if (candidate && candidate.size < bestBlob.size) {
      bestBlob = candidate;
    }
    quality -= 0.1;
  }

  const extension = mimeType === 'image/webp' ? 'webp' : 'jpg';
  const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const compressedFile = new File([bestBlob], `${baseName || 'repair'}_${Date.now()}.${extension}`, {
    type: mimeType,
  });

  const dataUrlPreview = await blobToDataUrl(bestBlob);
  const originalBytes = file.size;
  const compressedBytes = compressedFile.size;
  const savingsPercent =
    originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)) : 0;

  return {
    compressedFile,
    dataUrlPreview,
    meta: {
      originalBytes,
      compressedBytes,
      savingsPercent,
      width: canvas.width,
      height: canvas.height,
      mimeType,
    },
  };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
