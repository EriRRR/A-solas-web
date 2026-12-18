import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Dices,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { POSES_CATALOG, type PoseCatalogItem } from '../../data/posesCatalog';
import { resolveReferenceVisual, stripPresetTokens } from '../../lib/referenceMedia';
import { addNextTimePost, resolvePhotoSource } from '../../services/coupleService';
import type {
  ActiveRole,
  FavoriteFantasy,
  PoseStatus,
  WishlistItem,
} from '../../types/asolas';
import { PoseIllustration } from '../PoseIllustration';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName?: string;
  partnerName?: string;
  wishlistItems: WishlistItem[];
  poseStatuses?: PoseStatus[];
  favorites?: FavoriteFantasy[];
  onClose: () => void;
}

type GameMode = 'ruleta' | 'dados' | 'retos' | 'turno';
type RouletteFilter = 'ALL' | 'WISH' | 'FAV' | 'POSE' | 'SURPRISE';
type GameIntensity = 'SUAVE' | 'PICANTE' | 'ATREVIDO';

interface RouletteEntry {
  title: string;
  subtitle: string;
  briefDescription: string;
  source: string;
  sourceKey: Exclude<RouletteFilter, 'ALL'>;
  imageSrc?: string;
  imageAlt?: string;
  artType?: PoseCatalogItem['artType'];
  localPhotoName?: string;
}

