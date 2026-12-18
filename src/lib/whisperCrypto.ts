const ENVELOPE_PREFIX = 'ENC1:';
const PBKDF2_ITERATIONS = 120000;

interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-GCM';
  p: boolean;
  s: string;
  iv: string;
  m?: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isEncryptedEnvelope(value?: string | null): boolean {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

function parseEnvelope(encoded: string): EncryptedEnvelope {
  const jsonStr = encoded.slice(ENVELOPE_PREFIX.length);
  const parsed = JSON.parse(jsonStr) as EncryptedEnvelope;
  if (!parsed || parsed.v !== 1 || parsed.alg !== 'AES-GCM' || !parsed.s || !parsed.iv || !parsed.ct) {
    throw new Error('Formato cifrado no válido.');
  }
  return parsed;
}

function encodeEnvelope(env: EncryptedEnvelope): string {
  return `${ENVELOPE_PREFIX}${JSON.stringify(env)}`;
}

async function deriveAesKey(
  coupleId: string,
  salt: Uint8Array,
  passphrase?: string
): Promise<CryptoKey> {
  const secretInput = passphrase && passphrase.trim()
    ? `asolas-whisper-v1::${coupleId}::${passphrase.trim()}`
    : `asolas-whisper-v1::${coupleId}`;
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretInput),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptWhisperBytes(
  plainBytes: Uint8Array,
  coupleId: string,
  options?: { passphrase?: string; mimeType?: string }
): Promise<{ payload: string; hasPassphrase: boolean }> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Tu navegador no admite cifrado seguro (Web Crypto API).');
  }
  const cleanPass = options?.passphrase?.trim() || '';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(coupleId, salt, cleanPass);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    plainBytes as unknown as BufferSource
  );
  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: 'AES-GCM',
    p: Boolean(cleanPass),
    s: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ...(options?.mimeType ? { m: options.mimeType.slice(0, 64) } : {}),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
  return {
    payload: encodeEnvelope(envelope),
    hasPassphrase: Boolean(cleanPass),
  };
}

export async function decryptWhisperBytes(
  encoded: string,
  coupleId: string,
  passphrase?: string
): Promise<{ bytes: Uint8Array; mimeType?: string; usedPassphrase: boolean }> {
  const env = parseEnvelope(encoded);
  const salt = base64ToBytes(env.s);
  const iv = base64ToBytes(env.iv);
  const ciphertext = base64ToBytes(env.ct);
  const key = await deriveAesKey(coupleId, salt, env.p ? passphrase : '');
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    ciphertext as unknown as BufferSource
  );
  return {
    bytes: new Uint8Array(plainBuf),
    mimeType: env.m,
    usedPassphrase: env.p,
  };
}

export async function encryptWhisperText(
  plainText: string,
  coupleId: string,
  passphrase?: string
): Promise<{ payload: string; hasPassphrase: boolean }> {
  const bytes = new TextEncoder().encode(plainText.trim().slice(0, 1000));
  return encryptWhisperBytes(bytes, coupleId, { passphrase });
}

export async function decryptWhisperText(
  encoded: string,
  coupleId: string,
  passphrase?: string
): Promise<string> {
  if (!isEncryptedEnvelope(encoded)) return encoded;
  const { bytes } = await decryptWhisperBytes(encoded, coupleId, passphrase);
  return new TextDecoder().decode(bytes);
}

export async function encryptWhisperAudio(
  blob: Blob,
  coupleId: string,
  passphrase?: string
): Promise<{ payload: string; hasPassphrase: boolean; mimeType: string }> {
  const buffer = await blob.arrayBuffer();
  const mimeType = (blob.type || 'audio/webm').split(';')[0].trim().slice(0, 64);
  const { payload, hasPassphrase } = await encryptWhisperBytes(new Uint8Array(buffer), coupleId, {
    passphrase,
    mimeType,
  });
  return { payload, hasPassphrase, mimeType };
}

export async function decryptWhisperAudio(
  encoded: string,
  coupleId: string,
  passphrase?: string,
  fallbackMime = 'audio/webm'
): Promise<{ objectUrl: string; mimeType: string }> {
  if (!isEncryptedEnvelope(encoded)) {
    return { objectUrl: encoded, mimeType: fallbackMime };
  }
  const { bytes, mimeType } = await decryptWhisperBytes(encoded, coupleId, passphrase);
  const finalMime = mimeType || fallbackMime;
  const blob = new Blob([bytes as unknown as BlobPart], { type: finalMime });
  return {
    objectUrl: URL.createObjectURL(blob),
    mimeType: finalMime,
  };
}
