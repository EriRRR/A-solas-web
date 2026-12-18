import React, { useEffect, useState } from 'react';
import { ImagePlus, Loader2, Lock, Users, X } from 'lucide-react';
import {
  compressImageWithoutQualityLoss,
  formatBytes,
  type CompressedPhotoResult,
} from '../lib/imageCompression';
import { isSharedPhotoToken, stripPresetTokens } from '../lib/referenceMedia';
import { resolvePhotoSource } from '../services/coupleService';

interface AttachmentInputProps {
  photos: CompressedPhotoResult[];
  onChange: (next: CompressedPhotoResult[]) => void;
  maxPhotos?: number;
  allowShared?: boolean;
}

export const PhotoAttachmentInput: React.FC<AttachmentInputProps> = ({
  photos,
  onChange,
  maxPhotos = 4,
  allowShared = false,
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
        const result = await compressImageWithoutQualityLoss(file);
        compressed.push({ ...result, visibility: 'local' });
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

  const toggleVisibility = (fileName: string) => {
    onChange(
      photos.map((item) =>
        item.fileName === fileName
          ? { ...item, visibility: item.visibility === 'shared' ? 'local' : 'shared' }
          : item
      )
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[var(--as-muted)]">
          {allowShared
            ? 'Fotos adjuntas (elige en cada una si es local o compartida)'
            : 'Fotos privadas (se guardan solo en este dispositivo)'}
        </span>
        {photos.length < maxPhotos && (
          <label className="min-h-[38px] px-3 rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-medium text-[var(--as-text)] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap">
            {compressing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--as-gold)]" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5 text-[var(--as-gold)]" />
            )}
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
          {photos.map((p) => {
            const isShared = p.visibility === 'shared';
            return (
              <div
                key={p.fileName}
                className="relative rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] overflow-hidden flex flex-col"
              >
                <div className="relative">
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
                    className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {allowShared ? (
                  <button
                    type="button"
                    onClick={() => toggleVisibility(p.fileName)}
                    className={`min-h-[32px] px-2 py-1 text-[11px] font-medium flex items-center justify-center gap-1 border-t border-[var(--as-border)] transition-colors ${
                      isShared
                        ? 'bg-[var(--as-crimson-deep)]/40 text-[var(--as-gold)]'
                        : 'bg-[var(--as-card)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                    }`}
                  >
                    {isShared ? (
                      <>
                        <Users className="w-3 h-3 shrink-0" />
                        <span className="truncate">Compartida</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3 shrink-0" />
                        <span className="truncate">Solo aquí</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="px-1.5 py-1 text-[10px] font-mono-num text-[var(--as-muted)] truncate border-t border-[var(--as-border)]">
                    {formatBytes(p.originalBytes)} → {formatBytes(p.compressedBytes)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const LazyPhotoStrip: React.FC<{ fileNames?: string[]; coupleId?: string }> = ({
  fileNames,
  coupleId,
}) => {
  const [resolved, setResolved] = useState<Array<{ name: string; src: string; shared: boolean }>>([]);
  const realFiles = stripPresetTokens(fileNames);
  const filesKey = `${coupleId || 'local'}::${realFiles.join('|')}`;

  useEffect(() => {
    let active = true;
    if (realFiles.length === 0) {
      setResolved([]);
      return;
    }
    Promise.all(
      realFiles.map(async (name) => {
        const src = await resolvePhotoSource(name, coupleId);
        return src ? { name, src, shared: isSharedPhotoToken(name) } : null;
      })
    ).then((items) => {
      if (active) {
        setResolved(
          items.filter((i): i is { name: string; src: string; shared: boolean } => i !== null)
        );
      }
    });
    return () => {
      active = false;
    };
  }, [filesKey]);

  if (realFiles.length === 0) return null;

  const sharedCount = realFiles.filter(isSharedPhotoToken).length;
  const localOnlyCount = realFiles.length - sharedCount;

  return (
    <div className="space-y-1.5 pt-1">
      {resolved.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {resolved.map((img) => (
            <div key={img.name} className="relative shrink-0">
              <img
                src={img.src}
                alt={img.shared ? 'Foto compartida' : 'Foto local'}
                loading="lazy"
                decoding="async"
                className="w-20 h-16 rounded-lg object-cover border border-[var(--as-border)]"
              />
              <span className="block mt-0.5 text-[10px] text-[var(--as-subtle)] text-center">
                {img.shared ? 'Compartida' : 'Local'}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[var(--as-subtle)]">
          {localOnlyCount > 0 && sharedCount === 0
            ? `${localOnlyCount} ${localOnlyCount === 1 ? 'foto guardada solo en su dispositivo de origen' : 'fotos guardadas solo en su dispositivo de origen'}`
            : 'Cargando fotos adjuntas...'}
        </p>
      )}
    </div>
  );
};
