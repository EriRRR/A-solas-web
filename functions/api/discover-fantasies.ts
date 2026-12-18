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
        signal: AbortSignal.timeout(8000),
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

const ALLOWED_OUTPUT_CATEGORIES = [
  'BDSM',
  'ROMANTICA',
  'SENSORIAL',
  'ROL',
  'TANTRICO',
  'FETICHES',
  'ESCAPADAS',
] as const;

function parseDiscoveredIdeas(raw: string, requestedCategory: string) {
  const cleaned = stripJsonFences(raw);
  const startIdx = cleaned.indexOf('[');
  const endIdx = cleaned.lastIndexOf(']');
  const jsonSlice = startIdx !== -1 && endIdx > startIdx ? cleaned.slice(startIdx, endIdx + 1) : cleaned;
  const parsed = JSON.parse(jsonSlice);
  if (!Array.isArray(parsed)) return [];
  const fallbackCat = ALLOWED_OUTPUT_CATEGORIES.includes(
    requestedCategory as (typeof ALLOWED_OUTPUT_CATEGORIES)[number]
  )
    ? requestedCategory
    : 'ROMANTICA';

  return parsed
    .slice(0, 4)
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '';
      const description = typeof obj.description === 'string' ? obj.description.trim().slice(0, 600) : '';
      if (!title || !description) return null;
      const rawCat = typeof obj.category === 'string' ? obj.category.toUpperCase().trim() : '';
      const category = ALLOWED_OUTPUT_CATEGORIES.includes(
        rawCat as (typeof ALLOWED_OUTPUT_CATEGORIES)[number]
      )
        ? rawCat
        : fallbackCat;
      const intensity =
        typeof obj.intensity === 'string' && obj.intensity.trim()
          ? obj.intensity.trim().slice(0, 32)
          : 'Media';
      const howToTry = typeof obj.howToTry === 'string' ? obj.howToTry.trim().slice(0, 600) : '';
      const visualCue = typeof obj.visualCue === 'string' ? obj.visualCue.trim().slice(0, 160) : '';
      return { title, category, intensity, description, howToTry, visualCue };
    })
    .filter(Boolean);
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
    ? body.existingTitles.filter((t): t is string => typeof t === 'string').slice(0, 12)
    : [];

  const userPrompt = [
    `Responde SOLO con un arreglo JSON válido (sin markdown ni texto extra) de exactamente 3 propuestas íntimas originales, consensuales y elegantes para una pareja adulta en español latinoamericano.`,
    `Categoría: ${category} (${CATEGORY_LABELS[category] ?? category}). Intensidad: ${intensity}.`,
    moodPrompt ? `Preferencia de la pareja: "${moodPrompt}".` : '',
    existingTitles.length > 0 ? `Evita repetir: ${existingTitles.join(', ')}.` : '',
    `Cada objeto debe tener exactamente estas llaves en formato breve y claro: "title" (máx 55 caracteres), "category" (BDSM|ROMANTICA|SENSORIAL|ROL|TANTRICO|FETICHES|ESCAPADAS), "intensity" (Suave|Media|Intensa), "description" (1-2 frases), "howToTry" (2 frases prácticas enfocadas en consentimiento), "visualCue" (pista breve de ambiente).`,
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
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          model: 'gemini-3.5-flash-lite',
          input: userPrompt,
          system_instruction:
            'Eres un curador experto en bienestar íntimo y conexión de pareja. Responde siempre en español latinoamericano neutro y natural (nunca uses modismos de España como vosotros, móvil, vale, ordenador o añadir). Devuelve exclusivamente JSON válido.',
          store: false,
          generation_config: {
            thinking_level: 'minimal',
            max_output_tokens: 600,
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
    const items = parseDiscoveredIdeas(rawText, category);
    if (items.length === 0) {
      return jsonResponse(
        { error: 'La IA no devolvió propuestas legibles en este intento. Prueba de nuevo.' },
        502
      );
    }
    return jsonResponse({ items }, 200);
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return jsonResponse(
      {
        error: isTimeout
          ? 'La consulta tardó demasiado. Revisa tu conexión e intenta de nuevo.'
          : 'No pudimos conectar con el curador IA en este momento. Intenta de nuevo.',
      },
      isTimeout ? 504 : 502
    );
  }
}
