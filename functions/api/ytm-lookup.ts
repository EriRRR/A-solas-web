const YOUTUBE_ALLOWED_HOSTS = new Set([
  'music.youtube.com',
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: { ...CORS_HEADERS, 'Access-Control-Max-Age': '86400' } });
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const youtubeId = extractYouTubeVideoId(reqUrl.searchParams.get('url') || '');
  if (!youtubeId) {
    return jsonResponse(
      { error: 'Pega un enlace válido de YouTube Music o YouTube (ej. music.youtube.com/watch?v=...).' },
      400
    );
  }

  const youtubeUrl = `https://music.youtube.com/watch?v=${youtubeId}`;
  const oembedTarget = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${youtubeId}`
  )}&format=json`;

  try {
    const resp = await fetch(oembedTarget, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) {
      return jsonResponse({ youtubeId, youtubeUrl, title: '', artist: '' });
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
    return jsonResponse({
      youtubeId,
      youtubeUrl,
      title: title.slice(0, 140),
      artist: artist.slice(0, 120),
    });
  } catch {
    return jsonResponse({ youtubeId, youtubeUrl, title: '', artist: '' });
  }
}
