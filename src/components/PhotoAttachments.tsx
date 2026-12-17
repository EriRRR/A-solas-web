import React, { useEffect, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import {
  compressImageWithoutQualityLoss,
  formatBytes,
  loadCompressedPhotoLocally,
  type CompressedPhotoResult,
} from '../lib/imageCompression';
import { stripPresetTokens } from '../lib/referenceMedia';

interface AttachmentInputProps {
  photos: CompressedPhotoResult[];
  onChange: (next: CompressedPhotoResult[]) => void;
  maxPhotos?: number;
}

export const PhotoAttachmentInput: React.FC<AttachmentInputProps> = ({
  photos,
  onChange,
  maxPhotos = 4,
}) => {
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setCompressing(true);
    try {
      const remaining = Math.max(0, maxPhotos - photos.length);
      const selected = files.slice(0, remaining);
      const compressed: CompressedPhotoResult[] = [];
      for (const file of selected) {
        if (!file.type.startsWith('image/')) continue;
        compressed.push(await compressImageWithoutQualityLoss(file));
      }
      if (compressed.length > 0) {
        onChange([...photos, ...compressed]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos optimizar la foto.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[var(--as-muted)]">
          Fotos privadas (compresión automática sin pérdida visible)
        </span>
        {photos.length < maxPhotos && (
          <label className="min-h-[36px] px-3 rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-medium text-[var(--as-text)] flex items-center gap-1.5 cursor-pointer shrink-0">
            {compressing ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--as-gold)]" /> : <ImagePlus className="w-3.5 h-3.5 text-[var(--as-gold)]" />}
            <span>{compressing ? 'Optimizando...' : 'Adjuntar foto'}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={compressing}
              onChange={handleFiles}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {error && <p className="text-xs text-[var(--as-crimson-bright)]">{error}</p>}

      {photos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {photos.map((p) => (
            <div
              key={p.fileName}
              className="relative rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] overflow-hidden"
            >
              <img
                src={p.dataUrl}
                alt={p.fileName}
                loading="lazy"
                decoding="async"
                className="w-full h-20 object-cover"
              />
              <button
                type="button"
                onClick={() => onChange(photos.filter((item) => item.fileName !== p.fileName))}
                aria-label="Quitar foto"
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <div className="px-1.5 py-1 text-[10px] font-mono-num text-[var(--as-muted)] truncate">
                {formatBytes(p.originalBytes)} → {formatBytes(p.compressedBytes)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const LazyPhotoStrip: React.FC<{ fileNames?: string[] }> = ({ fileNames }) => {
  const [resolved, setResolved] = useState<Array<{ name: string; src: string }>>([]);
  const realFiles = stripPresetTokens(fileNames);
  const filesKey = realFiles.join('|');

  useEffect(() => {
    let active = true;
    if (realFiles.length === 0) {
      setResolved([]);
      return;
    }
    Promise.all(
      realFiles.map(async (name) => {
        const src = await loadCompressedPhotoLocally(name);
        return src ? { name, src } : null;
      })
    ).then((items) => {
      if (active) {
        setResolved(items.filter((i): i is { name: string; src: string } => i !== null));
      }
    });
    return () => {
      active = false;
    };
  }, [filesKey]);

  if (realFiles.length === 0) return null;

  return (
    <div className="space-y-1.5 pt-1">
      {resolved.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {resolved.map((img) => (
            <img
              key={img.name}
              src={img.src}
              alt="Recuerdo privado"
              loading="lazy"
              decoding="async"
              className="w-20 h-16 rounded-lg object-cover border border-[var(--as-border)] shrink-0"
            />
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[var(--as-subtle)]">
          {realFiles.length} {realFiles.length === 1 ? 'foto adjunta en el dispositivo origen' : 'fotos adjuntas en el dispositivo origen'}
        </p>
      )}
    </div>
  );
};
