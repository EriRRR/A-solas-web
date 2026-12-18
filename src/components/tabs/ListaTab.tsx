import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Circle,
  Dices,
  Flame,
  Gift,
  Heart,
  Lock,
  Music2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveRole,
  ConsentState,
  InitiatorRole,
  PrivateWishlistItem,
  WishlistCategory,
  WishlistItem,
} from '../../types/asolas';
import {
  addWishlistItem,
  deleteSubcollectionDoc,
  persistPhotosForSubmission,
  updateWishlistItem,
} from '../../services/coupleService';
import type { CompressedPhotoResult } from '../../lib/imageCompression';
import {
  extractPresetKey,
  mergePhotoAndPreset,
  pickNextPresetKey,
  resolveReferenceVisual,
  stripPresetTokens,
} from '../../lib/referenceMedia';
import { LazyPhotoStrip, PhotoAttachmentInput } from '../PhotoAttachments';
import { PrivateWishlistPanel } from '../PrivateWishlistPanel';
import { ReferenceBanner, ReferenceVisualPicker } from '../ReferenceVisual';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName: string;
  partnerName: string;
  items: WishlistItem[];
  privateItems?: PrivateWishlistItem[];
  unreadSignalsCount: number;
  unreadFlashCount: number;
  dailyAnsweredByMe: boolean;
  matchCount?: number;
  onOpenSignals: () => void;
  onOpenDailyCard: () => void;
  onOpenFlash: () => void;
  onOpenPlaylist: () => void;
  onOpenRoulette: () => void;
  onOpenMatch?: () => void;
  onGoToCoupons: () => void;
  onGoToPoses: () => void;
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

const CONSENT_LABELS: Record<ConsentState, string> = {
  ACCEPT: 'Sí, quiero',
  NEGOTIABLE: 'Negociable',
  DECLINE: 'Paso',
};

