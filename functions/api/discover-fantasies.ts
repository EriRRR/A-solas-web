import firebaseConfig from '../../firebase-applet-config.json';

interface CloudflareEnv {
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  API_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

const VALID_CATEGORIES = [
  'ALL',
  'BDSM',
  'ROMANTICA',
  'SENSORIAL',
  'ROL',
  'TANTRICO',
  'FETICHES',
  'ESCAPADAS',
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  ALL: 'Variada (romance, sensorial, juegos, tántrico, escapadas)',
  BDSM: 'Dominación suave, juegos de poder consensuados y ataduras ligeras',
  ROMANTICA: 'Romance íntimo, conexión emocional y ambiente cálido',
  SENSORIAL: 'Estimulación sensorial (vendajes, texturas, temperatura, aromas)',
  ROL: 'Juegos de rol narrativos y escenarios ficticios elegantes',
  TANTRICO: 'Conexión lenta, respiración compartida y presencia tántrica',
  FETICHES: 'Exploración consensual de fetiches estéticos o prendas especiales',
  ESCAPADAS: 'Escapadas, hoteles boutique, lugares nuevos y espontaneidad',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      'Access-Control-Max-Age': '86400',
    },
  });
}

async function verifyFirebaseUser(authHeader: string | null): Promise<{ uid: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return null;
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { users?: Array<{ localId?: string; email?: string }> };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function extractInteractionText(payload: {
  output_text?: string;
  outputs?: Array<{ type?: string; text?: string }>;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return stripJsonFences(payload.output_text);
  }
  if (Array.isArray(payload.outputs)) {
    const textPart = payload.outputs.find((o) => typeof o?.text === 'string' && o.text.trim());
    if (textPart?.text) return stripJsonFences(textPart.text);
  }
  if (Array.isArray(payload.steps)) {
    for (let i = payload.steps.length - 1; i >= 0; i -= 1) {
      const step = payload.steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        const joined = step.content
          .filter((c) => c?.type === 'text' && typeof c.text === 'string')
          .map((c) => c.text as string)
          .join('')
          .trim();
        if (joined) return stripJsonFences(joined);
      }
    }
  }
  return '[]';
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const user = await verifyFirebaseUser(context.request.headers.get('authorization'));
  if (!user) {
    return jsonResponse(
      { error: 'Debes iniciar sesión con Google para descubrir ideas personalizadas.' },
      401
    );
  }

  const apiKey =
    context.env.GEMINI_API_KEY || context.env.GOOGLE_API_KEY || context.env.API_KEY || '';
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'El servicio de sugerencias con IA no está configurado en este entorno. Agrega GEMINI_API_KEY en Settings > Secrets (AI Studio) o en Variables de entorno de Cloudflare Pages.',
      },
      503
    );
  }

  let body: {
    category?: unknown;
    intensity?: unknown;
    prompt?: unknown;
    existingTitles?: unknown;
  } = {};
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Solicitud inválida.' }, 400);
  }

  const rawCategory = typeof body.category === 'string' ? body.category.toUpperCase() : 'ALL';
  const category = VALID_CATEGORIES.includes(rawCategory as (typeof VALID_CATEGORIES)[number])
    ? rawCategory
    : 'ALL';
  const intensity = typeof body.intensity === 'string' ? body.intensity.slice(0, 40) : 'Media';
  const moodPrompt = typeof body.prompt === 'string' ? body.prompt.slice(0, 300) : '';
  const existingTitles = Array.isArray(body.existingTitles)
    ? body.existingTitles.filter((t): t is string => typeof t === 'string').slice(0, 20)
    : [];

  const userPrompt = [
    `Genera exactamente 4 propuestas íntimas originales, consensuales y elegantes para una pareja adulta en español.`,
    `Categoría solicitada: ${category} (${CATEGORY_LABELS[category] ?? category}).`,
    `Intensidad deseada: ${intensity}.`,
    moodPrompt ? `Matiz o deseo específico de la pareja: "${moodPrompt}".` : '',
    existingTitles.length > 0 ? `Evita repetir títulos similares a: ${existingTitles.join(', ')}.` : '',
    `Cada propuesta debe ser cuidada, respetuosa, enfocada en el consentimiento mutuo y con consejos prácticos claros en "howToTry".`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const geminiResp = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model: 'gemini-4-hydrogen',
          input: userPrompt,
          system_instruction:
            'Eres un curador experto en bienestar íntimo y conexión de pareja. Responde siempre en español elegante, cercano y adulto sin lenguaje vulgar ni explícito agresivo. Usa exclusivamente categorías válidas: BDSM, ROMANTICA, SENSORIAL, ROL, TANTRICO, FETICHES, ESCAPADAS.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Título breve y evocador (máx 60 caracteres).' },
                  category: {
                    type: 'string',
                    description: 'Una de: BDSM, ROMANTICA, SENSORIAL, ROL, TANTRICO, FETICHES, ESCAPADAS',
                  },
                  intensity: { type: 'string', description: 'Suave, Media o Intensa' },
                  description: { type: 'string', description: 'Descripción clara de la experiencia (2-3 frases).' },
                  howToTry: { type: 'string', description: 'Guía práctica paso a paso enfocada en consentimiento y ambiente.' },
                  visualCue: { type: 'string', description: 'Breve pista estética o sensorial de ambiente (ej. luz tenue, música lenta).' },
                },
                required: ['title', 'category', 'intensity', 'description', 'howToTry', 'visualCue'],
              },
            },
          },
        }),
      }
    );

    if (!geminiResp.ok) {
      if (geminiResp.status === 400 || geminiResp.status === 403) {
        return jsonResponse(
          { error: 'La clave GEMINI_API_KEY no tiene permisos válidos para este entorno.' },
          403
        );
      }
      if (geminiResp.status === 429) {
        return jsonResponse(
          { error: 'Se alcanzó el límite temporal de consultas IA. Intenta en unos minutos.' },
          429
        );
      }
      return jsonResponse(
        { error: 'No pudimos conectar con el curador IA en este momento. Intenta de nuevo.' },
        502
      );
    }

    const payload = (await geminiResp.json()) as {
      output_text?: string;
      outputs?: Array<{ type?: string; text?: string }>;
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    };
    const rawText = extractInteractionText(payload);
    const parsed = JSON.parse(rawText);
    return jsonResponse({ items: Array.isArray(parsed) ? parsed : [] }, 200);
  } catch {
    return jsonResponse(
      { error: 'No pudimos conectar con el curador IA en este momento. Intenta de nuevo.' },
      502
    );
  }
}
