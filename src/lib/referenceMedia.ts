import restraintsImg from '../assets/images/ref_restraints_velvet_1797520249895.jpg';
import lingerieImg from '../assets/images/ref_lingerie_boudoir_1797520251852.jpg';
import embraceImg from '../assets/images/ref_intimate_embrace_1797520250349.jpg';
import sensoryImg from '../assets/images/ref_sensory_massage_1797520251026.jpg';
import showerImg from '../assets/images/ref_steamy_shower_1797520250200.jpg';
import mirrorImg from '../assets/images/ref_whisper_mirror_1797520249716.jpg';
import suiteImg from '../assets/images/roulette_boutique_suite_1797519681059.jpg';
import danceImg from '../assets/images/roulette_slow_dance_1797519680597.jpg';
import diceImg from '../assets/images/roulette_dice_velvet_1797519681347.jpg';
import candlesImg from '../assets/images/roulette_romance_candles_1797519681037.jpg';
import silkImg from '../assets/images/roulette_sensory_silk_1797519680861.jpg';

export const REF_PRESET_PREFIX = 'ref_preset:';
export const SHARED_PHOTO_PREFIX = 'shared_photo:';

export function isSharedPhotoToken(token?: string): boolean {
  return typeof token === 'string' && token.startsWith(SHARED_PHOTO_PREFIX);
}

export function extractSharedPhotoId(token: string): string | null {
  if (!isSharedPhotoToken(token)) return null;
  const id = token.slice(SHARED_PHOTO_PREFIX.length).trim();
  return /^[a-zA-Z0-9_-]{1,100}$/.test(id) ? id : null;
}

export function makeSharedPhotoToken(photoId: string): string {
  return `${SHARED_PHOTO_PREFIX}${photoId}`;
}

export interface ReferencePreset {
  key: string;
  label: string;
  hint: string;
  imageSrc: string;
  imageAlt: string;
  keywords: string[];
}

