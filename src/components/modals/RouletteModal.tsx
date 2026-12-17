import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Dices, Sparkles, X } from 'lucide-react';
import { POSES_CATALOG, type PoseCatalogItem } from '../../data/posesCatalog';
import { loadCompressedPhotoLocally } from '../../lib/imageCompression';
import {
  resolveReferenceVisual,
  stripPresetTokens,
} from '../../lib/referenceMedia';
import { addNextTimePost } from '../../services/coupleService';
import type {
  ActiveRole,
  PoseStatus,
  FavoriteFantasy,
  WishlistItem,
} from '../../types/asolas';
import { PoseIllustration } from '../PoseIllustration';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  wishlistItems: WishlistItem[];
  poseStatuses?: PoseStatus[];
  favorites?: FavoriteFantasy[];
  onClose: () => void;
}

interface RouletteEntry {
  title: string;
  subtitle: string;
  briefDescription: string;
  source: string;
  imageSrc?: string;
  imageAlt?: string;
  artType?: PoseCatalogItem['artType'];
  localPhotoName?: string;
}

const FALLBACK_PROMPTS: Array<{
  title: string;
  subtitle: string;
  briefDescription: string;
  category: string;
}> = [
  {
    title: 'Esposas de cuero, antifaz y ritmo lento',
    subtitle: 'Control consensuado',
    briefDescription:
      'Un pacto previo con palabra de pausa: quien lleva el antifaz se entrega por turnos a caricias firmes y suspenso cálido.',
    category: 'BDSM',
  },
  {
    title: 'Lencería nocturna y juego de seducción',
    subtitle: 'Estética provocativa',
    briefDescription:
      'Sorprende apareciendo con corsé o medias bajo una bata de seda y deja que el desvestirse sea lento y sin prisa.',
    category: 'FETICHES',
  },
  {
    title: 'Masaje con aceite tibio, hielo y pluma',
    subtitle: 'Contraste sensorial',
    briefDescription:
      'Alterna gotas de aceite templado con el roce frío de un cubo de hielo y una pluma suave por espalda, cuello y muslos.',
    category: 'SENSORIAL',
  },
  {
    title: 'Ducha con vapor entre cristales',
    subtitle: 'Escenario húmedo',
    briefDescription:
      'Suban la temperatura del agua hasta empañar el cristal y tómense quince minutos de caricias lentas bajo la lluvia caliente.',
    category: 'LUGAR',
  },
  {
    title: 'Frente al espejo con antifaz y corbata',
    subtitle: 'Juego de miradas y rol',
    briefDescription:
      'Brinden primero sin pantallas; frente al espejo alternen roles de dirección y entrega manteniendo contacto visual constante.',
    category: 'ROL',
  },
  {
    title: 'Contacto piel con piel sin hablar',
    subtitle: 'Conexión profunda',
    briefDescription:
      'Recuéstense frente a frente en penumbra, sincronicen la respiración y déjense guiar solo por el tacto y el pulso.',
    category: 'APASIONADA',
  },
  {
    title: 'Noche de suite privada sin relojes',
    subtitle: 'Escapada íntima',
    briefDescription:
      'Transformen el cuarto en una habitación de hotel con luz indirecta, música baja y total permiso para improvisar.',
    category: 'ESCAPADAS',
  },
  {
    title: 'Dados de zonas y cartas de retos',
    subtitle: 'Azar atrevido',
    briefDescription:
      'Cada tirada decide qué parte del cuerpo recibe atención durante dos minutos antes de subir la apuesta.',
    category: 'JUEGOS',
  },
];

