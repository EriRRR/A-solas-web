import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Lock,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { CompressedPhotoResult } from '../lib/imageCompression';
import {
  extractPresetKey,
  mergePhotoAndPreset,
  pickNextPresetKey,
  resolveReferenceVisual,
  stripPresetTokens,
} from '../lib/referenceMedia';
import {
  addPrivateWishlistItem,
  addWishlistItem,
  deletePrivateWishlistItem,
  updatePrivateWishlistItem,
} from '../services/coupleService';
import type {
  ActiveRole,
  InitiatorRole,
  PrivateWishlistItem,
  WishlistCategory,
} from '../types/asolas';
import { LazyPhotoStrip, PhotoAttachmentInput } from './PhotoAttachments';
import { ReferenceBanner, ReferenceVisualPicker } from './ReferenceVisual';

interface Props {
  uid: string;
  items: PrivateWishlistItem[];
  coupleId?: string;
  myRole?: ActiveRole;
  sharedTitles?: Set<string>;
}

const CATEGORIES: Array<{ id: 'ALL' | WishlistCategory; label: string }> = [
  { id: 'ALL', label: 'Todo' },
  { id: 'ROMANCE', label: 'Romance' },
  { id: 'JUEGOS', label: 'Juegos' },
  { id: 'SENSORIAL', label: 'Sensorial' },
  { id: 'LUGARES', label: 'Lugares' },
  { id: 'FANTASIAS', label: 'Fantasías' },
  { id: 'OTRO', label: 'Otro' },
];

