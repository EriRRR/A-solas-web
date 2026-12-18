import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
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

function getResendApiKey(): string {
  return process.env.RESEND_API_KEY || '';
}

function getRecoveryFromEmail(): string {
  return process.env.PIN_RECOVERY_FROM || 'A Solas <onboarding@resend.dev>';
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

const ALLOWED_OUTPUT_CATEGORIES = [
  'BDSM',
  'ROMANTICA',
  'SENSORIAL',
  'ROL',
  'TANTRICO',
  'FETICHES',
  'ESCAPADAS',
] as const;

interface DiscoveredIdeaItem {
  title: string;
  category: (typeof ALLOWED_OUTPUT_CATEGORIES)[number];
  intensity: string;
  description: string;
  howToTry: string;
  visualCue: string;
}

function parseDiscoveredIdeas(raw: string, requestedCategory: string): DiscoveredIdeaItem[] {
  const cleaned = stripJsonFences(raw);
  const startIdx = cleaned.indexOf('[');
  const endIdx = cleaned.lastIndexOf(']');
  const jsonSlice = startIdx !== -1 && endIdx > startIdx ? cleaned.slice(startIdx, endIdx + 1) : cleaned;
  const parsed = JSON.parse(jsonSlice);
  if (!Array.isArray(parsed)) return [];
  const fallbackCat = ALLOWED_OUTPUT_CATEGORIES.includes(
    requestedCategory as (typeof ALLOWED_OUTPUT_CATEGORIES)[number]
  )
    ? (requestedCategory as (typeof ALLOWED_OUTPUT_CATEGORIES)[number])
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
        ? (rawCat as (typeof ALLOWED_OUTPUT_CATEGORIES)[number])
        : fallbackCat;
      const intensity = typeof obj.intensity === 'string' && obj.intensity.trim()
        ? obj.intensity.trim().slice(0, 32)
        : 'Media';
      const howToTry = typeof obj.howToTry === 'string' ? obj.howToTry.trim().slice(0, 600) : '';
      const visualCue = typeof obj.visualCue === 'string' ? obj.visualCue.trim().slice(0, 160) : '';
      return { title, category, intensity, description, howToTry, visualCue };
    })
    .filter((item): item is DiscoveredIdeaItem => item !== null);
}

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'music.youtube.com',
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.has(host)) return null;

  let candidate = '';
  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v') || '';
  } else {
    const segs = parsed.pathname.split('/').filter(Boolean);
    if ((segs[0] === 'shorts' || segs[0] === 'embed' || segs[0] === 'live') && segs[1]) {
      candidate = segs[1];
    }
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

interface PinRecoveryEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

const pinRecoveryStore = new Map<string, PinRecoveryEntry>();
const PIN_RECOVERY_TTL_MS = 10 * 60 * 1000;
const PIN_RECOVERY_COOLDOWN_MS = 60 * 1000;
const PIN_RECOVERY_MAX_ATTEMPTS = 5;

function hashRecoveryCode(uid: string, code: string): string {
  return crypto.createHash('sha256').update(`${uid}:${code}`).digest('hex');
}

function pruneExpiredPinRecoveries(now: number) {
  for (const [key, entry] of pinRecoveryStore.entries()) {
    if (entry.expiresAt <= now) {
      pinRecoveryStore.delete(key);
    }
  }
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
    res.json({
      ok: true,
      app: 'A Solas',
      aiConfigured: Boolean(getGeminiApiKey()),
      emailRecoveryConfigured: Boolean(getResendApiKey()),
    });
  });

  app.get('/api/ytm-lookup', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const youtubeId = extractYouTubeVideoId(rawUrl);
    if (!youtubeId) {
      res.status(400).json({
        error: 'Pega un enlace válido de YouTube Music o YouTube (ej. music.youtube.com/watch?v=...).',
      });
      return;
    }

    const youtubeUrl = `https://music.youtube.com/watch?v=${youtubeId}`;
    const oembedTarget = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${youtubeId}`
    )}&format=json`;

    try {
      const resp = await fetch(oembedTarget, { signal: AbortSignal.timeout(8000) });
      if (!resp.ok) {
        res.json({ youtubeId, youtubeUrl, title: '', artist: '' });
        return;
      }
      const data = (await resp.json()) as { title?: string; author_name?: string };
      const rawTitle = typeof data.title === 'string' ? data.title.trim() : '';
      const rawAuthor = typeof data.author_name === 'string'
        ? data.author_name.replace(/\s*-\s*Topic$/i, '').trim()
        : '';

      let title = rawTitle;
      let artist = rawAuthor;
      if (rawTitle.includes(' - ') && (!artist || /VEVO|Official|Music/i.test(artist))) {
        const [left, ...rest] = rawTitle.split(' - ');
        if (left && rest.length > 0) {
          artist = left.trim();
          title = rest.join(' - ').trim();
        }
      }
      title = title.replace(/\s*\((Official|Video Oficial|Audio Oficial|Lyric Video|Lyrics)[^)]*\)/gi, '').trim();

      res.json({
        youtubeId,
        youtubeUrl,
        title: title.slice(0, 140),
        artist: artist.slice(0, 120),
      });
    } catch {
      res.json({ youtubeId, youtubeUrl, title: '', artist: '' });
    }
  });

  app.post('/api/pin-recovery/send', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!user || !user.email) {
      res.status(401).json({
        error: 'Debes tener sesión iniciada con Google para recuperar tu PIN por correo.',
      });
      return;
    }

    const resendKey = getResendApiKey();
    if (!resendKey) {
      res.status(503).json({
        configured: false,
        error:
          'El envío de correo aún no está configurado en el servidor (agrega RESEND_API_KEY en Settings > Secrets). Mientras tanto, puedes verificar tu cuenta con Google para restablecer tu PIN.',
      });
      return;
    }

    const now = Date.now();
    pruneExpiredPinRecoveries(now);
    const existing = pinRecoveryStore.get(user.uid);
    if (existing && now - existing.lastSentAt < PIN_RECOVERY_COOLDOWN_MS) {
      const waitSec = Math.ceil((PIN_RECOVERY_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      res.status(429).json({
        error: `Espera ${waitSec} segundos antes de pedir otro código.`,
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    pinRecoveryStore.set(user.uid, {
      codeHash: hashRecoveryCode(user.uid, code),
      expiresAt: now + PIN_RECOVERY_TTL_MS,
      attempts: 0,
      lastSentAt: now,
    });

    try {
      const mailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          from: getRecoveryFromEmail(),
          to: [user.email],
          subject: 'Tu código para restablecer el PIN de A Solas',
          text: `Hola,\n\nTu código de verificación para restablecer tu PIN en A Solas es: ${code}\n\nEste código vence en 10 minutos. Si no solicitaste este cambio, puedes ignorar este correo.`,
          html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:440px;margin:0 auto;padding:24px;background:#141016;color:#f7f2ee;border-radius:16px;border:1px solid #2b222e;"><h2 style="margin:0 0 12px;font-weight:600;color:#d6b26e;">A Solas</h2><p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Usa este código para restablecer tu PIN local:</p><div style="font-size:28px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;border-radius:12px;background:#1f1822;color:#ffffff;margin-bottom:16px;">${code}</div><p style="margin:0;font-size:12px;color:#b7a9b4;">Vence en 10 minutos. Si no pediste este código, ignora este correo.</p></div>`,
        }),
      });

      if (!mailResp.ok) {
        pinRecoveryStore.delete(user.uid);
        const errBody = await mailResp.text().catch(() => '');
        console.error('Resend PIN recovery error:', mailResp.status, errBody.slice(0, 200));
        res.status(502).json({
          error:
            'No pudimos enviar el correo de recuperación en este momento. Verifica tu configuración de correo o usa la verificación con Google.',
        });
        return;
      }

      const [localPart, domain] = user.email.split('@');
      const maskedEmail =
        localPart && domain
          ? `${localPart.slice(0, 2)}***@${domain}`
          : 'tu correo registrado';
      res.json({ ok: true, maskedEmail });
    } catch {
      pinRecoveryStore.delete(user.uid);
      res.status(502).json({
        error: 'No pudimos conectar con el servicio de correo. Intenta de nuevo o verifica con Google.',
      });
    }
  });

  app.post('/api/pin-recovery/verify', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Sesión no válida. Inicia sesión con Google.' });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
    if (rawCode.length !== 6) {
      res.status(400).json({ error: 'Ingresa el código de 6 dígitos que enviamos a tu correo.' });
      return;
    }

    const now = Date.now();
    const entry = pinRecoveryStore.get(user.uid);
    if (!entry || entry.expiresAt <= now) {
      pinRecoveryStore.delete(user.uid);
      res.status(400).json({ error: 'El código venció o no existe. Solicita uno nuevo.' });
      return;
    }

    if (entry.attempts >= PIN_RECOVERY_MAX_ATTEMPTS) {
      pinRecoveryStore.delete(user.uid);
      res.status(429).json({ error: 'Demasiados intentos. Solicita un código nuevo.' });
      return;
    }

    const expectedBuf = Buffer.from(entry.codeHash, 'hex');
    const providedBuf = Buffer.from(hashRecoveryCode(user.uid, rawCode), 'hex');
    const matches =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!matches) {
      entry.attempts += 1;
      pinRecoveryStore.set(user.uid, entry);
      const remaining = PIN_RECOVERY_MAX_ATTEMPTS - entry.attempts;
      res.status(400).json({
        error:
          remaining > 0
            ? `Código incorrecto. Te quedan ${remaining} intentos.`
            : 'Demasiados intentos. Solicita un código nuevo.',
      });
      return;
    }

    pinRecoveryStore.delete(user.uid);
    res.json({ ok: true });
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
          'El servicio de sugerencias con IA no está configurado en este entorno. Agrega GEMINI_API_KEY en Settings > Secrets o en las variables del servidor.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, timeout: 45000 },
    });

    const rawCategory = typeof req.body?.category === 'string' ? req.body.category.toUpperCase() : 'ALL';
    const category = VALID_CATEGORIES.includes(rawCategory as (typeof VALID_CATEGORIES)[number]) ? rawCategory : 'ALL';
    const intensity = typeof req.body?.intensity === 'string' ? req.body.intensity.slice(0, 40) : 'Media';
    const moodPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.slice(0, 300) : '';
    const existingTitles = Array.isArray(req.body?.existingTitles)
      ? req.body.existingTitles.filter((t: unknown): t is string => typeof t === 'string').slice(0, 12)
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
      `Responde SOLO con un arreglo JSON válido (sin markdown ni texto extra) de exactamente 3 propuestas íntimas originales, consensuales y elegantes para una pareja adulta en español latinoamericano.`,
      `Categoría: ${category} (${categoryLabels[category] ?? category}). Intensidad: ${intensity}.`,
      moodPrompt ? `Preferencia de la pareja: "${moodPrompt}".` : '',
      existingTitles.length > 0 ? `Evita repetir: ${existingTitles.join(', ')}.` : '',
      `Cada objeto debe tener exactamente estas llaves en formato breve y claro: "title" (máx 55 caracteres), "category" (BDSM|ROMANTICA|SENSORIAL|ROL|TANTRICO|FETICHES|ESCAPADAS), "intensity" (Suave|Media|Intensa), "description" (1-2 frases), "howToTry" (2 frases prácticas enfocadas en consentimiento), "visualCue" (pista breve de ambiente).`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: userPrompt,
        system_instruction:
          'Eres un curador experto en bienestar íntimo y conexión de pareja. Responde siempre en español latinoamericano neutro y natural (nunca uses modismos de España como vosotros, móvil, vale, ordenador o añadir). Devuelve exclusivamente JSON válido.',
        store: false,
        generation_config: {
          thinking_level: 'minimal',
          max_output_tokens: 600,
        },
      });

      const raw = extractInteractionText(
        interaction as {
          output_text?: string;
          outputs?: Array<{ type?: string; text?: string }>;
          steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
        }
      );
      const items = parseDiscoveredIdeas(raw, category);
      if (items.length === 0) {
        res.status(502).json({
          error: 'La IA no devolvió propuestas legibles en este intento. Prueba de nuevo.',
        });
        return;
      }
      res.json({ items });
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
      if (msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort')) {
        res.status(504).json({ error: 'La consulta tardó demasiado. Revisa tu conexión e intenta de nuevo.' });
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
