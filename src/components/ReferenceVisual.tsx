import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import type { CompressedPhotoResult } from '../lib/imageCompression';
import {
  REFERENCE_PRESETS,
  REF_PRESET_PREFIX,
  isSharedPhotoToken,
  pickNextPresetKey,
  resolveReferenceVisual,
  stripPresetTokens,
} from '../lib/referenceMedia';
import { resolvePhotoSource } from '../services/coupleService';

interface BannerProps {
  title: string;
  details?: string;
  category?: string;
  photoFileNames?: string[];
  coupleId?: string;
  className?: string;
  onReload?: () => void;
  reloading?: boolean;
}

export const ReferenceBanner: React.FC<BannerProps> = ({
  title,
  details,
  category,
  photoFileNames,
  coupleId,
  className = '',
  onReload,
  reloading = false,
}) => {
  const realFiles = stripPresetTokens(photoFileNames);
  const firstFile = realFiles[0];
  const firstIsShared = isSharedPhotoToken(firstFile);
  const [localSrc, setLocalSrc] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setImgFailed(false);
    if (!firstFile) {
      setLocalSrc(null);
      return;
    }
    resolvePhotoSource(firstFile, coupleId).then((src) => {
      if (active) setLocalSrc(src);
    });
    return () => {
      active = false;
    };
  }, [firstFile, coupleId]);

  const resolved = resolveReferenceVisual({
    title,
    details,
    category,
    photoFileNames,
  });

  const activeSrc = localSrc || (!imgFailed ? resolved.imageSrc : null);
  const captionLabel = localSrc
    ? firstIsShared
      ? 'Foto compartida'
      : 'Foto local'
    : resolved.matchedBy === 'preset'
      ? resolved.label
      : `Ref · ${resolved.label}`;

  return (
    <div
      className={`relative w-full aspect-[16/9] overflow-hidden rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] ${className}`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={localSrc ? `Foto adjunta para ${title}` : resolved.imageAlt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#26070D] via-[#17141B] to-[#0A090B] p-4 text-center">
          <Sparkles className="w-5 h-5 text-[var(--as-gold)]" />
          <span className="text-[11px] text-[var(--as-muted)]">{resolved.label}</span>
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
      />
      {onReload && !localSrc && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onReload();
          }}
          disabled={reloading}
          aria-label="Recargar imagen de referencia"
          title="Recargar para generar otra imagen"
          className="absolute top-2 right-2 min-h-[32px] px-2.5 rounded-lg border border-white/20 bg-black/55 hover:bg-black/75 backdrop-blur-sm text-[11px] font-medium text-white flex items-center gap-1.5 transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[var(--as-gold)] ${reloading ? 'animate-spin' : ''}`} />
          <span>Recargar</span>
        </button>
      )}
      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] text-white/90">
        <span className="truncate font-medium">{captionLabel}</span>
      </div>
    </div>
  );
};

interface PickerProps {
  title: string;
  details?: string;
  category?: string;
  coupleId?: string;
  selectedPresetKey: string | null;
  onSelectPresetKey: (nextKey: string | null) => void;
  existingPhotoNames?: string[];
  newPhotos?: CompressedPhotoResult[];
}

export const ReferenceVisualPicker: React.FC<PickerProps> = ({
  title,
  details,
  category,
  coupleId,
  selectedPresetKey,
  onSelectPresetKey,
  existingPhotoNames = [],
  newPhotos = [],
}) => {
  const realExisting = stripPresetTokens(existingPhotoNames);
  const firstExisting = realExisting[0];
  const [existingPreviewSrc, setExistingPreviewSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (newPhotos.length > 0 || !firstExisting) {
      setExistingPreviewSrc(null);
      return;
    }
    resolvePhotoSource(firstExisting, coupleId).then((src) => {
      if (active) setExistingPreviewSrc(src);
    });
    return () => {
      active = false;
    };
  }, [firstExisting, coupleId, newPhotos.length]);

  const uploadedPreviewSrc = newPhotos[0]?.dataUrl || existingPreviewSrc;

  const resolved = resolveReferenceVisual({
    title,
    details,
    category,
    photoFileNames: selectedPresetKey ? [`${REF_PRESET_PREFIX}${selectedPresetKey}`] : [],
  });

  const previewSrc = uploadedPreviewSrc || resolved.imageSrc;

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)]/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Wand2 className="w-3.5 h-3.5 text-[var(--as-gold)] shrink-0" />
          <span className="text-xs font-medium text-[var(--as-text)] truncate">
            Imagen de referencia
          </span>
        </div>
        {!uploadedPreviewSrc && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectPresetKey(pickNextPresetKey(resolved.presetKey))}
              aria-label="Recargar imagen de referencia"
              className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium border border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-gold)] hover:border-[var(--as-gold)] flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Recargar</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectPresetKey(null)}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                selectedPresetKey === null
                  ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                  : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
              }`}
            >
              Auto
            </button>
          </div>
        )}
      </div>

      <div className="relative w-full aspect-[16/9] overflow-hidden rounded-xl border border-[var(--as-border)] bg-[var(--as-bg)]">
        <img
          src={previewSrc}
          alt={uploadedPreviewSrc ? 'Vista previa de foto adjunta' : resolved.imageAlt}
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent"
        />
        <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 space-y-0.5 text-left">
          <p className="text-[11px] font-semibold text-[var(--as-gold)] truncate">
            {uploadedPreviewSrc
              ? 'Usando foto adjunta propia'
              : selectedPresetKey
                ? `Escena elegida · ${resolved.label}`
                : `Automática · ${resolved.label}`}
          </p>
          {!uploadedPreviewSrc && (
            <p className="text-[10px] text-white/80 line-clamp-1">{resolved.hint}</p>
          )}
        </div>
      </div>

      {!uploadedPreviewSrc && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-[var(--as-muted)]">
            Se actualiza según título, detalles y categoría, o elige otra escena:
          </p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {REFERENCE_PRESETS.map((preset) => {
              const isSelected =
                selectedPresetKey === preset.key ||
                (selectedPresetKey === null && resolved.presetKey === preset.key);
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() =>
                    onSelectPresetKey(selectedPresetKey === preset.key ? null : preset.key)
                  }
                  className={`w-24 shrink-0 rounded-lg border overflow-hidden text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--as-gold)] ring-1 ring-[var(--as-gold)]/50'
                      : 'border-[var(--as-border)] opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={preset.imageSrc}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-12 object-cover"
                  />
                  <span className="block px-1.5 py-1 text-[10px] font-medium text-[var(--as-text)] truncate bg-[var(--as-card)]">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
