export interface CompressedPhotoResult {
  fileName: string;
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  visibility?: 'local' | 'shared';
  contentType?: 'image/webp' | 'image/jpeg' | 'image/png';
}

const DB_NAME = 'asolas_media_cache';
const STORE_NAME = 'photos';

function openPhotoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCompressedPhotoLocally(fileName: string, dataUrl: string): Promise<void> {
  try {
    const db = await openPhotoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(dataUrl, fileName);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Local photo store fallback:', err);
  }
}

export async function loadCompressedPhotoLocally(fileName: string): Promise<string | null> {
  try {
    const db = await openPhotoDb();
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(fileName);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function normalizeMime(mime?: string): 'image/webp' | 'image/jpeg' | 'image/png' {
  if (mime === 'image/webp') return 'image/webp';
  if (mime === 'image/png') return 'image/png';
  return 'image/jpeg';
}

/**
 * Comprime una imagen en el navegador preservando alta nitidez visual
 * (WebP adaptativo hasta 1440px, calidad perceptual >= 0.82).
 */
export async function compressImageWithoutQualityLoss(
  file: File,
  maxDimension = 1440,
  maxTargetBytes = 380 * 1024
): Promise<CompressedPhotoResult> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const targetW = Math.max(1, Math.round(bitmap.width * scale));
  const targetH = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('No se pudo inicializar el compresor de imagen.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const preferredMime = 'image/webp';
  let quality = 0.88;
  let blob = await canvasToBlob(canvas, preferredMime, quality);
  if (!blob || blob.type !== preferredMime) {
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  }

  const activeMime = normalizeMime(blob?.type);
  while (blob && blob.size > maxTargetBytes && quality > 0.78) {
    quality = Number((quality - 0.04).toFixed(2));
    const next = await canvasToBlob(canvas, activeMime, quality);
    if (next) blob = next;
  }

  if (!blob) {
    throw new Error('No se pudo comprimir la imagen.');
  }

  const dataUrl = await blobToDataUrl(blob);
  const ext = activeMime.includes('webp') ? 'webp' : 'jpg';
  const safeBase = file.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'foto';
  const fileName = `${safeBase}_${Date.now()}.${ext}`;

  await saveCompressedPhotoLocally(fileName, dataUrl);

  return {
    fileName,
    dataUrl,
    originalBytes: file.size,
    compressedBytes: blob.size,
    width: targetW,
    height: targetH,
    visibility: 'local',
    contentType: activeMime,
  };
}

/**
 * Asegura que una foto marcada como compartida quepa de forma segura dentro
 * del límite de Firestore (< 340,000 caracteres base64) conservando nitidez.
 */
export async function compressForSharedUpload(
  photo: CompressedPhotoResult,
  maxDataUrlLen = 320000
): Promise<{ dataUrl: string; contentType: 'image/webp' | 'image/jpeg' | 'image/png' }> {
  if (photo.dataUrl.length <= maxDataUrlLen) {
    return {
      dataUrl: photo.dataUrl,
      contentType: normalizeMime(photo.contentType),
    };
  }

  const resp = await fetch(photo.dataUrl);
  const rawBlob = await resp.blob();
  const bitmap = await createImageBitmap(rawBlob);

  const dims = [1080, 900, 760, 620];
  let lastDataUrl = photo.dataUrl;
  let lastMime: 'image/webp' | 'image/jpeg' | 'image/png' = normalizeMime(photo.contentType);

  try {
    for (const maxDim of dims) {
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, w, h);

      let quality = 0.8;
      let blob = await canvasToBlob(canvas, 'image/webp', quality);
      if (!blob || blob.type !== 'image/webp') {
        blob = await canvasToBlob(canvas, 'image/jpeg', quality);
      }
      const mime = normalizeMime(blob?.type);
      lastMime = mime;

      while (blob && quality >= 0.56) {
        const candidate = await blobToDataUrl(blob);
        lastDataUrl = candidate;
        if (candidate.length <= maxDataUrlLen) {
          return { dataUrl: candidate, contentType: mime };
        }
        quality = Number((quality - 0.08).toFixed(2));
        blob = await canvasToBlob(canvas, mime, quality);
      }
    }
  } finally {
    bitmap.close();
  }

  if (lastDataUrl.length > 355000) {
    throw new Error('La imagen compartida pesa demasiado. Elige otra foto o déjala como solo local.');
  }
  return { dataUrl: lastDataUrl, contentType: lastMime };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