export const ListaTab: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  myName,
  partnerName,
  items,
  privateItems = [],
  unreadSignalsCount,
  unreadFlashCount,
  dailyAnsweredByMe,
  matchCount = 0,
  onOpenSignals,
  onOpenDailyCard,
  onOpenFlash,
  onOpenPlaylist,
  onOpenRoulette,
  onOpenMatch,
  onGoToCoupons,
  onGoToPoses,
}) => {
  const [listScope, setListScope] = useState<'shared' | 'private'>('shared');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | WishlistCategory>('ALL');
  const [consentFilter, setConsentFilter] = useState<'ALL' | 'MATCH' | 'OPEN' | 'DONE'>('ALL');
  const [sortBy, setSortBy] = useState<'DEFAULT' | 'AZ' | 'MOST_DONE'>('DEFAULT');
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<WishlistItem | null>(null);
  const [reloadingImageIds, setReloadingImageIds] = useState<Record<string, boolean>>({});

  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newCategory, setNewCategory] = useState<WishlistCategory>('ROMANCE');
  const [newMyConsent, setNewMyConsent] = useState<ConsentState>('ACCEPT');
  const [selectedPresetKey, setSelectedPresetKey] = useState<string | null>(null);
  const [existingPhotoNames, setExistingPhotoNames] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<CompressedPhotoResult[]>([]);
  const [saving, setSaving] = useState(false);

  const sharedTitleSet = useMemo(
    () => new Set(items.map((i) => i.title.trim().toLowerCase())),
    [items]
  );

  const handleReloadItemImage = async (item: WishlistItem) => {
    if (reloadingImageIds[item.id]) return;
    setReloadingImageIds((prev) => ({ ...prev, [item.id]: true }));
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
      await updateWishlistItem(coupleId, item.id, { photoFileNames: mergedPhotos });
    } finally {
      setReloadingImageIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  const getConsentsForViewer = (item: WishlistItem) => {
    const iAmCreator = item.userId === uid;
    return {
      mine: iAmCreator ? item.myConsent : item.partnerConsent,
      theirs: iAmCreator ? item.partnerConsent : item.myConsent,
      iAmCreator,
    };
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.notes || '').toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      const { mine, theirs } = getConsentsForViewer(item);
      if (consentFilter === 'MATCH') {
        return mine === 'ACCEPT' && theirs === 'ACCEPT';
      }
      if (consentFilter === 'OPEN') {
        return !item.completed && mine !== 'DECLINE' && theirs !== 'DECLINE';
      }
      if (consentFilter === 'DONE') {
        return item.completed;
      }
      return true;
    });
    if (sortBy === 'AZ') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, 'es'));
    }
    if (sortBy === 'MOST_DONE') {
      return [...list].sort((a, b) => (b.completedCount || 0) - (a.completedCount || 0));
    }
    return list;
  }, [items, search, category, consentFilter, sortBy, uid]);

  const hasActiveFilters = Boolean(search.trim()) || category !== 'ALL' || consentFilter !== 'ALL';
  const clearFilters = () => {
    setSearch('');
    setCategory('ALL');
    setConsentFilter('ALL');
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setNewTitle('');
    setNewNotes('');
    setNewCategory('ROMANCE');
    setNewMyConsent('ACCEPT');
    setSelectedPresetKey(null);
    setExistingPhotoNames([]);
    setNewPhotos([]);
    setShowAdd(true);
  };

  const openEditModal = (item: WishlistItem) => {
    setEditingItem(item);
    setNewTitle(item.title);
    setNewNotes(item.notes || '');
    setNewCategory(item.category);
    setSelectedPresetKey(extractPresetKey(item.photoFileNames));
    setExistingPhotoNames(stripPresetTokens(item.photoFileNames));
    setNewPhotos([]);
    setShowAdd(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    try {
      const savedPhotoTokens = await persistPhotosForSubmission(newPhotos, coupleId, uid);
      const mergedPhotos = mergePhotoAndPreset(
        [...existingPhotoNames, ...savedPhotoTokens],
        selectedPresetKey,
        5
      );
      if (editingItem) {
        await updateWishlistItem(coupleId, editingItem.id, {
          title: newTitle.trim().slice(0, 140),
          notes: newNotes.trim().slice(0, 800),
          category: newCategory,
          photoFileNames: mergedPhotos,
        });
      } else {
        await addWishlistItem(coupleId, uid, {
          title: newTitle,
          notes: newNotes,
          category: newCategory,
          myConsent: newMyConsent,
          partnerConsent: 'NEGOTIABLE',
          proposedBy: myRole as InitiatorRole,
          completed: false,
          completedCount: 0,
          photoFileNames: mergedPhotos,
        });
      }
      setEditingItem(null);
      setNewTitle('');
      setNewNotes('');
      setSelectedPresetKey(null);
      setExistingPhotoNames([]);
      setNewPhotos([]);
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSetMyConsent = async (item: WishlistItem, next: ConsentState) => {
    const { iAmCreator } = getConsentsForViewer(item);
    await updateWishlistItem(
      coupleId,
      item.id,
      iAmCreator ? { myConsent: next } : { partnerConsent: next }
    );
  };

  const handleToggleCompleted = async (item: WishlistItem) => {
    const nextCompleted = !item.completed;
    await updateWishlistItem(coupleId, item.id, {
      completed: nextCompleted,
      completedCount: nextCompleted ? item.completedCount + 1 : item.completedCount,
    });
  };

  const quickActions = [
    {
      id: 'signal',
      label: 'Señal en casa',
      sub: unreadSignalsCount > 0 ? `${unreadSignalsCount} activa` : 'Aviso vivo',
      icon: BellRing,
      accent: unreadSignalsCount > 0,
      onClick: onOpenSignals,
    },
    {
      id: 'daily',
      label: 'Carta del día',
      sub: dailyAnsweredByMe ? 'Tu respuesta lista' : 'Por responder',
      icon: Sparkles,
      accent: !dailyAnsweredByMe,
      onClick: onOpenDailyCard,
    },
    {
      id: 'flash',
      label: 'Susurros',
      sub: unreadFlashCount > 0 ? `${unreadFlashCount} cifrado` : 'Voz efímera',
      icon: Flame,
      accent: unreadFlashCount > 0,
      onClick: onOpenFlash,
    },
    {
      id: 'playlist',
      label: 'Playlist Íntima',
      sub: 'Música en pareja',
      icon: Music2,
      accent: false,
      onClick: onOpenPlaylist,
    },
    {
      id: 'coupons',
      label: 'Cupones',
      sub: 'Cupones de pareja',
      icon: Gift,
      accent: false,
      onClick: onGoToCoupons,
    },
    {
      id: 'poses',
      label: 'Poses',
      sub: 'Catálogo ilustrado',
      icon: Heart,
      accent: false,
      onClick: onGoToPoses,
    },
    {
      id: 'roulette',
      label: 'Juegos y ruleta',
      sub: 'Ruleta, dados y retos',
      icon: Dices,
      accent: false,
      onClick: onOpenRoulette,
    },
    ...(onOpenMatch
      ? [
          {
            id: 'match',
            label: 'Match privado',
            sub: matchCount > 0 ? `${matchCount} coincidencia${matchCount === 1 ? '' : 's'}` : 'Votar en secreto',
            icon: Heart,
            accent: matchCount > 0,
            onClick: onOpenMatch,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Quick Actions Strip */}
      <section aria-label="Accesos rápidos">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="font-display text-2xl font-semibold text-[var(--as-text)]">Para hoy</h2>
          {listScope === 'shared' && (
            <button
              onClick={openCreateModal}
              className="min-h-[40px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo deseo</span>
            </button>
          )}
        </div>

        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 md:grid md:grid-cols-4 lg:grid-cols-8">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                onClick={act.onClick}
                className={`min-w-[132px] md:min-w-0 rounded-2xl border p-3 text-left transition-colors shrink-0 flex flex-col justify-between gap-2 ${
                  act.accent
                    ? 'border-[var(--as-crimson)]/60 bg-[var(--as-card)]'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon className={`w-4 h-4 ${act.accent ? 'text-[var(--as-crimson-bright)]' : 'text-[var(--as-gold)]'}`} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--as-text)] whitespace-nowrap truncate">{act.label}</p>
                  <p className="text-[11px] text-[var(--as-muted)] whitespace-nowrap truncate">{act.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Shared vs Personal Private List Switcher */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)]">
        <button
          type="button"
          onClick={() => setListScope('shared')}
          className={`min-h-[38px] flex-1 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            listScope === 'shared'
              ? 'bg-[var(--as-crimson)] text-white'
              : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
          }`}
        >
          <span>Lista compartida</span>
          <span className="font-mono-num text-[11px] opacity-80">({items.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setListScope('private')}
          className={`min-h-[38px] flex-1 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            listScope === 'private'
              ? 'bg-[var(--as-crimson)] text-white'
              : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Mi lista privada</span>
          <span className="font-mono-num text-[11px] opacity-80">({privateItems.length})</span>
        </button>
      </div>

      {listScope === 'private' ? (
        <PrivateWishlistPanel
          uid={uid}
          items={privateItems}
          coupleId={coupleId}
          myRole={myRole}
          sharedTitles={sharedTitleSet}
        />
      ) : (
      <>
      {/* Search & Filters */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--as-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, nota o categoría..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-10 pr-10 py-2 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--as-muted)] hover:text-[var(--as-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Ordenar deseos"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] px-3 text-xs font-medium text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)] shrink-0"
          >
            <option value="DEFAULT">Recientes</option>
            <option value="AZ">A – Z</option>
            <option value="MOST_DONE">Más vividos</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)] overflow-x-auto no-scrollbar">
          {[
            { id: 'ALL', label: 'Todos' },
            { id: 'MATCH', label: 'Coincidimos' },
            { id: 'OPEN', label: 'Pendientes' },
            { id: 'DONE', label: 'Realizados' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setConsentFilter(tab.id as typeof consentFilter)}
              className={`min-h-[36px] flex-1 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                consentFilter === tab.id
                  ? 'bg-[var(--as-crimson)] text-white'
                  : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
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

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-[11px] text-[var(--as-muted)]">
            <span className="font-mono-num">
              {filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="text-[var(--as-gold)] hover:underline font-medium"
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </section>

      {/* Wishlist Items */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-3">
          <p className="font-display text-xl text-[var(--as-text)]">Sin deseos en esta vista</p>
          <p className="text-xs text-[var(--as-muted)]">
            Agrega una idea nueva o cambia los filtros para ver la lista compartida.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-gold)]"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item) => {
            const { mine, theirs } = getConsentsForViewer(item);
            const bothAccept = mine === 'ACCEPT' && theirs === 'ACCEPT';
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
                    coupleId={coupleId}
                    onReload={() => handleReloadItemImage(item)}
                    reloading={Boolean(reloadingImageIds[item.id])}
                  />

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                        <span className="text-[var(--as-gold)] font-medium">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{bothAccept ? 'Acuerdo mutuo' : 'En conversación'}</span>
                        {item.completedCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{item.completedCount}× vivido</span>
                          </>
                        )}
                      </div>
                      <h3
                        className={`text-base font-semibold mt-1 ${
                          item.completed ? 'line-through text-[var(--as-subtle)]' : 'text-[var(--as-text)]'
                        }`}
                      >
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.completed && (
                        <button
                          type="button"
                          onClick={() =>
                            updateWishlistItem(coupleId, item.id, {
                              completedCount: item.completedCount + 1,
                            })
                          }
                          aria-label="Registrar otra vez"
                          title="Sumar una vez más vivido"
                          className="min-w-[38px] min-h-[38px] px-2 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-mono-num font-semibold text-[var(--as-gold)] hover:border-[var(--as-gold)] transition-colors"
                        >
                          +1
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleCompleted(item)}
                        aria-label={item.completed ? 'Marcar pendiente' : 'Marcar cumplido'}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--as-gold)] hover:bg-[var(--as-elevated)] transition-colors shrink-0"
                      >
                        {item.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-[var(--as-gold)]" />
                        ) : (
                          <Circle className="w-5 h-5 text-[var(--as-subtle)]" />
                        )}
                      </button>
                    </div>
                  </div>

                  {item.notes && <p className="text-xs text-[var(--as-muted)] leading-relaxed">{item.notes}</p>}
                  {stripPresetTokens(item.photoFileNames).length > 1 && (
                    <LazyPhotoStrip
                      fileNames={stripPresetTokens(item.photoFileNames).slice(1)}
                      coupleId={coupleId}
                    />
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--as-border)]/70 space-y-2.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-[var(--as-subtle)]">
                      Pareja: <strong className="text-[var(--as-text)] font-medium">{CONSENT_LABELS[theirs]}</strong>
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label="Editar deseo"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-gold)] transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubcollectionDoc(coupleId, 'wishlistItems', item.id)}
                        aria-label="Eliminar deseo"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--as-subtle)]">
                      <span>Mi voto</span>
                      <span className="text-[var(--as-text)]/80 font-medium">{CONSENT_LABELS[mine]}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['ACCEPT', 'NEGOTIABLE', 'DECLINE'] as ConsentState[]).map((state) => (
                        <button
                          key={state}
                          type="button"
                          onClick={() => handleSetMyConsent(item, state)}
                          className={`min-h-[38px] rounded-lg text-[11px] font-medium px-2 transition-colors border ${
                            mine === state
                              ? state === 'ACCEPT'
                                ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                                : state === 'NEGOTIABLE'
                                  ? 'bg-[var(--as-elevated)] border-[var(--as-gold)] text-[var(--as-gold)]'
                                  : 'bg-[var(--as-elevated)] border-[var(--as-subtle)] text-[var(--as-text)]'
                              : 'border-[var(--as-border)] bg-transparent text-[var(--as-muted)] hover:text-[var(--as-text)]'
                          }`}
                        >
                          {CONSENT_LABELS[state]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      </>
      )}

      {/* Add / Edit Wish Modal */}
      {showAdd && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAdd(false);
              setEditingItem(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreate}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4 max-h-[90dvh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">
                {editingItem ? 'Editar deseo' : 'Agregar a la lista'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setEditingItem(null);
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Título del deseo o idea</label>
              <input
                type="text"
                required
                maxLength={140}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ej. Masaje lento con aceite tibio"
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
              />
            </div>

            <div className={editingItem ? 'space-y-1.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
              <div className="space-y-1.5">
                <label className="text-xs text-[var(--as-muted)]">Categoría</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as WishlistCategory)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                >
                  {CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              {!editingItem && (
                <div className="space-y-1.5">
                  <label className="text-xs text-[var(--as-muted)]">Tu postura inicial</label>
                  <select
                    value={newMyConsent}
                    onChange={(e) => setNewMyConsent(e.target.value as ConsentState)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                  >
                    <option value="ACCEPT">Sí, quiero</option>
                    <option value="NEGOTIABLE">Negociable</option>
                    <option value="DECLINE">Paso</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Notas o detalles (opcional)</label>
              <textarea
                rows={3}
                maxLength={800}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Cómo te gustaría vivirlo..."
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
              />
            </div>

            <ReferenceVisualPicker
              title={newTitle}
              details={newNotes}
              category={newCategory}
              coupleId={coupleId}
              selectedPresetKey={selectedPresetKey}
              onSelectPresetKey={setSelectedPresetKey}
              existingPhotoNames={existingPhotoNames}
              newPhotos={newPhotos}
            />

            {editingItem && existingPhotoNames.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs text-[var(--as-muted)]">Fotos actuales</span>
                <div className="flex flex-wrap gap-2">
                  {existingPhotoNames.map((name) => (
                    <div
                      key={name}
                      className="flex items-center gap-1.5 rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--as-text)]"
                    >
                      <span className="max-w-[140px] truncate">
                        {name.startsWith('shared_photo:') ? 'Foto compartida' : name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExistingPhotoNames((prev) => prev.filter((n) => n !== name))}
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
              maxPhotos={Math.max(0, 4 - existingPhotoNames.length)}
              allowShared
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white transition-colors"
            >
              {saving ? 'Guardando...' : editingItem ? 'Guardar cambios' : 'Guardar deseo'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
