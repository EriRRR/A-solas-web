import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Link2,
  ListMusic,
  Loader2,
  Music2,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { addPlaylistTrack, deleteSubcollectionDoc } from '../../services/coupleService';
import type { ActiveRole, PlaylistTrack } from '../../types/asolas';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName: string;
  partnerName: string;
  tracks: PlaylistTrack[];
  onClose: () => void;
}

function extractClientYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'music.youtube.com' &&
      host !== 'www.youtube.com' &&
      host !== 'youtube.com' &&
      host !== 'm.youtube.com' &&
      host !== 'youtu.be'
    ) {
      return null;
    }
    let id = '';
    if (host === 'youtu.be') {
      id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v') || '';
    } else {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if ((segs[0] === 'shorts' || segs[0] === 'embed' || segs[0] === 'live') && segs[1]) {
        id = segs[1];
      }
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const PlaylistModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  tracks,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [ytInput, setYtInput] = useState('');
  const [youtubeId, setYoutubeId] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  const ytIds = useMemo(
    () =>
      tracks
        .map((t) => t.youtubeId)
        .filter((id): id is string => Boolean(id && /^[a-zA-Z0-9_-]{11}$/.test(id))),
    [tracks]
  );

  const queueUrl = useMemo(() => {
    if (ytIds.length < 2) return null;
    return `https://www.youtube.com/watch_videos?video_ids=${ytIds.slice(0, 50).join(',')}`;
  }, [ytIds]);

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === playingTrackId && t.youtubeId) || null,
    [tracks, playingTrackId]
  );

  const handleLookup = async (rawValue?: string) => {
    const target = (rawValue ?? ytInput).trim();
    if (!target) {
      setLookupMsg(null);
      return;
    }
    const localId = extractClientYouTubeId(target);
    if (!localId) {
      setLookupMsg('Pega un enlace válido de YouTube Music o YouTube.');
      return;
    }

    setLookingUp(true);
    setLookupMsg(null);
    setYoutubeId(localId);
    setYoutubeUrl(`https://music.youtube.com/watch?v=${localId}`);

    try {
      const resp = await fetch(`/api/ytm-lookup?url=${encodeURIComponent(target)}`);
      const data = (await resp.json()) as {
        youtubeId?: string;
        youtubeUrl?: string;
        title?: string;
        artist?: string;
        error?: string;
      };
      if (resp.ok && data.youtubeId) {
        setYoutubeId(data.youtubeId);
        setYoutubeUrl(data.youtubeUrl || `https://music.youtube.com/watch?v=${data.youtubeId}`);
        if (data.title && !title.trim()) setTitle(data.title);
        if (data.artist && !artist.trim()) setArtist(data.artist);
        if (data.title || data.artist) {
          setLookupMsg('¡Datos cargados desde YouTube Music!');
        } else {
          setLookupMsg('Enlace conectado. Completa el nombre y el artista.');
        }
      } else {
        setLookupMsg(data.error || 'Enlace conectado. Completa el nombre y el artista.');
      }
    } catch {
      setLookupMsg('Enlace conectado. Completa el nombre y el artista.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !artist.trim()) return;
    setSaving(true);
    try {
      const finalId = youtubeId || extractClientYouTubeId(ytInput) || '';
      const finalUrl = finalId ? youtubeUrl || `https://music.youtube.com/watch?v=${finalId}` : '';
      await addPlaylistTrack(
        coupleId,
        uid,
        title,
        artist,
        myRole,
        finalId ? { youtubeId: finalId, youtubeUrl: finalUrl } : undefined
      );
      setTitle('');
      setArtist('');
      setYtInput('');
      setYoutubeId('');
      setYoutubeUrl('');
      setLookupMsg(null);
    } finally {
      setSaving(false);
    }
  };

  const searchQueryUrl = `https://music.youtube.com/search?q=${encodeURIComponent(
    `${title} ${artist}`.trim() || 'musica romantica lenta'
  )}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Music2 className="w-5 h-5 text-[var(--as-gold)] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold leading-tight">Playlist Íntima</h3>
              <p className="text-[11px] text-[var(--as-muted)]">Conectada con YouTube Music</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar playlist"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {activeTrack && activeTrack.youtubeId && (
          <div className="rounded-xl border border-[var(--as-gold)]/40 bg-[var(--as-elevated)] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--as-border)]">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--as-text)] truncate">{activeTrack.title}</p>
                <p className="text-[11px] text-[var(--as-muted)] truncate">{activeTrack.artist}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={`https://music.youtube.com/watch?v=${activeTrack.youtubeId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 rounded-lg border border-[var(--as-border)] text-[10px] font-medium text-[var(--as-gold)] hover:bg-[var(--as-card)] flex items-center gap-1"
                >
                  <span>Abrir</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setPlayingTrackId(null)}
                  aria-label="Detener reproducción"
                  className="p-1.5 rounded-lg text-[var(--as-muted)] hover:text-[var(--as-text)]"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                title={`Reproduciendo ${activeTrack.title}`}
                src={`https://www.youtube-nocookie.com/embed/${activeTrack.youtubeId}?autoplay=1&rel=0`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        )}

        <form onSubmit={handleAdd} className="space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-[var(--as-muted)] flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5 text-[var(--as-gold)]" />
                <span>Enlace de YouTube Music (opcional)</span>
              </label>
              <a
                href={searchQueryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-medium text-[var(--as-gold)] hover:underline flex items-center gap-1"
              >
                <Search className="w-3 h-3" />
                <span>Buscar</span>
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={ytInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setYtInput(val);
                  if (!val.trim()) {
                    setYoutubeId('');
                    setYoutubeUrl('');
                    setLookupMsg(null);
                  }
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted && extractClientYouTubeId(pasted)) {
                    setTimeout(() => handleLookup(pasted), 60);
                  }
                }}
                placeholder="https://music.youtube.com/watch?v=..."
                className="flex-1 min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              />
              <button
                type="button"
                disabled={lookingUp || !ytInput.trim()}
                onClick={() => handleLookup()}
                className="min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:bg-[var(--as-bg)] disabled:opacity-50 px-3 text-[11px] font-semibold text-[var(--as-gold)] shrink-0 flex items-center gap-1"
              >
                {lookingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Buscar</span>
              </button>
            </div>
            {lookupMsg && (
              <p className="text-[11px] text-[var(--as-gold)]">{lookupMsg}</p>
            )}
          </div>

          <input
            type="text"
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nombre de la canción"
            className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
          />
          <div className="flex gap-2">
            <input
              type="text"
              required
              maxLength={120}
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Cantante / Artista"
              className="flex-1 min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[var(--as-crimson)] hover:opacity-95 disabled:opacity-60 px-4 text-xs font-semibold text-white flex items-center gap-1 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar</span>
            </button>
          </div>
        </form>

        {queueUrl && (
          <a
            href={queueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[42px] rounded-xl border border-[var(--as-gold)]/40 bg-[var(--as-gold)]/10 text-[var(--as-gold)] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[var(--as-gold)]/15 transition-colors"
          >
            <ListMusic className="w-4 h-4" />
            <span>Reproducir cola en YouTube ({ytIds.length} canciones)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}

        <div className="space-y-2 pt-2 border-t border-[var(--as-border)]">
          {tracks.length === 0 ? (
            <p className="text-xs text-[var(--as-muted)] text-center py-4">
              Guarden aquí canciones o peguen enlaces de YouTube Music para sus noches a solas.
            </p>
          ) : (
            tracks.map((t, idx) => {
              const hasYt = Boolean(t.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(t.youtubeId));
              const isPlaying = playingTrackId === t.id && hasYt;
              const openHref = hasYt
                ? `https://music.youtube.com/watch?v=${t.youtubeId}`
                : `https://music.youtube.com/search?q=${encodeURIComponent(`${t.title} ${t.artist}`)}`;
              return (
                <div
                  key={t.id}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
                    isPlaying
                      ? 'border-[var(--as-gold)]/60 bg-[var(--as-gold)]/10'
                      : 'border-[var(--as-border)] bg-[var(--as-elevated)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num text-xs text-[var(--as-gold)] w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--as-text)] truncate">{t.title}</p>
                      <p className="text-xs text-[var(--as-muted)] truncate">
                        {t.artist} · {t.addedByRole === myRole ? 'Mía' : 'Pareja'}
                        {hasYt ? ' · YouTube Music' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {hasYt && (
                      <button
                        type="button"
                        onClick={() => setPlayingTrackId(isPlaying ? null : t.id)}
                        aria-label={isPlaying ? 'Detener canción' : 'Reproducir aquí'}
                        className="p-2 rounded-lg text-[var(--as-gold)] hover:bg-[var(--as-card)]"
                      >
                        {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-4 h-4" />}
                      </button>
                    )}
                    <a
                      href={openHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={hasYt ? 'Abrir en YouTube Music' : 'Buscar en YouTube Music'}
                      title={hasYt ? 'Abrir en YouTube Music' : 'Buscar en YouTube Music'}
                      className="p-2 rounded-lg text-[var(--as-muted)] hover:text-[var(--as-gold)] hover:bg-[var(--as-card)]"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        if (playingTrackId === t.id) setPlayingTrackId(null);
                        deleteSubcollectionDoc(coupleId, 'playlistTracks', t.id);
                      }}
                      aria-label="Quitar canción"
                      className="p-2 text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
