import React, { useMemo, useState } from 'react';
import { Check, EyeOff, Lock, Pencil, Plus, Search, Share2, Trash2, X } from 'lucide-react';
import type { CompressedPhotoResult } from '../lib/imageCompression';
import {
  extractPresetKey,
  mergePhotoAndPreset,
  stripPresetTokens,
} from '../lib/referenceMedia';
import {
  addFantasy,
  addPrivateFantasy,
  deletePrivateFantasy,
  updatePrivateFantasy,
} from '../services/coupleService';
import type { ActiveRole, FantasyMood, PrivateFantasy } from '../types/asolas';
import { LazyPhotoStrip, PhotoAttachmentInput } from './PhotoAttachments';
import { ReferenceBanner, ReferenceVisualPicker } from './ReferenceVisual';

interface Props {
  uid: string;
  privateFantasies: PrivateFantasy[];
  coupleId?: string;
  myRole?: ActiveRole;
  sharedTitles?: Set<string>;
}

const MOOD_LABELS: Record<FantasyMood, string> = {
  SUAVE: 'Suave',
  APASIONADA: 'Apasionada',
  ATREVIDA: 'Atrevida',
  ROL: 'Rol',
  LUGAR: 'Lugar',
};

export const PrivateFantasiesPanel: React.FC<Props> = ({
  uid,
  privateFantasies,
  coupleId,
  myRole,
  sharedTitles,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<PrivateFantasy | null>(null);
  const [title, setTitle] = useState('');
  const [mood, setMood] = useState<FantasyMood>('APASIONADA');
  const [scenario, setScenario] = useState('');
  const [selectedPresetKey, setSelectedPresetKey] = useState<string | null>(null);
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<CompressedPhotoResult[]>([]);
  const [saving, setSaving] = useState(false);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [justSharedIds, setJustSharedIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [moodFilter, setMoodFilter] = useState<'ALL' | FantasyMood>('ALL');

  const filteredPrivate = useMemo(() => {
    const q = search.trim().toLowerCase();
    return privateFantasies.filter((pf) => {
      if (moodFilter !== 'ALL' && pf.mood !== moodFilter) return false;
      if (q) {
        const hay = `${pf.title} ${pf.scenario || ''} ${MOOD_LABELS[pf.mood] || pf.mood}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [privateFantasies, search, moodFilter]);

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setMood('APASIONADA');
    setScenario('');
    setSelectedPresetKey(null);
    setExistingPhotos([]);
    setNewPhotos([]);
    setShowModal(true);
  };

  const openEditModal = (item: PrivateFantasy) => {
    setEditingItem(item);
    setTitle(item.title);
    setMood(item.mood);
    setScenario(item.scenario || '');
    setSelectedPresetKey(extractPresetKey(item.photoFileNames));
    setExistingPhotos(stripPresetTokens(item.photoFileNames));
    setNewPhotos([]);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const mergedPhotos = mergePhotoAndPreset(
        [...existingPhotos, ...newPhotos.map((p) => p.fileName)],
        selectedPresetKey,
        4
      );
      if (editingItem) {
        await updatePrivateFantasy(uid, editingItem.id, {
          title,
          mood,
          scenario,
          photoFileNames: mergedPhotos,
        });
      } else {
        await addPrivateFantasy(uid, {
          title,
          mood,
          scenario,
          photoFileNames: mergedPhotos,
        });
      }
      setShowModal(false);
      setEditingItem(null);
      setTitle('');
      setScenario('');
      setSelectedPresetKey(null);
      setExistingPhotos([]);
      setNewPhotos([]);
    } finally {
      setSaving(false);
    }
  };

  const handleShareToCouple = async (pf: PrivateFantasy, secretMode: boolean) => {
    if (!coupleId || !myRole || sharingId) return;
    setSharingId(pf.id);
    try {
      await addFantasy(coupleId, uid, {
        title: pf.title,
        scenario: pf.scenario || '',
        mood: pf.mood,
        partnerOneInterest: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
        partnerTwoInterest: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
        secretMode,
        matched: false,
        photoFileNames: pf.photoFileNames || [],
      });
      setJustSharedIds((prev) => ({ ...prev, [pf.id]: true }));
    } finally {
      setSharingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
            <h2 className="font-display text-2xl font-semibold text-[var(--as-text)]">
              Mis fantasías privadas
            </h2>
          </div>
          <p className="text-xs text-[var(--as-muted)] mt-0.5 leading-relaxed">
            Este espacio es solo tuyo. Todo lo que guardes aquí se conserva aunque te unas, cambies o te desvincules de una pareja.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar</span>
        </button>
      </div>

      {privateFantasies.length === 0 ? (
        <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2">
          <p className="font-display text-xl text-[var(--as-text)]">Tu espacio privado está listo</p>
          <p className="text-xs text-[var(--as-muted)] max-w-md mx-auto leading-relaxed">
            Guarda aquí ideas, escenarios y deseos personales. Cada entrada genera una imagen de referencia según su título, detalles y categoría, o puedes adjuntar una propia.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--as-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en mis privadas..."
              className="w-full min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-10 pr-10 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--as-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(['ALL', 'SUAVE', 'APASIONADA', 'ATREVIDA', 'ROL', 'LUGAR'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMoodFilter(m)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  moodFilter === m
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                }`}
              >
                {m === 'ALL' ? 'Todas' : MOOD_LABELS[m]}
              </button>
            ))}
          </div>

          {filteredPrivate.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 text-center space-y-2.5">
              <p className="text-sm font-medium text-[var(--as-text)]">No hay privadas con ese filtro</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setMoodFilter('ALL');
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-gold)]"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredPrivate.map((pf) => {
            const alreadyShared =
              Boolean(justSharedIds[pf.id]) ||
              Boolean(sharedTitles?.has(pf.title.trim().toLowerCase()));
            const isBusySharing = sharingId === pf.id;
            const realPhotos = stripPresetTokens(pf.photoFileNames);

            return (
              <article
                key={pf.id}
                className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <ReferenceBanner
                    title={pf.title}
                    details={pf.scenario}
                    category={pf.mood}
                    photoFileNames={pf.photoFileNames}
                  />

                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                          <span className="text-[var(--as-gold)] font-medium">{MOOD_LABELS[pf.mood] || pf.mood}</span>
                          <span aria-hidden="true">·</span>
                          <span>Solo tú</span>
                        </div>
                        <h3 className="text-base font-semibold text-[var(--as-text)] mt-1 break-words">{pf.title}</h3>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(pf)}
                          aria-label="Editar fantasía privada"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-gold)]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePrivateFantasy(uid, pf.id)}
                          aria-label="Eliminar fantasía privada"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {pf.scenario && (
                      <p className="text-xs text-[var(--as-muted)] leading-relaxed break-words">{pf.scenario}</p>
                    )}
                    {realPhotos.length > 1 && <LazyPhotoStrip fileNames={realPhotos.slice(1)} />}
                  </div>
                </div>

                {coupleId && myRole && (
                  <div className="pt-2.5 border-t border-[var(--as-border)]/70 flex flex-wrap items-center justify-between gap-2">
                    {alreadyShared ? (
                      <span className="text-xs text-[var(--as-gold)] flex items-center gap-1.5 font-medium">
                        <Check className="w-3.5 h-3.5" />
                        <span>Compartida en pareja</span>
                      </span>
                    ) : (
                      <>
                        <span className="text-[11px] text-[var(--as-subtle)]">Proponer en pareja:</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusySharing}
                            onClick={() => handleShareToCouple(pf, true)}
                            className="min-h-[36px] rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-2.5 text-xs font-medium text-[var(--as-text)] flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                          >
                            <EyeOff className="w-3.5 h-3.5 text-[var(--as-gold)]" />
                            <span>En secreto</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusySharing}
                            onClick={() => handleShareToCouple(pf, false)}
                            className="min-h-[36px] rounded-lg bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-2.5 text-xs font-medium text-white flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Abierta</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
            </div>
          )}
        </div>
      )}

      {showModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowModal(false);
              setEditingItem(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 sm:p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">
                {editingItem ? 'Editar fantasía privada' : 'Nueva fantasía privada'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setEditingItem(null);
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Título</label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Esposas de cuero y aceite tibio"
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Categoría / Tono</label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value as FantasyMood)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="SUAVE">Suave</option>
                <option value="APASIONADA">Apasionada</option>
                <option value="ATREVIDA">Atrevida</option>
                <option value="ROL">Rol</option>
                <option value="LUGAR">Lugar</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Escenario o detalles privados</label>
              <textarea
                rows={3}
                maxLength={1200}
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
                placeholder="Solo tú verás esto hasta que decidas compartirlo..."
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
              />
            </div>

            <ReferenceVisualPicker
              title={title}
              details={scenario}
              category={mood}
              selectedPresetKey={selectedPresetKey}
              onSelectPresetKey={setSelectedPresetKey}
              existingPhotoNames={existingPhotos}
              newPhotos={newPhotos}
            />

            {existingPhotos.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--as-muted)]">Fotos guardadas</p>
                <div className="flex flex-wrap gap-2">
                  {existingPhotos.map((fileName) => (
                    <div
                      key={fileName}
                      className="flex items-center gap-1.5 rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2.5 py-1 text-[11px] text-[var(--as-text)]"
                    >
                      <span className="max-w-[140px] truncate">{fileName}</span>
                      <button
                        type="button"
                        onClick={() => setExistingPhotos((prev) => prev.filter((f) => f !== fileName))}
                        aria-label="Quitar foto"
                        className="text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <PhotoAttachmentInput
              photos={newPhotos}
              onChange={setNewPhotos}
              maxPhotos={Math.max(0, 4 - existingPhotos.length)}
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editingItem ? 'Guardar cambios' : 'Guardar en privado'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
