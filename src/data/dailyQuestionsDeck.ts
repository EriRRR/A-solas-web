import type { DailyQuestionCategory } from '../types/asolas';

export interface DailyPromptSeed {
  questionId: string;
  category: DailyQuestionCategory;
  questionText: string;
}

export const DAILY_QUESTIONS_DECK: DailyPromptSeed[] = [
  {
    questionId: 'dq_01',
    category: 'PROFUNDA',
    questionText: '¿Qué pequeño gesto mío fuera de la cama te enciende más durante el día?',
  },
  {
    questionId: 'dq_02',
    category: 'PICANTE',
    questionText: 'Si esta noche tuviéramos dos horas sin interrupciones ni reloj, ¿por dónde te gustaría empezar?',
  },
  {
    questionId: 'dq_03',
    category: 'JUEGO',
    questionText: 'Elige una palabra secreta nueva para decirme en público cuando quieras que nos escapemos a solas.',
  },
  {
    questionId: 'dq_04',
    category: 'PROFUNDA',
    questionText: '¿En qué momento reciente te sentiste más deseado/a y conectado/a conmigo?',
  },
  {
    questionId: 'dq_05',
    category: 'PICANTE',
    questionText: '¿Qué parte de tu cuerpo sientes que merece más atención lenta la próxima vez?',
  },
  {
    questionId: 'dq_06',
    category: 'JUEGO',
    questionText: 'Si pudieras elegir un escenario de película o escapada de fin de semana para nosotros, ¿cuál sería?',
  },
  {
    questionId: 'dq_07',
    category: 'PROFUNDA',
    questionText: '¿Qué tipo de cuidado posterior (aftercare) te hace sentir mejor después de una noche intensa?',
  },
  {
    questionId: 'dq_08',
    category: 'PICANTE',
    questionText: '¿Prefieres que la próxima vez tome la iniciativa con calma o de forma completamente espontánea?',
  },
  {
    questionId: 'dq_09',
    category: 'JUEGO',
    questionText: 'Describe en tres palabras el ambiente ideal para nuestro próximo encuentro.',
  },
  {
    questionId: 'dq_10',
    category: 'PROFUNDA',
    questionText: '¿Hay algo nuevo que te dé curiosidad probar conmigo este mes y aún no hayamos hablado?',
  },
  {
    questionId: 'dq_11',
    category: 'PICANTE',
    questionText: '¿Qué prenda o textura mía te resulta irresistible cuando estamos a solas?',
  },
  {
    questionId: 'dq_12',
    category: 'JUEGO',
    questionText: 'Si tuvieras que crear un cupón irresistible para regalarme hoy, ¿qué incluiría?',
  },
];

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailySeedForKey(dayKey: string): DailyPromptSeed {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i++) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  return DAILY_QUESTIONS_DECK[hash % DAILY_QUESTIONS_DECK.length];
}