export const RouletteModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  wishlistItems,
  poseStatuses = [],
  favorites = [],
  onClose,
}) => {
  const pool = useMemo<RouletteEntry[]>(() => {
    const acceptedWishes: RouletteEntry[] = wishlistItems
      .filter((w) => w.myConsent !== 'DECLINE' && w.partnerConsent !== 'DECLINE')
      .map((w) => {
        const visual = resolveReferenceVisual({
          title: w.title,
          details: w.notes,
          category: w.category,
          photoFileNames: w.photoFileNames,
        });
        const realPhotos = stripPresetTokens(w.photoFileNames);
        return {
          title: w.title,
          subtitle: visual.label,
          briefDescription: w.notes?.trim() ? w.notes.trim() : visual.hint,
          source: 'Lista de deseos',
          imageSrc: visual.imageSrc,
          imageAlt: visual.imageAlt,
          localPhotoName: realPhotos[0],
        };
      });

    const dislikedPoseIds = new Set(
      poseStatuses.filter((ps) => ps.preference === 'DISLIKED').map((ps) => ps.poseId)
    );
    const poses: RouletteEntry[] = POSES_CATALOG.filter((p) => !dislikedPoseIds.has(p.id)).map((p) => ({
      title: `Probar: ${p.name}`,
      subtitle: `${p.subtitle} · ${p.intimacyLevel}`,
      briefDescription: p.description,
      source: 'Catálogo de poses',
      artType: p.artType,
    }));

    const favEntries: RouletteEntry[] = favorites.map((f) => {
      const visual = resolveReferenceVisual({
        title: f.title,
        details: `${f.description} ${f.visualCue || ''}`,
        category: f.category,
        photoFileNames: f.photoFileNames,
      });
      const realPhotos = stripPresetTokens(f.photoFileNames);
      const cueSuffix = f.visualCue?.trim() ? ` Ambiente: ${f.visualCue.trim()}.` : '';
      return {
        title: f.title,
        subtitle: f.intensity ? `${visual.label} · ${f.intensity}` : visual.label,
        briefDescription: `${f.description.trim()}${cueSuffix}`,
        source: 'Fantasías favoritas',
        imageSrc: visual.imageSrc,
        imageAlt: visual.imageAlt,
        localPhotoName: realPhotos[0],
      };
    });

    const prompts: RouletteEntry[] = FALLBACK_PROMPTS.map((p) => {
      const visual = resolveReferenceVisual({
        title: p.title,
        details: p.briefDescription,
        category: p.category,
      });
      return {
        title: p.title,
        subtitle: p.subtitle,
        briefDescription: p.briefDescription,
        source: 'Sugerencia sorpresa',
        imageSrc: visual.imageSrc,
        imageAlt: visual.imageAlt,
      };
    });

    return [...acceptedWishes, ...favEntries, ...poses, ...prompts];
  }, [wishlistItems, poseStatuses, favorites]);

  const [picked, setPicked] = useState<RouletteEntry>(() => pool[Math.floor(Math.random() * pool.length)]);
  const [spinning, setSpinning] = useState(false);
  const [scheduled, setScheduled] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [localPhotoUrl, setLocalPhotoUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setImgFailed(false);
    if (!picked.localPhotoName) {
      setLocalPhotoUrl(null);
      return;
    }
    loadCompressedPhotoLocally(picked.localPhotoName).then((src) => {
      if (active) setLocalPhotoUrl(src);
    });
    return () => {
      active = false;
    };
  }, [picked]);

  const spin = () => {
    if (spinning) return;
    setSpinning(true);
    setScheduled(false);
    setTimeout(() => {
      let next = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && next.title === picked.title) {
        next = pool[(pool.indexOf(next) + 1) % pool.length];
      }
      setPicked(next);
      setSpinning(false);
    }, 340);
  };

  const handleSchedule = async () => {
    if (scheduled || savingSchedule) return;
    setSavingSchedule(true);
    try {
      await addNextTimePost(coupleId, uid, {
        authorRole: myRole,
        title: picked.title,
        message: `${picked.source}: ${picked.briefDescription}`,
        planKind: 'SPECIAL_ACTIVITY',
        targetWhen: 'Esta noche',
        mentionedItemIds: [],
        mentionedItemTitles: [],
        partnerReaction: '',
        partnerOneVote: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
        partnerTwoVote: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
        status: 'ACTIVE',
      });
      setScheduled(true);
    } finally {
      setSavingSchedule(false);
    }
  };

  const activeImageSrc = localPhotoUrl || (!imgFailed ? picked.imageSrc : undefined);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 sm:p-6 pb-safe space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Dices className="w-5 h-5 text-[var(--as-gold)] shrink-0" />
            <h3 className="font-display text-2xl font-semibold truncate">Ruleta sorpresa</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ruleta"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)] hover:text-[var(--as-text)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className={`rounded-2xl border border-[var(--as-gold)]/45 bg-[var(--as-elevated)] overflow-hidden transition-opacity duration-200 ${
            spinning ? 'opacity-40' : 'opacity-100'
          }`}
        >
          {/* Visual Reference Area */}
          <div className="relative w-full aspect-[16/10] bg-[var(--as-bg)] border-b border-[var(--as-border)] overflow-hidden">
            {picked.artType ? (
              <PoseIllustration artType={picked.artType} className="w-full h-full rounded-none border-0" />
            ) : activeImageSrc ? (
              <>
                <img
                  src={activeImageSrc}
                  alt={picked.imageAlt || picked.title}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#26070D] via-[#17141B] to-[#0A090B] p-4 text-center">
                <Sparkles className="w-6 h-6 text-[var(--as-gold)]" />
                <span className="text-xs text-[var(--as-muted)]">{picked.subtitle}</span>
              </div>
            )}
          </div>

          <div className="p-4 sm:p-5 space-y-2 text-left">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--as-muted)]">
              <span className="text-[var(--as-gold)] font-medium uppercase tracking-wider">{picked.source}</span>
              <span aria-hidden="true">·</span>
              <span>{picked.subtitle}</span>
            </div>
            <h4 className="font-display text-2xl font-semibold text-[var(--as-text)] leading-snug break-words">
              {picked.title}
            </h4>
            <p className="text-xs sm:text-[13px] text-[var(--as-muted)] leading-relaxed break-words">
              {picked.briefDescription}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={spin}
            disabled={spinning}
            className="min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60 transition-colors"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Girar otra vez</span>
          </button>
          <button
            type="button"
            onClick={handleSchedule}
            disabled={scheduled || savingSchedule}
            className="min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-semibold text-[var(--as-gold)] flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-70 transition-colors"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>{scheduled ? 'Guardado en Planes' : savingSchedule ? 'Guardando...' : 'Proponer plan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
