import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  apiKey: string;
  projectId: string;
};

function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY || '';
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function extractInteractionText(interaction: {
  output_text?: string;
  outputs?: Array<{ type?: string; text?: string }>;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return stripJsonFences(interaction.output_text);
  }
  if (Array.isArray(interaction.outputs)) {
    const textPart = interaction.outputs.find((o) => typeof o?.text === 'string' && o.text.trim());
    if (textPart?.text) return stripJsonFences(textPart.text);
  }
  if (Array.isArray(interaction.steps)) {
    for (let i = interaction.steps.length - 1; i >= 0; i -= 1) {
      const step = interaction.steps[i];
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

async function verifyFirebaseUser(authHeader: string | undefined): Promise<{ uid: string; email?: string } | null> {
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

const VALID_CATEGORIES = ['ALL', 'BDSM', 'ROMANTICA', 'SENSORIAL', 'ROL', 'TANTRICO', 'FETICHES', 'ESCAPADAS'] as const;

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  app.options('/api/*', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.status(204).end();
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, app: 'A Solas', aiConfigured: Boolean(getGeminiApiKey()) });
  });

  app.post('/api/discover-fantasies', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Debes iniciar sesión con Google para descubrir ideas personalizadas.' });
      return;
    }

    const geminiKey = getGeminiApiKey();
    if (!geminiKey) {
      res.status(503).json({
        error:
          'El servicio de sugerencias con IA no está configurado en este entorno. Configura GEMINI_API_KEY en Settings > Secrets o en las variables del servidor.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const rawCategory = typeof req.body?.category === 'string' ? req.body.category.toUpperCase() : 'ALL';
    const category = VALID_CATEGORIES.includes(rawCategory as (typeof VALID_CATEGORIES)[number]) ? rawCategory : 'ALL';
    const intensity = typeof req.body?.intensity === 'string' ? req.body.intensity.slice(0, 40) : 'Media';
    const moodPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.slice(0, 300) : '';
    const existingTitles = Array.isArray(req.body?.existingTitles)
      ? req.body.existingTitles.filter((t: unknown): t is string => typeof t === 'string').slice(0, 20)
      : [];

    const categoryLabels: Record<string, string> = {
      ALL: 'Variada (romance, sensorial, juegos, tántrico, escapadas)',
      BDSM: 'Dominación suave, juegos de poder consensuados y ataduras ligeras',
      ROMANTICA: 'Romance íntimo, conexión emocional y ambiente cálido',
      SENSORIAL: 'Estimulación sensorial (vendajes, texturas, temperatura, aromas)',
      ROL: 'Juegos de rol narrativos y escenarios ficticios elegantes',
      TANTRICO: 'Conexión lenta, respiración compartida y presencia tántrica',
      FETICHES: 'Exploración consensual de fetiches estéticos o prendas especiales',
      ESCAPADAS: 'Escapadas, hoteles boutique, lugares nuevos y espontaneidad',
    };

    const userPrompt = [
      `Genera exactamente 4 propuestas íntimas originales, consensuales y elegantes para una pareja adulta en español.`,
      `Categoría solicitada: ${category} (${categoryLabels[category] ?? category}).`,
      `Intensidad deseada: ${intensity}.`,
      moodPrompt ? `Matiz o deseo específico de la pareja: "${moodPrompt}".` : '',
      existingTitles.length > 0 ? `Evita repetir títulos similares a: ${existingTitles.join(', ')}.` : '',
      `Cada propuesta debe ser cuidada, respetuosa, enfocada en el consentimiento mutuo y con consejos prácticos claros en "howToTry".`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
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
      });

      const raw = extractInteractionText(
        interaction as {
          output_text?: string;
          outputs?: Array<{ type?: string; text?: string }>;
          steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
        }
      );
      const parsed = JSON.parse(raw);
      res.json({ items: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error generando sugerencias con IA';
      console.error('Gemini discover error:', msg);
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        res.status(403).json({ error: 'La clave de Gemini no tiene permisos válidos en este entorno. Revisa Settings > Secrets.' });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({ error: 'Se alcanzó el límite temporal de consultas IA. Intenta de nuevo en unos minutos.' });
        return;
      }
      res.status(502).json({ error: 'No pudimos conectar con el curador IA en este momento. Intenta de nuevo.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });

    // When HMR is disabled in AI Studio preview, prevent Vite's client script from
    // opening a failing WebSocket while preserving CSS & module dev helpers.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`A Solas server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