export const PrivateWishlistPanel: React.FC<Props> = ({
  uid,
  items,
  coupleId,
  myRole,
  sharedTitles,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | WishlistCategory>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<PrivateWishlistItem | null>(null);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [itemCategory, setItemCategory] = useState<WishlistCategory>('ROMANCE');
  const [selectedPresetKey, setSelectedPresetKey] = useState<string | null>(null);
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<CompressedPhotoResult[]>([]);
  const [saving, setSaving] = useState(false);
  const [reloadingIds, setReloadingIds] = useState<Record<string, boolean>>({});
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [justSharedIds, setJustSharedIds] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (q) {
        const hay = `${item.title} ${item.notes || ''} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, category]);

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setNotes('');
    setItemCategory('ROMANCE');
    setSelectedPresetKey(null);
    setExistingPhotos([]);
    setNewPhotos([]);
    setShowModal(true);
  };

  const openEditModal = (item: PrivateWishlistItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setNotes(item.notes || '');
    setItemCategory(item.category);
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
        5
      );
      if (editingItem) {
        await updatePrivateWishlistItem(uid, editingItem.id, {
          title,
          notes,
          category: itemCategory,
          photoFileNames: mergedPhotos,
        });
      } else {
        await addPrivateWishlistItem(uid, {
          title,
          notes,
          category: itemCategory,
          completed: false,
          completedCount: 0,
          photoFileNames: mergedPhotos,
        });
      }
      setShowModal(false);
      setEditingItem(null);
      setTitle('');
      setNotes('');
      setSelectedPresetKey(null);
      setExistingPhotos([]);
      setNewPhotos([]);
    } finally {
      setSaving(false);
    }
  };

  const handleReloadImage = async (item: PrivateWishlistItem) => {
    if (reloadingIds[item.id]) return;
    setReloadingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const resolved = resolveReferenceVisual({
        title: item.title,
        details: item.notes,
        category: item.category,
        photoFileNames: item.photoFileNames,
      });
      const nextKey = pickNextPresetKey(resolved.presetKey);
      const mergedPhotos = mergePhotoAndPreset(
        stripPresetTokens(item.photoFileNames),
        nextKey,
        5
      );
      await updatePrivateWishlistItem(uid, item.id, { photoFileNames: mergedPhotos });
    } finally {
      setReloadingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const handleToggleCompleted = async (item: PrivateWishlistItem) => {
    const nextCompleted = !item.completed;
    await updatePrivateWishlistItem(uid, item.id, {
      completed: nextCompleted,
      completedCount: nextCompleted ? item.completedCount + 1 : item.completedCount,
    });
  };

  const handleShareToCouple = async (item: PrivateWishlistItem) => {
    if (!coupleId || !myRole || sharingId) return;
    setSharingId(item.id);
    try {
      await addWishlistItem(coupleId, uid, {
        title: item.title,
        notes: item.notes || '',
        category: item.category,
        myConsent: 'ACCEPT',
        partnerConsent: 'NEGOTIABLE',
        proposedBy: myRole as InitiatorRole,
        completed: item.completed,
        completedCount: item.completedCount,
        photoFileNames: item.photoFileNames || [],
      });
      setJustSharedIds((prev) => ({ ...prev, [item.id]: true }));
    } finally {
      setSharingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
            <h3 className="font-display text-2xl font-semibold text-[var(--as-text)]">
              Mi lista privada
            </h3>
          </div>
          <p className="text-xs text-[var(--as-muted)] mt-0.5 leading-relaxed">
            Solo tú ves esta lista. No se comparte al vincularse a menos que decidas pasar un deseo a la lista compartida.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[40px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2.5">
          <p className="font-display text-xl text-[var(--as-text)]">Tu lista personal está vacía</p>
          <p className="text-xs text-[var(--as-muted)] max-w-md mx-auto leading-relaxed">
            Anota aquí deseos, compras, lugares o ideas que solo quieras ver tú. Puedes cambiar su imagen con el botón Recargar o adjuntar fotos locales.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--as-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en mi lista privada..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-10 pr-10 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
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
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  category === c.id
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 text-center space-y-2.5">
              <p className="text-sm font-medium text-[var(--as-text)]">Sin elementos con ese filtro</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('ALL');
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-gold)]"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filtered.map((item) => {
                const alreadyShared =
                  Boolean(justSharedIds[item.id]) ||
                  Boolean(sharedTitles?.has(item.title.trim().toLowerCase()));
                const realPhotos = stripPresetTokens(item.photoFileNames);
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <ReferenceBanner
                        title={item.title}
                        details={item.notes}
                        category={item.category}
                        photoFileNames={item.photoFileNames}
                        onReload={() => handleReloadImage(item)}
                        reloading={Boolean(reloadingIds[item.id])}
                      />

                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                            <span className="text-[var(--as-gold)] font-medium">{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>Solo tú</span>
                            {item.completedCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num">{item.completedCount}×</span>
                              </>
                            )}
                          </div>
                          <h4
                            className={`text-base font-semibold mt-1 break-words ${
                              item.completed ? 'line-through text-[var(--as-subtle)]' : 'text-[var(--as-text)]'
                            }`}
                          >
                            {item.title}
                          </h4>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {item.completed && (
                            <button
                              type="button"
                              onClick={() =>
                                updatePrivateWishlistItem(uid, item.id, {
                                  completedCount: item.completedCount + 1,
                                })
                              }
                              aria-label="Sumar una vez más"
                              className="min-w-[38px] min-h-[38px] px-2 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-mono-num font-semibold text-[var(--as-gold)]"
                            >
                              +1
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleCompleted(item)}
                            aria-label={item.completed ? 'Marcar pendiente' : 'Marcar cumplido'}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--as-gold)] hover:bg-[var(--as-elevated)]"
                          >
                            {item.completed ? (
                              <CheckCircle2 className="w-5 h-5 text-[var(--as-gold)]" />
                            ) : (
                              <Circle className="w-5 h-5 text-[var(--as-subtle)]" />
                            )}
                          </button>
                        </div>
                      </div>

                      {item.notes && (
                        <p className="text-xs text-[var(--as-muted)] leading-relaxed break-words">
                          {item.notes}
                        </p>
                      )}
                      {realPhotos.length > 1 && <LazyPhotoStrip fileNames={realPhotos.slice(1)} />}
                    </div>

                    <div className="pt-2 border-t border-[var(--as-border)]/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label="Editar deseo privado"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-gold)]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePrivateWishlistItem(uid, item.id)}
                          aria-label="Eliminar deseo privado"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {coupleId && myRole && (
                        alreadyShared ? (
                          <span className="text-xs text-[var(--as-gold)] flex items-center gap-1 font-medium">
                            <Check className="w-3.5 h-3.5" />
                            <span>En compartida</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={sharingId === item.id}
                            onClick={() => handleShareToCouple(item)}
                            className="min-h-[36px] rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-2.5 text-xs font-medium text-[var(--as-text)] flex items-center gap-1.5 disabled:opacity-60"
                          >
                            <Share2 className="w-3.5 h-3.5 text-[var(--as-gold)]" />
                            <span>Pasar a compartida</span>
                          </button>
                        )
                      )}
                    </div>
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
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">
                {editingItem ? 'Editar deseo privado' : 'Nuevo deseo privado'}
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
                placeholder="Ej. Probar aceite tibio de vainilla"
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Categoría</label>
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as WishlistCategory)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                {CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Notas privadas (opcional)</label>
              <textarea
                rows={3}
                maxLength={800}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Solo tú verás esta nota..."
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
              />
            </div>

            <ReferenceVisualPicker
              title={title}
              details={notes}
              category={itemCategory}
              selectedPresetKey={selectedPresetKey}
              onSelectPresetKey={setSelectedPresetKey}
              existingPhotoNames={existingPhotos}
              newPhotos={newPhotos}
            />

            {editingItem && existingPhotos.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs text-[var(--as-muted)]">Fotos guardadas</span>
                <div className="flex flex-wrap gap-2">
                  {existingPhotos.map((name) => (
                    <div
                      key={name}
                      className="flex items-center gap-1.5 rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--as-text)]"
                    >
                      <span className="max-w-[140px] truncate">{name}</span>
                      <button
                        type="button"
                        onClick={() => setExistingPhotos((prev) => prev.filter((n) => n !== name))}
                        aria-label={`Quitar ${name}`}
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
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white transition-colors"
            >
              {saving ? 'Guardando...' : editingItem ? 'Guardar cambios' : 'Guardar en mi lista privada'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