export const REFERENCE_PRESETS: ReferencePreset[] = [
  {
    key: 'restraints',
    label: 'Esposas y ataduras',
    hint: 'Control consensuado con esposas de cuero, antifaz de satín y cuerda de seda.',
    imageSrc: restraintsImg,
    imageAlt: 'Esposas de cuero negro, antifaz de satín y cuerda de seda carmesí sobre terciopelo',
    keywords: [
      'esposa',
      'esposas',
      'atadura',
      'ataduras',
      'amarra',
      'amarrar',
      'atado',
      'atada',
      'cuerda',
      'cuerdas',
      'bdsm',
      'domin',
      'sumis',
      'collar',
      'latigo',
      'castig',
      'obed',
      'poder',
      'correa',
      'inmovil',
      'sujecion',
      'shibari',
      'bondage',
    ],
  },
  {
    key: 'lingerie',
    label: 'Lencería y corsé',
    hint: 'Estética provocativa con encaje, medias, tacones o vestuario especial.',
    imageSrc: lingerieImg,
    imageAlt: 'Corsé de encaje negro, medias y bata de seda sobre sábanas satinadas',
    keywords: [
      'lencer',
      'corse',
      'encaje',
      'media',
      'medias',
      'liga',
      'liguero',
      'traje',
      'disfraz',
      'uniforme',
      'tacon',
      'tacones',
      'bata',
      'fetiche',
      'latex',
      'cuero',
      'tanga',
      'saten',
      'strip',
      'desvest',
    ],
  },
  {
    key: 'embrace',
    label: 'Contacto íntimo',
    hint: 'Piel con piel, ritmo pausado y cercanía intensa sin distracciones.',
    imageSrc: embraceImg,
    imageAlt: 'Pareja en abrazo íntimo iluminada por luz cálida lateral sobre lino oscuro',
    keywords: [
      'abrazo',
      'beso',
      'besos',
      'cama',
      'piel',
      'cuerpo',
      'loto',
      'cucharita',
      'misionero',
      'amazona',
      'pasion',
      'apasionad',
      'tantric',
      'tantra',
      'respir',
      'lento',
      'despacio',
      'oral',
      'pose',
      'postura',
      'intens',
      'profund',
      'manana',
      'despertar',
    ],
  },
  {
    key: 'sensory',
    label: 'Aceite, hielo y pluma',
    hint: 'Juego de temperaturas, texturas suaves y aceite tibio sobre la piel.',
    imageSrc: sensoryImg,
    imageAlt: 'Aceite de masaje dorado cayendo sobre piedras oscuras junto a hielo, pluma y velas',
    keywords: [
      'masaje',
      'aceite',
      'hielo',
      'pluma',
      'temperatura',
      'frio',
      'calor',
      'cera',
      'sensorial',
      'caricia',
      'cosquilla',
      'aroma',
      'crema',
      'velas de masaje',
      'tacto',
      'espalda',
      'cuello',
    ],
  },
  {
    key: 'shower',
    label: 'Ducha con vapor',
    hint: 'Agua caliente, vapor entre cristales y exploración cuerpo a cuerpo.',
    imageSrc: showerImg,
    imageAlt: 'Ducha de cristal esmerilado con vapor cálido, silueta y velas en baño oscuro',
    keywords: [
      'ducha',
      'regadera',
      'bano',
      'banera',
      'tina',
      'jacuzzi',
      'vapor',
      'agua',
      'spa',
      'espuma',
      'piscina',
      'alberca',
      'lluvia',
      'sauna',
    ],
  },
  {
    key: 'mirror',
    label: 'Espejo, vino y rol',
    hint: 'Complicidad frente al espejo, antifaz o corbata de seda y juego de miradas.',
    imageSrc: mirrorImg,
    imageAlt: 'Habitación con espejo antiguo, dos copas de vino tinto, antifaz y corbata de seda',
    keywords: [
      'espejo',
      'mirar',
      'observar',
      'vino',
      'copa',
      'copas',
      'brindis',
      'corbata',
      'antifaz',
      'venda',
      'ojos',
      'rol',
      'desconocid',
      'extrano',
      'jefe',
      'secretari',
      'bar',
      'cita',
      'seducc',
      'susurr',
    ],
  },
  {
    key: 'suite',
    label: 'Suite privada',
    hint: 'Cambio de escenario en habitación privada, hotel o escapada fuera de rutina.',
    imageSrc: suiteImg,
    imageAlt: 'Suite nocturna con luz tenue de lámpara y ropa de cama oscura',
    keywords: [
      'hotel',
      'motel',
      'suite',
      'escapad',
      'viaje',
      'cabana',
      'habitacion',
      'balcon',
      'terraza',
      'playa',
      'coche',
      'auto',
      'carro',
      'fin de semana',
      'fuera',
      'lugar',
    ],
  },
  {
    key: 'dance',
    label: 'Baile y música',
    hint: 'Música lenta, movimiento cercano y tensión creciente antes de ir a la cama.',
    imageSrc: danceImg,
    imageAlt: 'Pareja bailando lento en silueta bajo iluminación cálida',
    keywords: [
      'baile',
      'bailar',
      'cancion',
      'musica',
      'playlist',
      'striptease',
      'ritmo',
      'lento',
    ],
  },
  {
    key: 'games',
    label: 'Dados y retos',
    hint: 'Dinámica lúdica con dados, cartas, turnos o retos consensuados.',
    imageSrc: diceImg,
    imageAlt: 'Cartas selladas con lacre y dados sobre terciopelo junto a una vela',
    keywords: [
      'dado',
      'dados',
      'carta',
      'cartas',
      'juego',
      'reto',
      'retos',
      'prenda',
      'verdad',
      'ruleta',
      'turno',
      'apuesta',
      'puntos',
    ],
  },
  {
    key: 'candles',
    label: 'Velas y romance',
    hint: 'Luz de velas, conversación íntima y ritmo romántico sin prisas.',
    imageSrc: candlesImg,
    imageAlt: 'Velas encendidas junto a copa y sábanas color burdeos',
    keywords: [
      'vela',
      'velas',
      'romance',
      'romantic',
      'petalo',
      'petalos',
      'aniversario',
      'cena',
      'suave',
      'ternura',
      'carino',
      'desayuno',
    ],
  },
  {
    key: 'silk',
    label: 'Seda y vendado',
    hint: 'Privación visual suave para amplificar cada roce y respiración.',
    imageSrc: silkImg,
    imageAlt: 'Antifaz de seda y pluma sobre terciopelo oscuro con aceite aromático',
    keywords: ['seda', 'terciopelo', 'vendado', 'vendar', 'cieg', 'oscur'],
  },
];

const PRESET_MAP = new Map(REFERENCE_PRESETS.map((p) => [p.key, p]));