interface TruthOrDareCard {
  kind: 'VERDAD' | 'RETO';
  intensity: GameIntensity;
  text: string;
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

const DICE_ACTIONS: Record<GameIntensity, string[]> = {
  SUAVE: ['Besar despacio', 'Acariciar con las yemas', 'Susurrar algo', 'Masajear', 'Soplar suave', 'Abrazar fuerte'],
  PICANTE: ['Besar con intensidad', 'Lamer suave', 'Morder con cuidado', 'Acariciar sin prisa', 'Alternar frío y calor', 'Trazar caminos lentos'],
  ATREVIDO: ['Guiar con los ojos vendados', 'Sujetar suavemente las muñecas', 'Provocar sin terminar', 'Dar órdenes suaves', 'Cambiar de ritmo al instante', 'Dominar el turno completo'],
};

const DICE_ZONES: Record<GameIntensity, string[]> = {
  SUAVE: ['Cuello', 'Espalda', 'Hombros', 'Manos', 'Mejillas y frente', 'Nuca'],
  PICANTE: ['Orejas y mandíbula', 'Clavícula', 'Cintura y cadera', 'Interior de los muslos', 'Labios y pecho', 'Espalda baja'],
  ATREVIDO: ['Zona que elija tu pareja', 'Donde más cosquillas haga', 'Frente al espejo', 'Bajo la ropa primero', 'De espaldas a ti', 'Cuerpo entero sin hablar'],
};

const DICE_DURATIONS: Array<{ label: string; seconds: number; pace: string }> = [
  { label: '30 seg', seconds: 30, pace: 'Intenso' },
  { label: '1 min', seconds: 60, pace: 'Lento y constante' },
  { label: '2 min', seconds: 120, pace: 'Sin prisa' },
  { label: '3 min', seconds: 180, pace: 'Alternando ritmo' },
  { label: '5 min', seconds: 300, pace: 'Turno completo' },
];

const TRUTH_OR_DARE_DECK: TruthOrDareCard[] = [
  { kind: 'VERDAD', intensity: 'SUAVE', text: '¿Qué detalle pequeño mío te despierta ganas sin que me dé cuenta?' },
  { kind: 'VERDAD', intensity: 'SUAVE', text: '¿Cuál es el recuerdo más bonito de una noche juntos que repetirías hoy?' },
  { kind: 'VERDAD', intensity: 'SUAVE', text: '¿Qué tipo de caricia te relaja y enciende al mismo tiempo?' },
  { kind: 'VERDAD', intensity: 'SUAVE', text: '¿Qué canción pondrías ahora mismo para ambientar el cuarto?' },
  { kind: 'VERDAD', intensity: 'PICANTE', text: '¿Qué parte de tu cuerpo sientes que debería explorar con más calma?' },
  { kind: 'VERDAD', intensity: 'PICANTE', text: '¿Cuál de nuestros encuentros recientes no te has podido sacar de la cabeza?' },
  { kind: 'VERDAD', intensity: 'PICANTE', text: '¿Qué prenda o lencería te gustaría verme puesta la próxima vez?' },
  { kind: 'VERDAD', intensity: 'PICANTE', text: '¿Qué palabra o frase te encanta escuchar al oído en pleno momento?' },
  { kind: 'VERDAD', intensity: 'ATREVIDO', text: '¿Qué fantasía tienes pendiente que aún te da un poco de pena proponer?' },
  { kind: 'VERDAD', intensity: 'ATREVIDO', text: '¿Prefieres hoy tomar el control total o dejarte guiar con los ojos vendados?' },
  { kind: 'VERDAD', intensity: 'ATREVIDO', text: '¿En qué lugar fuera de la cama te gustaría probar un encuentro espontáneo?' },
  { kind: 'VERDAD', intensity: 'ATREVIDO', text: '¿Qué accesorio o juguete te gustaría estrenar o usar más seguido conmigo?' },
  { kind: 'RETO', intensity: 'SUAVE', text: 'Mirada fija durante 45 segundos sin reírse ni hablar, terminando con un beso lento.' },
  { kind: 'RETO', intensity: 'SUAVE', text: 'Da un masaje de 2 minutos en cuello y hombros enfocándote solo en la respiración.' },
  { kind: 'RETO', intensity: 'SUAVE', text: 'Susurra al oído tres cosas que te encantan del cuerpo de tu pareja.' },
  { kind: 'RETO', intensity: 'SUAVE', text: 'Besa solo la frente, las manos y el cuello durante un minuto completo.' },
  { kind: 'RETO', intensity: 'PICANTE', text: 'Quítale una prenda lentamente usando solo una mano mientras mantienes contacto visual.' },
  { kind: 'RETO', intensity: 'PICANTE', text: 'Alterna besos lentos y suaves mordiscos en el cuello y la clavícula por 1 minuto.' },
  { kind: 'RETO', intensity: 'PICANTE', text: 'Pasa hielo o una prenda suave de seda por su espalda antes de besar ese recorrido.' },
  { kind: 'RETO', intensity: 'PICANTE', text: 'Siéntate frente a tu pareja y deja que te guíe las manos hacia donde más le gusta.' },
  { kind: 'RETO', intensity: 'ATREVIDO', text: 'Quien lee el reto lleva la iniciativa absoluta durante los próximos 3 minutos.' },
  { kind: 'RETO', intensity: 'ATREVIDO', text: 'Véndale los ojos (o que los cierre) y sorprende con tres texturas o temperaturas distintas.' },
  { kind: 'RETO', intensity: 'ATREVIDO', text: 'Recreen una escena frente al espejo sin despegar la mirada durante 90 segundos.' },
  { kind: 'RETO', intensity: 'ATREVIDO', text: 'Propón una palabra clave nueva y prueben un cambio de ritmo guiado solo por susurros.' },
];

const TIMER_PRESETS = [
  { label: '30s', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '2m', sec: 120 },
  { label: '3m', sec: 180 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
];

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.82);
    osc.onended = () => ctx.close().catch(() => undefined);
  } catch {
    // Silent fallback if browser blocks Web Audio
  }
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RouletteModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  myName = 'Tú',
  partnerName = 'Tu pareja',
  wishlistItems,
  poseStatuses = [],
  favorites = [],
  onClose,
}) => {
  const [mode, setMode] = useState<GameMode>('ruleta');
  const [rouletteFilter, setRouletteFilter] = useState<RouletteFilter>('ALL');

  const fullPool = useMemo<RouletteEntry[]>(() => {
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
          sourceKey: 'WISH',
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
      sourceKey: 'POSE',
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
        sourceKey: 'FAV',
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
        sourceKey: 'SURPRISE',
        imageSrc: visual.imageSrc,
        imageAlt: visual.imageAlt,
      };
    });

    return [...acceptedWishes, ...favEntries, ...poses, ...prompts];
  }, [wishlistItems, poseStatuses, favorites]);

  const pool = useMemo(() => {
    if (rouletteFilter === 'ALL') return fullPool;
    const filtered = fullPool.filter((entry) => entry.sourceKey === rouletteFilter);
    return filtered.length > 0 ? filtered : fullPool;
  }, [fullPool, rouletteFilter]);

  const [picked, setPicked] = useState<RouletteEntry>(() => pool[Math.floor(Math.random() * pool.length)]);
  const [spinning, setSpinning] = useState(false);
  const [scheduledKey, setScheduledKey] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [resolvedPhotoUrl, setResolvedPhotoUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Dice state
  const [diceIntensity, setDiceIntensity] = useState<GameIntensity>('PICANTE');
  const [diceRolling, setDiceRolling] = useState(false);
  const [diceResult, setDiceResult] = useState(() => ({
    action: DICE_ACTIONS.PICANTE[0],
    zone: DICE_ZONES.PICANTE[0],
    duration: DICE_DURATIONS[1],
  }));
  const [activeTurn, setActiveTurn] = useState<'ME' | 'PARTNER'>('ME');

  // Truth or Dare state
  const [todIntensity, setTodIntensity] = useState<GameIntensity>('PICANTE');
  const [todKindFilter, setTodKindFilter] = useState<'ALL' | 'VERDAD' | 'RETO'>('ALL');
  const [todIndex, setTodIndex] = useState(0);

  // Timer state
  const [timerDuration, setTimerDuration] = useState(120);
  const [timerRemaining, setTimerRemaining] = useState(120);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!pool.some((entry) => entry.title === picked.title)) {
      setPicked(pool[0]);
    }
  }, [pool, picked.title]);

  useEffect(() => {
    let active = true;
    setImgFailed(false);
    if (!picked.localPhotoName) {
      setResolvedPhotoUrl(null);
      return;
    }
    resolvePhotoSource(picked.localPhotoName, coupleId).then((src) => {
      if (active) setResolvedPhotoUrl(src);
    });
    return () => {
      active = false;
    };
  }, [picked, coupleId]);

  useEffect(() => {
    if (!timerRunning) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = window.setInterval(() => {
      setTimerRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [timerRunning]);

  const todPool = useMemo(() => {
    return TRUTH_OR_DARE_DECK.filter(
      (c) => c.intensity === todIntensity && (todKindFilter === 'ALL' || c.kind === todKindFilter)
    );
  }, [todIntensity, todKindFilter]);

  const currentTodCard = todPool[todIndex % Math.max(1, todPool.length)] || TRUTH_OR_DARE_DECK[0];

  const spin = () => {
    if (spinning) return;
    setSpinning(true);
    setScheduledKey(null);
    window.setTimeout(() => {
      let next = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && next.title === picked.title) {
        next = pool[(pool.indexOf(next) + 1) % pool.length];
      }
      setPicked(next);
      setSpinning(false);
    }, 320);
  };

  const rollDice = (intensityOverride?: GameIntensity) => {
    if (diceRolling) return;
    const targetIntensity = intensityOverride || diceIntensity;
    setDiceRolling(true);
    window.setTimeout(() => {
      const actions = DICE_ACTIONS[targetIntensity];
      const zones = DICE_ZONES[targetIntensity];
      setDiceResult({
        action: actions[Math.floor(Math.random() * actions.length)],
        zone: zones[Math.floor(Math.random() * zones.length)],
        duration: DICE_DURATIONS[Math.floor(Math.random() * DICE_DURATIONS.length)],
      });
      setDiceRolling(false);
    }, 280);
  };

  const nextTodCard = () => {
    setScheduledKey(null);
    setTodIndex((prev) => (prev + 1) % Math.max(1, todPool.length));
  };

  const handleScheduleText = async (key: string, title: string, message: string) => {
    if (scheduledKey === key || savingSchedule) return;
    setSavingSchedule(true);
    try {
      await addNextTimePost(coupleId, uid, {
        authorRole: myRole,
        title: title.slice(0, 140),
        message: message.slice(0, 1000),
        planKind: 'SPECIAL_ACTIVITY',
        targetWhen: 'Esta noche',
        mentionedItemIds: [],
        mentionedItemTitles: [],
        partnerReaction: '',
        partnerOneVote: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
        partnerTwoVote: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
        status: 'ACTIVE',
      });
      setScheduledKey(key);
    } finally {
      setSavingSchedule(false);
    }
  };

  const launchTimerWithSeconds = (sec: number) => {
    setTimerRunning(false);
    setTimerDuration(sec);
    setTimerRemaining(sec);
    setMode('turno');
    window.setTimeout(() => setTimerRunning(true), 120);
  };

  const activeImageSrc = resolvedPhotoUrl || (!imgFailed ? picked.imageSrc : undefined);
  const timerProgress = timerDuration > 0 ? timerRemaining / timerDuration : 0;
  const ringCircumference = 2 * Math.PI * 52;
  const ringOffset = ringCircumference * (1 - timerProgress);
  const turnLabel = activeTurn === 'ME' ? myName : partnerName;

  const filterChips: Array<{ id: RouletteFilter; label: string; count: number }> = [
    { id: 'ALL', label: 'Todo', count: fullPool.length },
    { id: 'WISH', label: 'Deseos', count: fullPool.filter((e) => e.sourceKey === 'WISH').length },
    { id: 'FAV', label: 'Favoritas', count: fullPool.filter((e) => e.sourceKey === 'FAV').length },
    { id: 'POSE', label: 'Poses', count: fullPool.filter((e) => e.sourceKey === 'POSE').length },
    { id: 'SURPRISE', label: 'Sorpresa', count: fullPool.filter((e) => e.sourceKey === 'SURPRISE').length },
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 sm:p-6 pb-safe space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Dices className="w-5 h-5 text-[var(--as-gold)] shrink-0" />
            <h3 className="font-display text-2xl font-semibold truncate">Juegos y Ruleta</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar juegos"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)] hover:text-[var(--as-text)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--as-bg)] border border-[var(--as-border)]">
          {(
            [
              { id: 'ruleta', label: 'Ruleta', icon: Sparkles },
              { id: 'dados', label: 'Dados', icon: Dices },
              { id: 'retos', label: 'Retos', icon: Flame },
              { id: 'turno', label: 'Turno', icon: Timer },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`min-h-[40px] rounded-lg px-1.5 text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--as-crimson)] text-white'
                    : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* MODE: RULETA */}
        {mode === 'ruleta' && (
          <div className="space-y-4">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {filterChips
                .filter((chip) => chip.id === 'ALL' || chip.count > 0)
                .map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setRouletteFilter(chip.id)}
                    className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      rouletteFilter === chip.id
                        ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                        : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                    }`}
                  >
                    {chip.label} <span className="font-mono-num opacity-75">{chip.count}</span>
                  </button>
                ))}
            </div>

            <div
              className={`rounded-2xl border border-[var(--as-gold)]/45 bg-[var(--as-elevated)] overflow-hidden transition-opacity duration-200 ${
                spinning ? 'opacity-40' : 'opacity-100'
              }`}
            >
              <div className="relative w-full aspect-[16/10] bg-[var(--as-bg)] border-b border-[var(--as-border)] overflow-hidden">
                {picked.artType ? (
                  <PoseIllustration
                    artType={picked.artType}
                    className="w-full h-full rounded-none border-0"
                  />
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
                  <span className="text-[var(--as-gold)] font-medium">{picked.source}</span>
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
                onClick={() =>
                  handleScheduleText(
                    `roulette:${picked.title}`,
                    picked.title,
                    `${picked.source}: ${picked.briefDescription}`
                  )
                }
                disabled={scheduledKey === `roulette:${picked.title}` || savingSchedule}
                className="min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-semibold text-[var(--as-gold)] flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-70 transition-colors"
              >
                <CalendarPlus className="w-4 h-4 shrink-0" />
                <span>
                  {scheduledKey === `roulette:${picked.title}`
                    ? 'Guardado en Planes'
                    : savingSchedule
                      ? 'Guardando...'
                      : 'Proponer plan'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* MODE: DADOS ÍNTIMOS */}
        {mode === 'dados' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(['SUAVE', 'PICANTE', 'ATREVIDO'] as GameIntensity[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      setDiceIntensity(level);
                      rollDice(level);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium transition-colors ${
                      diceIntensity === level
                        ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                        : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                    }`}
                  >
                    {level === 'SUAVE' ? 'Suave' : level === 'PICANTE' ? 'Picante' : 'Atrevido'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveTurn((prev) => (prev === 'ME' ? 'PARTNER' : 'ME'))}
                className="min-h-[36px] px-3 rounded-lg border border-[var(--as-border)] bg-[var(--as-bg)] text-xs text-[var(--as-text)] whitespace-nowrap"
              >
                Turno: <strong className="text-[var(--as-gold)]">{turnLabel}</strong>
              </button>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 transition-opacity duration-200 ${
                diceRolling ? 'opacity-40' : 'opacity-100'
              }`}
            >
              <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-4 space-y-1">
                <p className="text-[11px] text-[var(--as-gold)] font-medium">Acción</p>
                <p className="font-display text-xl font-semibold text-[var(--as-text)] leading-snug">
                  {diceResult.action}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-4 space-y-1">
                <p className="text-[11px] text-[var(--as-gold)] font-medium">Zona</p>
                <p className="font-display text-xl font-semibold text-[var(--as-text)] leading-snug">
                  {diceResult.zone}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-4 space-y-1">
                <p className="text-[11px] text-[var(--as-gold)] font-medium">Duración</p>
                <p className="font-mono-num text-xl font-semibold text-[var(--as-text)] leading-snug">
                  {diceResult.duration.label}
                </p>
                <p className="text-[11px] text-[var(--as-muted)]">{diceResult.duration.pace}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => rollDice()}
                disabled={diceRolling}
                className="min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Dices className="w-4 h-4 shrink-0" />
                <span>{diceRolling ? 'Lanzando...' : 'Lanzar dados'}</span>
              </button>
              <button
                type="button"
                onClick={() => launchTimerWithSeconds(diceResult.duration.seconds)}
                className="min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-semibold text-[var(--as-gold)] flex items-center justify-center gap-1.5"
              >
                <Timer className="w-4 h-4 shrink-0" />
                <span>Iniciar {diceResult.duration.label}</span>
              </button>
            </div>
          </div>
        )}

        {/* MODE: VERDAD O RETO */}
        {mode === 'retos' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'Mixto' },
                    { id: 'VERDAD', label: 'Verdad' },
                    { id: 'RETO', label: 'Reto' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTodKindFilter(item.id);
                      setTodIndex(0);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium transition-colors ${
                      todKindFilter === item.id
                        ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                        : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {(['SUAVE', 'PICANTE', 'ATREVIDO'] as GameIntensity[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      setTodIntensity(level);
                      setTodIndex(0);
                    }}
                    className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                      todIntensity === level
                        ? 'border-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/35 text-white'
                        : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                    }`}
                  >
                    {level === 'SUAVE' ? 'Suave' : level === 'PICANTE' ? 'Picante' : 'Atrevido'}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--as-gold)]/45 bg-[var(--as-elevated)] p-6 space-y-3 min-h-[168px] flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs text-[var(--as-muted)]">
                <span className="text-[var(--as-gold)] font-semibold">
                  {currentTodCard.kind === 'VERDAD' ? 'Verdad' : 'Reto'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentTodCard.intensity === 'SUAVE'
                    ? 'Suave'
                    : currentTodCard.intensity === 'PICANTE'
                      ? 'Picante'
                      : 'Atrevido'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {(todIndex % Math.max(1, todPool.length)) + 1}/{todPool.length}
                </span>
              </div>
              <p className="font-display text-2xl font-semibold text-[var(--as-text)] leading-snug">
                {currentTodCard.text}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={nextTodCard}
                className="min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <Flame className="w-4 h-4 shrink-0" />
                <span>Siguiente carta</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleScheduleText(
                    `tod:${currentTodCard.text}`,
                    `${currentTodCard.kind === 'VERDAD' ? 'Verdad' : 'Reto'}: ${currentTodCard.text.slice(0, 72)}`,
                    currentTodCard.text
                  )
                }
                disabled={scheduledKey === `tod:${currentTodCard.text}` || savingSchedule}
                className="min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-semibold text-[var(--as-gold)] flex items-center justify-center gap-1.5 disabled:opacity-70"
              >
                <CalendarPlus className="w-4 h-4 shrink-0" />
                <span>
                  {scheduledKey === `tod:${currentTodCard.text}` ? 'Guardado en Planes' : 'Proponer plan'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* MODE: TEMPORIZADOR DE TURNOS */}
        {mode === 'turno' && (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTurn('ME')}
                className={`min-h-[38px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                  activeTurn === 'ME'
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] text-[var(--as-muted)]'
                }`}
              >
                {myName}
              </button>
              <button
                type="button"
                onClick={() => setActiveTurn('PARTNER')}
                className={`min-h-[38px] px-4 rounded-xl border text-xs font-semibold transition-colors ${
                  activeTurn === 'PARTNER'
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] text-[var(--as-muted)]'
                }`}
              >
                {partnerName}
              </button>
            </div>

            <div className="flex flex-col items-center justify-center py-2">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="var(--as-border)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke={timerRemaining === 0 ? 'var(--as-gold)' : 'var(--as-crimson-bright)'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono-num text-3xl font-semibold text-[var(--as-text)]">
                    {formatClock(timerRemaining)}
                  </span>
                  <span className="text-[11px] text-[var(--as-gold)] mt-0.5">
                    {timerRemaining === 0 ? 'Turno listo' : turnLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {TIMER_PRESETS.map((p) => (
                <button
                  key={p.sec}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerDuration(p.sec);
                    setTimerRemaining(p.sec);
                  }}
                  className={`min-h-[38px] rounded-lg border font-mono-num text-xs font-medium transition-colors ${
                    timerDuration === p.sec
                      ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                      : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (timerRemaining === 0) {
                    setTimerRemaining(timerDuration);
                    setTimerRunning(true);
                    return;
                  }
                  setTimerRunning((v) => !v);
                }}
                className="min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? 'Pausar' : timerRemaining === 0 ? 'Repetir' : 'Iniciar'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerRemaining(timerDuration);
                  setActiveTurn((prev) => (prev === 'ME' ? 'PARTNER' : 'ME'));
                }}
                className="min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-semibold text-[var(--as-text)] flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4 text-[var(--as-gold)]" />
                <span>Cambiar turno</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
