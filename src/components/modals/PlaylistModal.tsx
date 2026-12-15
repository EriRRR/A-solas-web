import React, { useState } from 'react';
import { Music2, Plus, Trash2, X } from 'lucide-react';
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

export const PlaylistModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  myName,
  partnerName,
  tracks,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !artist.trim()) return;
    setSaving(true);
    try {
      await addPlaylistTrack(coupleId, uid, title, artist, myRole);
      setTitle('');
      setArtist('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music2 className="w-5 h-5 text-[var(--as-gold)]" />
            <h3 className="font-display text-2xl font-semibold">Playlist Íntima</h3>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="space-y-2.5">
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
              className="min-h-[44px] rounded-xl bg-[var(--as-crimson)] px-4 text-xs font-semibold text-white flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Añadir</span>
            </button>
          </div>
        </form>

        <div className="space-y-2 pt-2 border-t border-[var(--as-border)]">
          {tracks.length === 0 ? (
            <p className="text-xs text-[var(--as-muted)] text-center py-4">
              Guarden aquí las canciones que marcan sus noches a solas.
            </p>
          ) : (
            tracks.map((t, idx) => (
              <div
                key={t.id}
                className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-num text-xs text-[var(--as-gold)] w-5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--as-text)] truncate">{t.title}</p>
                    <p className="text-xs text-[var(--as-muted)] truncate">
                      {t.artist} · {t.addedByRole === myRole ? myName.split(' ')[0] : partnerName.split(' ')[0]}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => deleteSubcollectionDoc(coupleId, 'playlistTracks', t.id)}
                  aria-label="Quitar canción"
                  className="p-2 text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)] shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