const CATEGORY_TO_PRESET: Record<string, string> = {
  // WishlistCategory
  ROMANCE: 'candles',
  SENSORIAL: 'sensory',
  JUEGOS: 'games',
  LUGARES: 'suite',
  FANTASIAS: 'lingerie',
  OTRO: 'embrace',
  // FantasyMood
  SUAVE: 'candles',
  APASIONADA: 'embrace',
  ATREVIDA: 'restraints',
  ROL: 'mirror',
  LUGAR: 'shower',
  // FavoriteCategory
  ALL: 'embrace',
  ROMANTICA: 'candles',
  BDSM: 'restraints',
  TANTRICO: 'embrace',
  FETICHES: 'lingerie',
  ESCAPADAS: 'suite',
};

function normalizeText(value?: string): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function extractPresetKey(photoFileNames?: string[]): string | null {
  if (!photoFileNames || photoFileNames.length === 0) return null;
  for (const name of photoFileNames) {
    if (name.startsWith(REF_PRESET_PREFIX)) {
      const key = name.slice(REF_PRESET_PREFIX.length);
      if (PRESET_MAP.has(key)) return key;
    }
  }
  return null;
}

export function pickNextPresetKey(currentPresetKey: string): string {
  const idx = REFERENCE_PRESETS.findIndex((p) => p.key === currentPresetKey);
  if (idx === -1) return REFERENCE_PRESETS[0].key;
  return REFERENCE_PRESETS[(idx + 1) % REFERENCE_PRESETS.length].key;
}

export function stripPresetTokens(photoFileNames?: string[]): string[] {
  if (!photoFileNames || photoFileNames.length === 0) return [];
  return photoFileNames.filter((name) => Boolean(name) && !name.startsWith(REF_PRESET_PREFIX));
}

export function mergePhotoAndPreset(
  realPhotoNames: string[],
  presetKey: string | null,
  maxPhotos = 6
): string[] {
  const cleaned = Array.from(
    new Set(realPhotoNames.filter((n) => Boolean(n) && !n.startsWith(REF_PRESET_PREFIX)))
  );
  if (presetKey && PRESET_MAP.has(presetKey)) {
    return [`${REF_PRESET_PREFIX}${presetKey}`, ...cleaned].slice(0, maxPhotos + 1);
  }
  return cleaned.slice(0, maxPhotos);
}

export interface ResolvedReferenceVisual {
  presetKey: string;
  label: string;
  hint: string;
  imageSrc: string;
  imageAlt: string;
  matchedBy: 'preset' | 'keywords' | 'category';
}

export function resolveReferenceVisual(params: {
  title?: string;
  details?: string;
  category?: string;
  photoFileNames?: string[];
}): ResolvedReferenceVisual {
  const manualKey = extractPresetKey(params.photoFileNames);
  if (manualKey) {
    const preset = PRESET_MAP.get(manualKey)!;
    return {
      presetKey: preset.key,
      label: preset.label,
      hint: preset.hint,
      imageSrc: preset.imageSrc,
      imageAlt: preset.imageAlt,
      matchedBy: 'preset',
    };
  }

  const normTitle = normalizeText(params.title);
  const normDetails = normalizeText(params.details);
  const normCat = normalizeText(params.category);

  let bestPreset: ReferencePreset | null = null;
  let bestScore = 0;

  for (const preset of REFERENCE_PRESETS) {
    let score = 0;
    for (const kw of preset.keywords) {
      if (normTitle.includes(kw)) score += 3;
      if (normDetails.includes(kw)) score += 2;
      if (normCat.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestPreset = preset;
    }
  }

  if (bestPreset && bestScore > 0) {
    return {
      presetKey: bestPreset.key,
      label: bestPreset.label,
      hint: bestPreset.hint,
      imageSrc: bestPreset.imageSrc,
      imageAlt: bestPreset.imageAlt,
      matchedBy: 'keywords',
    };
  }

  const catKey = CATEGORY_TO_PRESET[(params.category || '').toUpperCase()] || 'embrace';
  const fallback = PRESET_MAP.get(catKey) || PRESET_MAP.get('embrace')!;
  return {
    presetKey: fallback.key,
    label: fallback.label,
    hint: fallback.hint,
    imageSrc: fallback.imageSrc,
    imageAlt: fallback.imageAlt,
    matchedBy: 'category',
  };
}
