import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  EyeOff,
  Flame,
  Gift,
  Heart,
  Lock,
  Plus,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { POSES_CATALOG, type PoseCategory } from '../../data/posesCatalog';
import { auth } from '../../lib/firebase';
import {
  addCoupon,
  addFantasy,
  addFavoriteFantasy,
  addPrivateFantasy,
  deleteSubcollectionDoc,
  persistPhotosForSubmission,
  updateFantasy,
  upsertPoseStatus,
} from '../../services/coupleService';
import type {
  ActiveRole,
  Fantasy,
  FantasyInterest,
  FantasyMood,
  FavoriteCategory,
  FavoriteFantasy,
  PosePreference,
  PoseStatus,
  PrivateFantasy,
} from '../../types/asolas';
import { PoseIllustration } from '../PoseIllustration';
import type { CompressedPhotoResult } from '../../lib/imageCompression';
import { mergePhotoAndPreset, stripPresetTokens } from '../../lib/referenceMedia';
import { LazyPhotoStrip, PhotoAttachmentInput } from '../PhotoAttachments';
import { PrivateFantasiesPanel } from '../PrivateFantasiesPanel';
import { ReferenceBanner, ReferenceVisualPicker } from '../ReferenceVisual';

export type FantasySubTab = 'privadas' | 'compartidas' | 'poses' | 'favoritas' | 'descubrir';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  partnerName: string;
  activeSubTab: FantasySubTab;
  onChangeSubTab: (t: FantasySubTab) => void;
  privateFantasies: PrivateFantasy[];
  fantasies: Fantasy[];
  poseStatuses: PoseStatus[];
  favorites: FavoriteFantasy[];
}

interface DiscoveredIdea {
  title: string;
  category: FavoriteCategory;
  intensity: string;
  description: string;
  howToTry: string;
  visualCue: string;
}

const FAVORITE_CATEGORIES: Array<{ id: FavoriteCategory; label: string }> = [
  { id: 'ALL', label: 'Todas' },
  { id: 'ROMANTICA', label: 'Romántica' },
  { id: 'SENSORIAL', label: 'Sensorial' },
  { id: 'BDSM', label: 'BDSM' },
  { id: 'ROL', label: 'Rol' },
  { id: 'TANTRICO', label: 'Tántrico' },
  { id: 'FETICHES', label: 'Fetiches' },
  { id: 'ESCAPADAS', label: 'Escapadas' },
];

export const FantasiasTab: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  activeSubTab,
  onChangeSubTab,
  privateFantasies,
  fantasies,
  poseStatuses,
  favorites,
}) => {
  // Compartidas state
  const [showAddFantasy, setShowAddFantasy] = useState(false);
  const [fTitle, setFTitle] = useState('');
  const [fScenario, setFScenario] = useState('');
  const [fMood, setFMood] = useState<FantasyMood>('APASIONADA');
  const [fSecret, setFSecret] = useState(true);
  const [fPresetKey, setFPresetKey] = useState<string | null>(null);
  const [fPhotos, setFPhotos] = useState<CompressedPhotoResult[]>([]);
  const [savingFantasy, setSavingFantasy] = useState(false);
  const [archivedPrivateIds, setArchivedPrivateIds] = useState<Record<string, boolean>>({});
  const [fantasySearch, setFantasySearch] = useState('');
  const [fantasyMoodFilter, setFantasyMoodFilter] = useState<'ALL' | FantasyMood>('ALL');
  const [fantasyStateFilter, setFantasyStateFilter] = useState<'ALL' | 'MATCHED' | 'SECRET' | 'PENDING'>('ALL');

  // Poses state
  const [poseFilter, setPoseFilter] = useState<'ALL' | PoseCategory>('ALL');
  const [poseSearch, setPoseSearch] = useState('');
  const [poseStateFilter, setPoseStateFilter] = useState<'ALL' | 'PENDING' | 'DONE' | 'LIKED'>('ALL');
  const [editingPoseNotesId, setEditingPoseNotesId] = useState<string | null>(null);
  const [poseNoteDraft, setPoseNoteDraft] = useState('');

  // Favoritas state
  const [favCategory, setFavCategory] = useState<FavoriteCategory>('ALL');
  const [favSearch, setFavSearch] = useState('');
  const [favIntensityFilter, setFavIntensityFilter] = useState<'ALL' | 'Suave' | 'Media' | 'Intensa'>('ALL');
  const [couponCreatedForId, setCouponCreatedForId] = useState<string | null>(null);
  const [showAddFavorite, setShowAddFavorite] = useState(false);
  const [favTitle, setFavTitle] = useState('');
  const [favFormCategory, setFavFormCategory] = useState<FavoriteCategory>('ROMANTICA');
  const [favIntensity, setFavIntensity] = useState<'Suave' | 'Media' | 'Intensa'>('Media');
  const [favDescription, setFavDescription] = useState('');
  const [favHowToTry, setFavHowToTry] = useState('');
  const [favVisualCue, setFavVisualCue] = useState('');
  const [favPresetKey, setFavPresetKey] = useState<string | null>(null);
  const [favPhotos, setFavPhotos] = useState<CompressedPhotoResult[]>([]);
  const [savingFavorite, setSavingFavorite] = useState(false);

  // Descubrir IA state
  const [aiCategory, setAiCategory] = useState<FavoriteCategory>('ALL');
  const [aiIntensity, setAiIntensity] = useState<'Suave' | 'Media' | 'Intensa'>('Media');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<DiscoveredIdea[]>([]);
  const [savedTitles, setSavedTitles] = useState<Record<string, boolean>>({});

  const poseStatusMap = useMemo(() => {
    const map = new Map<string, PoseStatus>();
    poseStatuses.forEach((ps) => map.set(ps.poseId, ps));
    return map;
  }, [poseStatuses]);

  const filteredFantasies = useMemo(() => {
    const q = fantasySearch.trim().toLowerCase();
    return fantasies.filter((f) => {
      if (fantasyMoodFilter !== 'ALL' && f.mood !== fantasyMoodFilter) return false;
      if (fantasyStateFilter === 'MATCHED' && !f.matched) return false;
      if (fantasyStateFilter === 'SECRET' && !f.secretMode) return false;
      if (fantasyStateFilter === 'PENDING') {
        const myInt = myRole === 'PARTNER_ONE' ? f.partnerOneInterest : f.partnerTwoInterest;
        if (myInt !== 'PENDING') return false;
      }
      if (q) {
        const isCreator = f.userId === uid;
        const myInt = myRole === 'PARTNER_ONE' ? f.partnerOneInterest : f.partnerTwoInterest;
        const hideDetails = f.secretMode && !f.matched && !isCreator && myInt !== 'YES';
        if (hideDetails) return false;
        const hay = `${f.title} ${f.scenario || ''} ${f.mood}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fantasies, fantasySearch, fantasyMoodFilter, fantasyStateFilter, myRole, uid]);

  const filteredPoses = useMemo(() => {
    const q = poseSearch.trim().toLowerCase();
    return POSES_CATALOG.filter((p) => {
      if (poseFilter !== 'ALL' && p.category !== poseFilter) return false;
      const st = poseStatusMap.get(p.id);
      if (poseStateFilter === 'DONE' && !st?.done) return false;
      if (poseStateFilter === 'PENDING' && st?.done) return false;
      if (poseStateFilter === 'LIKED' && st?.preference !== 'LIKED') return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.tip} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [poseFilter, poseSearch, poseStateFilter, poseStatusMap]);

  const filteredFavorites = useMemo(() => {
    const q = favSearch.trim().toLowerCase();
    return favorites.filter((f) => {
      if (favCategory !== 'ALL' && f.category !== favCategory) return false;
      if (
        favIntensityFilter !== 'ALL' &&
        (f.intensity || '').toLowerCase() !== favIntensityFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay = `${f.title} ${f.description} ${f.howToTry || ''} ${f.visualCue || ''} ${f.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [favorites, favCategory, favSearch, favIntensityFilter]);

  const sharedTitles = useMemo(
    () => new Set(fantasies.map((f) => f.title.trim().toLowerCase())),
    [fantasies]
  );

  const privateTitles = useMemo(
    () => new Set(privateFantasies.map((pf) => pf.title.trim().toLowerCase())),
    [privateFantasies]
  );

  const handleSaveSharedToPrivate = async (fantasy: Fantasy) => {
    await addPrivateFantasy(uid, {
      title: fantasy.title,
      scenario: fantasy.scenario || '',
      mood: fantasy.mood,
      photoFileNames: fantasy.photoFileNames || [],
    });
    setArchivedPrivateIds((prev) => ({ ...prev, [fantasy.id]: true }));
  };

  const handleCreateFantasy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim()) return;
    setSavingFantasy(true);
    try {
      const savedTokens = await persistPhotosForSubmission(fPhotos, coupleId, uid);
      await addFantasy(coupleId, uid, {
        title: fTitle,
        scenario: fScenario,
        mood: fMood,
        partnerOneInterest: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
        partnerTwoInterest: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
        secretMode: fSecret,
        matched: false,
        photoFileNames: mergePhotoAndPreset(savedTokens, fPresetKey, 4),
      });
      setFTitle('');
      setFScenario('');
      setFPresetKey(null);
      setFPhotos([]);
      setShowAddFantasy(false);
    } finally {
      setSavingFantasy(false);
    }
  };

  const handleVoteFantasy = async (fantasy: Fantasy, interest: FantasyInterest) => {
    const p1 = myRole === 'PARTNER_ONE' ? interest : fantasy.partnerOneInterest;
    const p2 = myRole === 'PARTNER_TWO' ? interest : fantasy.partnerTwoInterest;
    const matched = p1 === 'YES' && p2 === 'YES';
    await updateFantasy(coupleId, fantasy.id, {
      partnerOneInterest: p1,
      partnerTwoInterest: p2,
      matched,
    });
  };

  const handleUpdatePose = async (
    poseId: string,
    patch: Partial<Pick<PoseStatus, 'done' | 'doneCount' | 'preference' | 'notes'>>
  ) => {
    const existing = poseStatusMap.get(poseId);
    await upsertPoseStatus(
      coupleId,
      uid,
      poseId,
      {
        done: patch.done ?? existing?.done ?? false,
        doneCount: patch.doneCount ?? existing?.doneCount ?? 0,
        preference: patch.preference ?? existing?.preference ?? 'NONE',
        notes: patch.notes ?? existing?.notes ?? '',
      },
      Boolean(existing)
    );
  };

  const handleDiscoverAI = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError(null);
    setAiLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60000);
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
      }
      const resp = await fetch('/api/discover-fantasies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          category: aiCategory,
          intensity: aiIntensity,
          prompt: aiPrompt,
          existingTitles: favorites.map((f) => f.title),
        }),
      });

      const rawText = await resp.text();
      let data: { items?: DiscoveredIdea[]; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {};
        }
      }

      if (!resp.ok) {
        if (resp.status === 404 || resp.status === 405) {
          throw new Error(
            'El servicio de sugerencias con IA no está disponible en este servidor o dominio.'
          );
        }
        throw new Error(data.error || 'No pudimos generar ideas ahora.');
      }
      setAiResults(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAiError('La consulta tardó demasiado. Revisa tu conexión e intenta de nuevo.');
      } else {
        setAiError(err instanceof Error ? err.message : 'Error consultando al curador IA.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setAiLoading(false);
    }
  };

  const handleSaveFavorite = async (idea: DiscoveredIdea) => {
    await addFavoriteFantasy(coupleId, uid, {
      title: idea.title,
      category: idea.category || 'ROMANTICA',
      intensity: idea.intensity,
      description: idea.description,
      howToTry: idea.howToTry,
      visualCue: idea.visualCue,
      photoFileNames: [],
    });
    setSavedTitles((prev) => ({ ...prev, [idea.title]: true }));
  };

  const handleCreateFavorite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!favTitle.trim() || !favDescription.trim()) return;
    setSavingFavorite(true);
    try {
      const savedTokens = await persistPhotosForSubmission(favPhotos, coupleId, uid);
      await addFavoriteFantasy(coupleId, uid, {
        title: favTitle,
        category: favFormCategory === 'ALL' ? 'ROMANTICA' : favFormCategory,
        intensity: favIntensity,
        description: favDescription,
        howToTry: favHowToTry,
        visualCue: favVisualCue,
        photoFileNames: mergePhotoAndPreset(savedTokens, favPresetKey, 4),
      });
      setFavTitle('');
      setFavDescription('');
      setFavHowToTry('');
      setFavVisualCue('');
      setFavPresetKey(null);
      setFavPhotos([]);
      setShowAddFavorite(false);
    } finally {
      setSavingFavorite(false);
    }
  };

  const handleCreateCouponFromFav = async (fav: FavoriteFantasy) => {
    const recipientRole: ActiveRole = myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE';
    await addCoupon(coupleId, uid, {
      title: fav.title,
      description: fav.description,
      categoryLabel: fav.category,
      issuedByRole: myRole,
      recipientRole,
      linkedFavoriteId: fav.id,
      linkedFavoriteTitle: fav.title,
      status: 'AVAILABLE',
    });
    setCouponCreatedForId(fav.id);
    setTimeout(() => setCouponCreatedForId(null), 2200);
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-5 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)]">
        {[
          { id: 'privadas', label: 'Privadas' },
          { id: 'compartidas', label: 'Compartidas' },
          { id: 'poses', label: 'Poses' },
          { id: 'favoritas', label: 'Favoritas' },
          { id: 'descubrir', label: 'Descubrir' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => onChangeSubTab(tab.id as FantasySubTab)}
            className={`min-h-[40px] rounded-lg px-3 sm:px-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeSubTab === tab.id
                ? 'bg-[var(--as-crimson)] text-white'
                : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 0. PRIVADAS */}
      {activeSubTab === 'privadas' && (
        <PrivateFantasiesPanel
          uid={uid}
          privateFantasies={privateFantasies}
          coupleId={coupleId}
          myRole={myRole}
          sharedTitles={sharedTitles}
        />
      )}

      {/* 1. COMPARTIDAS */}
      {activeSubTab === 'compartidas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Fantasías compartidas</h2>
              <p className="text-xs text-[var(--as-muted)]">
                Con modo secreto activo, el interés de ambos solo se revela cuando hay coincidencia.
              </p>
            </div>
            <button
              onClick={() => setShowAddFantasy(true)}
              className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar</span>
            </button>
          </div>

          {fantasies.length > 0 && (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--as-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={fantasySearch}
                  onChange={(e) => setFantasySearch(e.target.value)}
                  placeholder="Buscar fantasías compartidas..."
                  className="w-full min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-10 pr-10 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
                />
                {fantasySearch && (
                  <button
                    type="button"
                    onClick={() => setFantasySearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--as-muted)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {[
                  { id: 'ALL', label: 'Todas' },
                  { id: 'MATCHED', label: 'Coincidencias' },
                  { id: 'PENDING', label: 'Por votar' },
                  { id: 'SECRET', label: 'Secretas' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFantasyStateFilter(opt.id as typeof fantasyStateFilter)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      fantasyStateFilter === opt.id
                        ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                        : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <span aria-hidden="true" className="text-[var(--as-border)] px-0.5">|</span>
                {(['ALL', 'SUAVE', 'APASIONADA', 'ATREVIDA', 'ROL', 'LUGAR'] as const).map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setFantasyMoodFilter(mood)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      fantasyMoodFilter === mood
                        ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                        : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                    }`}
                  >
                    {mood === 'ALL' ? 'Cualquier tono' : mood.charAt(0) + mood.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {fantasies.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2">
              <p className="font-display text-xl">El espacio secreto está vacío</p>
              <p className="text-xs text-[var(--as-muted)]">
                Propón una fantasía o activa el modo secreto para descubrir coincidencias sin presión.
              </p>
            </div>
          ) : filteredFantasies.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 text-center space-y-2.5">
              <p className="text-sm font-medium text-[var(--as-text)]">No hay fantasías con ese filtro</p>
              <button
                type="button"
                onClick={() => {
                  setFantasySearch('');
                  setFantasyMoodFilter('ALL');
                  setFantasyStateFilter('ALL');
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-gold)]"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredFantasies.map((f) => {
                const myInterest = myRole === 'PARTNER_ONE' ? f.partnerOneInterest : f.partnerTwoInterest;
                const partnerInterest = myRole === 'PARTNER_ONE' ? f.partnerTwoInterest : f.partnerOneInterest;
                const isCreator = f.userId === uid;
                const hideDetails = f.secretMode && !f.matched && !isCreator && myInterest !== 'YES';

                return (
                  <article
                    key={f.id}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      f.matched
                        ? 'border-[var(--as-gold)]/70 bg-[var(--as-card)]'
                        : 'border-[var(--as-border)] bg-[var(--as-card)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                          <span className="text-[var(--as-gold)] font-medium">{f.mood}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {f.matched
                              ? 'Coincidencia mutua'
                              : f.secretMode
                                ? 'Modo secreto'
                                : 'Abierta'}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[var(--as-text)] mt-1">
                          {hideDetails ? 'Fantasía secreta por descubrir' : f.title}
                        </h3>
                      </div>
                      <button
                        onClick={() => deleteSubcollectionDoc(coupleId, 'fantasies', f.id)}
                        aria-label="Eliminar fantasía"
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)] shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {hideDetails ? (
                      <div className="rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)] p-3 flex items-center gap-2.5 text-xs text-[var(--as-muted)]">
                        <EyeOff className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
                        <span>
                          Tu pareja propuso una fantasía en modo secreto. Si respondes &ldquo;Me atrae&rdquo;, se revelará si ambos coinciden.
                        </span>
                      </div>
                    ) : (
                      <>
                        <ReferenceBanner
                          title={f.title}
                          details={f.scenario}
                          category={f.mood}
                          photoFileNames={f.photoFileNames}
                          coupleId={coupleId}
                        />
                        {f.scenario && <p className="text-xs text-[var(--as-muted)] leading-relaxed">{f.scenario}</p>}
                        {stripPresetTokens(f.photoFileNames).length > 1 && (
                          <LazyPhotoStrip
                            fileNames={stripPresetTokens(f.photoFileNames).slice(1)}
                            coupleId={coupleId}
                          />
                        )}
                      </>
                    )}

                    <div className="pt-2 border-t border-[var(--as-border)]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-0.5 text-xs text-[var(--as-subtle)]">
                        <p>
                          Pareja:{' '}
                          {f.secretMode && !f.matched
                            ? 'oculto hasta coincidir'
                            : partnerInterest === 'YES'
                              ? 'Sí'
                              : partnerInterest === 'NO'
                                ? 'No por ahora'
                                : 'Pendiente'}
                        </p>
                        <p>
                          Mi voto:{' '}
                          <span className="text-[var(--as-text)]">
                            {myInterest === 'YES' ? 'Me atrae' : myInterest === 'NO' ? 'Paso' : 'Pendiente'}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isCreator &&
                          !archivedPrivateIds[f.id] &&
                          !privateTitles.has(f.title.trim().toLowerCase()) && (
                            <button
                              type="button"
                              onClick={() => handleSaveSharedToPrivate(f)}
                              title="Conservar copia en mis fantasías privadas"
                              aria-label="Guardar copia en fantasías privadas"
                              className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium border border-[var(--as-border)] text-[var(--as-gold)] hover:border-[var(--as-gold)] flex items-center gap-1 whitespace-nowrap transition-colors"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Guardar privada</span>
                            </button>
                          )}
                        <button
                          onClick={() => handleVoteFantasy(f, 'YES')}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                            myInterest === 'YES'
                              ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                              : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                          }`}
                        >
                          Me atrae
                        </button>
                        <button
                          onClick={() => handleVoteFantasy(f, 'NO')}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                            myInterest === 'NO'
                              ? 'bg-[var(--as-elevated)] border-[var(--as-subtle)] text-[var(--as-text)]'
                              : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                          }`}
                        >
                          Paso
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. POSES */}
      {activeSubTab === 'poses' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--as-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={poseSearch}
              onChange={(e) => setPoseSearch(e.target.value)}
              placeholder="Buscar pose por nombre o consejo..."
              className="w-full min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-10 pr-10 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
            />
            {poseSearch && (
              <button
                type="button"
                onClick={() => setPoseSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--as-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'ALL', label: 'Todas' },
              { id: 'PENDING', label: 'Pendientes' },
              { id: 'DONE', label: 'Hechas' },
              { id: 'LIKED', label: 'Gustan' },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setPoseStateFilter(st.id as typeof poseStateFilter)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  poseStateFilter === st.id
                    ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                }`}
              >
                {st.label}
              </button>
            ))}
            <span aria-hidden="true" className="text-[var(--as-border)] px-0.5">|</span>
            {[
              { id: 'ALL', label: 'Todas cat.' },
              { id: 'CONEXION', label: 'Conexión' },
              { id: 'CLASICAS', label: 'Clásicas' },
              { id: 'PROFUNDAS', label: 'Profundas' },
              { id: 'AVENTURA', label: 'Aventura' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setPoseFilter(cat.id as 'ALL' | PoseCategory)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  poseFilter === cat.id
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {filteredPoses.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 text-center space-y-2.5">
              <p className="text-sm font-medium text-[var(--as-text)]">No encontramos poses con ese filtro</p>
              <button
                type="button"
                onClick={() => {
                  setPoseSearch('');
                  setPoseFilter('ALL');
                  setPoseStateFilter('ALL');
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-gold)]"
              >
                Limpiar filtros
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPoses.map((pose) => {
              const status = poseStatusMap.get(pose.id);
              const pref: PosePreference = status?.preference ?? 'NONE';
              const done = status?.done ?? false;
              const doneCount = status?.doneCount ?? 0;

              return (
                <article
                  key={pose.id}
                  className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <PoseIllustration artType={pose.artType} />
                    <div>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                        <span className="text-[var(--as-gold)] font-medium">{pose.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Intensidad {pose.intimacyLevel}</span>
                        {doneCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{doneCount}×</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-[var(--as-text)] mt-0.5">{pose.name}</h3>
                      <p className="text-xs text-[var(--as-muted)] mt-1 leading-relaxed">{pose.description}</p>
                      <p className="text-[11px] text-[var(--as-subtle)] mt-1.5">Consejo: {pose.tip}</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--as-border)]/70 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          handleUpdatePose(pose.id, {
                            done: !done,
                            doneCount: !done ? doneCount + 1 : doneCount,
                          })
                        }
                        className={`flex-1 min-h-[38px] rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                          done
                            ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                            : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{done ? 'Realizada' : 'Marcar hecha'}</span>
                      </button>
                      {done && (
                        <button
                          onClick={() =>
                            handleUpdatePose(pose.id, {
                              doneCount: doneCount + 1,
                            })
                          }
                          aria-label="Sumar otra vez"
                          title="Registrar una vez más"
                          className="min-w-[40px] min-h-[38px] px-2 rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-mono-num font-semibold text-[var(--as-gold)] hover:border-[var(--as-gold)] transition-colors"
                        >
                          +1
                        </button>
                      )}
                      <button
                        onClick={() =>
                          handleUpdatePose(pose.id, {
                            preference: pref === 'LIKED' ? 'NONE' : 'LIKED',
                          })
                        }
                        aria-label="Nos gusta"
                        className={`min-w-[40px] min-h-[38px] rounded-lg border flex items-center justify-center transition-colors ${
                          pref === 'LIKED'
                            ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                            : 'border-[var(--as-border)] text-[var(--as-muted)]'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() =>
                          handleUpdatePose(pose.id, {
                            preference: pref === 'DISLIKED' ? 'NONE' : 'DISLIKED',
                          })
                        }
                        aria-label="No nos gusta"
                        className={`min-w-[40px] min-h-[38px] rounded-lg border flex items-center justify-center transition-colors ${
                          pref === 'DISLIKED'
                            ? 'border-[var(--as-crimson-bright)] bg-[var(--as-elevated)] text-[var(--as-crimson-bright)]'
                            : 'border-[var(--as-border)] text-[var(--as-muted)]'
                        }`}
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                    </div>

                    {editingPoseNotesId === pose.id ? (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          maxLength={600}
                          value={poseNoteDraft}
                          onChange={(e) => setPoseNoteDraft(e.target.value)}
                          placeholder="Notas de comodidad..."
                          className="flex-1 min-h-[36px] rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2.5 text-xs text-[var(--as-text)]"
                        />
                        <button
                          onClick={async () => {
                            await handleUpdatePose(pose.id, { notes: poseNoteDraft });
                            setEditingPoseNotesId(null);
                          }}
                          className="px-3 rounded-lg bg-[var(--as-gold)] text-black text-xs font-semibold"
                        >
                          Guardar
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingPoseNotesId(pose.id);
                          setPoseNoteDraft(status?.notes || '');
                        }}
                        className="text-[11px] text-[var(--as-subtle)] hover:text-[var(--as-text)] text-left w-full truncate"
                      >
                        {status?.notes ? `Nota: ${status.notes}` : '+ Agregar nota de pareja'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. FAVORITAS */}
      {activeSubTab === 'favoritas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Fantasías favoritas</h2>
              <p className="text-xs text-[var(--as-muted)]">
                Guarda ideas propias o del curador IA y conviértelas en cupones para pareja.
              </p>
            </div>
            <button
              onClick={() => setShowAddFavorite(true)}
              className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar</span>
            </button>
          </div>

          {favorites.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--as-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={favSearch}
                onChange={(e) => setFavSearch(e.target.value)}
                placeholder="Buscar en favoritas..."
                className="w-full min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-10 pr-10 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
              />
              {favSearch && (
                <button
                  type="button"
                  onClick={() => setFavSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--as-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(['ALL', 'Suave', 'Media', 'Intensa'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFavIntensityFilter(lvl)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  favIntensityFilter === lvl
                    ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                }`}
              >
                {lvl === 'ALL' ? 'Toda intensidad' : lvl}
              </button>
            ))}
            <span aria-hidden="true" className="text-[var(--as-border)] px-0.5">|</span>
            {FAVORITE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setFavCategory(c.id)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  favCategory === c.id
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {favorites.length > 0 && filteredFavorites.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 text-center space-y-2.5">
              <p className="text-sm font-medium text-[var(--as-text)]">No hay favoritas con ese filtro</p>
              <button
                type="button"
                onClick={() => {
                  setFavSearch('');
                  setFavCategory('ALL');
                  setFavIntensityFilter('ALL');
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-gold)]"
              >
                Limpiar filtros
              </button>
            </div>
          ) : filteredFavorites.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-3">
              <p className="font-display text-xl">Aún no hay favoritas guardadas</p>
              <p className="text-xs text-[var(--as-muted)]">
                Agrega una favorita manual o explora &ldquo;Descubrir IA&rdquo; para guardar experiencias y convertirlas en cupones.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  onClick={() => setShowAddFavorite(true)}
                  className="min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-4 py-2 text-xs font-semibold text-[var(--as-text)] inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar favorita</span>
                </button>
                <button
                  onClick={() => onChangeSubTab('descubrir')}
                  className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Ir a Descubrir IA</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredFavorites.map((fav) => (
                <article
                  key={fav.id}
                  className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <ReferenceBanner
                      title={fav.title}
                      details={`${fav.description} ${fav.visualCue || ''}`}
                      category={fav.category}
                      photoFileNames={fav.photoFileNames}
                      coupleId={coupleId}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                          <span className="text-[var(--as-gold)] font-medium">{fav.category}</span>
                          {fav.intensity && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{fav.intensity}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-[var(--as-text)] mt-1">{fav.title}</h3>
                      </div>
                      <button
                        onClick={() => deleteSubcollectionDoc(coupleId, 'favoriteFantasies', fav.id)}
                        aria-label="Eliminar favorita"
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)] shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[var(--as-muted)] leading-relaxed">{fav.description}</p>
                    {fav.howToTry && (
                      <p className="text-xs text-[var(--as-text)]/90 bg-[var(--as-elevated)] rounded-xl p-3 leading-relaxed">
                        <strong className="text-[var(--as-gold)] font-medium">Cómo probarlo:</strong> {fav.howToTry}
                      </p>
                    )}
                    {fav.visualCue && (
                      <p className="text-[11px] text-[var(--as-subtle)]">Ambiente: {fav.visualCue}</p>
                    )}
                    {stripPresetTokens(fav.photoFileNames).length > 1 && (
                      <LazyPhotoStrip
                        fileNames={stripPresetTokens(fav.photoFileNames).slice(1)}
                        coupleId={coupleId}
                      />
                    )}
                  </div>

                  <button
                    onClick={() => handleCreateCouponFromFav(fav)}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-3 py-2 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-2 transition-colors"
                  >
                    <Gift className="w-4 h-4 text-[var(--as-gold)]" />
                    <span>
                      {couponCreatedForId === fav.id
                        ? 'Cupón enviado a Planes'
                        : 'Regalar como cupón a pareja'}
                    </span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. DESCUBRIR IA */}
      {activeSubTab === 'descubrir' && (
        <div className="space-y-4">
          <form
            onSubmit={handleDiscoverAI}
            className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-[var(--as-crimson-bright)]" />
              <h2 className="font-display text-2xl font-semibold">Curador IA para dos</h2>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {FAVORITE_CATEGORIES.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setAiCategory(c.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    aiCategory === c.id
                      ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                      : 'border-[var(--as-border)] text-[var(--as-muted)]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['Suave', 'Media', 'Intensa'] as const).map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => setAiIntensity(lvl)}
                  className={`min-h-[40px] rounded-xl text-xs font-medium border transition-colors ${
                    aiIntensity === lvl
                      ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                      : 'border-[var(--as-border)] bg-[var(--as-elevated)] text-[var(--as-muted)]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <input
              type="text"
              maxLength={250}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Opcional: ej. noche de hotel, velas, juego lento..."
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
            />

            <button
              type="submit"
              disabled={aiLoading}
              className="w-full min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{aiLoading ? 'Creando propuestas...' : 'Generar 4 propuestas'}</span>
            </button>

            {aiError && (
              <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
                {aiError}
              </p>
            )}
          </form>

          {aiResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {aiResults.map((idea) => {
                const isSaved = savedTitles[idea.title];
                return (
                  <article
                    key={idea.title}
                    className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                        <span className="text-[var(--as-gold)] font-medium">{idea.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{idea.intensity}</span>
                      </div>
                      <h3 className="text-base font-semibold text-[var(--as-text)]">{idea.title}</h3>
                      <p className="text-xs text-[var(--as-muted)] leading-relaxed">{idea.description}</p>
                      <p className="text-xs text-[var(--as-text)]/90 bg-[var(--as-elevated)] rounded-xl p-3 leading-relaxed">
                        <strong className="text-[var(--as-gold)] font-medium">Guía:</strong> {idea.howToTry}
                      </p>
                      <p className="text-[11px] text-[var(--as-subtle)]">Ambiente: {idea.visualCue}</p>
                    </div>

                    <button
                      disabled={isSaved}
                      onClick={() => handleSaveFavorite(idea)}
                      className={`min-h-[40px] w-full rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                        isSaved
                          ? 'bg-[var(--as-elevated)] text-[var(--as-gold)] border border-[var(--as-gold)]/50'
                          : 'bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-white'
                      }`}
                    >
                      {isSaved ? <Heart className="w-4 h-4 fill-current" /> : <BookmarkPlus className="w-4 h-4" />}
                      <span>{isSaved ? 'Guardada en Favoritas' : 'Guardar en Favoritas'}</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Add Fantasy */}
      {showAddFantasy && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddFantasy(false);
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreateFantasy}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Nueva fantasía</h3>
              <button
                type="button"
                onClick={() => setShowAddFantasy(false)}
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
                value={fTitle}
                onChange={(e) => setFTitle(e.target.value)}
                placeholder="Ej. Escapada con venda de seda"
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Tono</label>
              <select
                value={fMood}
                onChange={(e) => setFMood(e.target.value as FantasyMood)}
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
              <label className="text-xs text-[var(--as-muted)]">Escenario</label>
              <textarea
                rows={3}
                maxLength={1200}
                value={fScenario}
                onChange={(e) => setFScenario(e.target.value)}
                placeholder="Describe el ambiente o detalle clave..."
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[var(--as-text)]">Modo secreto</p>
                <p className="text-[11px] text-[var(--as-muted)]">Se oculta hasta que ambos digan sí</p>
              </div>
              <input
                type="checkbox"
                checked={fSecret}
                onChange={(e) => setFSecret(e.target.checked)}
                className="w-5 h-5 accent-[var(--as-crimson)]"
              />
            </label>

            <ReferenceVisualPicker
              title={fTitle}
              details={fScenario}
              category={fMood}
              coupleId={coupleId}
              selectedPresetKey={fPresetKey}
              onSelectPresetKey={setFPresetKey}
              newPhotos={fPhotos}
            />

            <PhotoAttachmentInput photos={fPhotos} onChange={setFPhotos} maxPhotos={4} allowShared />

            <button
              type="submit"
              disabled={savingFantasy}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white"
            >
              {savingFantasy ? 'Guardando...' : 'Guardar fantasía'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Add Favorite */}
      {showAddFavorite && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddFavorite(false);
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreateFavorite}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Nueva favorita</h3>
              <button
                type="button"
                onClick={() => setShowAddFavorite(false)}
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
                value={favTitle}
                onChange={(e) => setFavTitle(e.target.value)}
                placeholder="Ej. Masaje sensorial a media luz"
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-[var(--as-muted)]">Categoría</label>
                <select
                  value={favFormCategory}
                  onChange={(e) => setFavFormCategory(e.target.value as FavoriteCategory)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                >
                  {FAVORITE_CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[var(--as-muted)]">Intensidad</label>
                <select
                  value={favIntensity}
                  onChange={(e) => setFavIntensity(e.target.value as 'Suave' | 'Media' | 'Intensa')}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                >
                  <option value="Suave">Suave</option>
                  <option value="Media">Media</option>
                  <option value="Intensa">Intensa</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Descripción</label>
              <textarea
                rows={3}
                required
                maxLength={1000}
                value={favDescription}
                onChange={(e) => setFavDescription(e.target.value)}
                placeholder="Qué es y por qué quieren guardarla..."
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Cómo probarlo (opcional)</label>
              <textarea
                rows={2}
                maxLength={1000}
                value={favHowToTry}
                onChange={(e) => setFavHowToTry(e.target.value)}
                placeholder="Pasos suaves o preparación..."
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Ambiente (opcional)</label>
              <input
                type="text"
                maxLength={240}
                value={favVisualCue}
                onChange={(e) => setFavVisualCue(e.target.value)}
                placeholder="Velas, música lenta, aceite tibio..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
              />
            </div>

            <ReferenceVisualPicker
              title={favTitle}
              details={`${favDescription} ${favVisualCue}`}
              category={favFormCategory}
              coupleId={coupleId}
              selectedPresetKey={favPresetKey}
              onSelectPresetKey={setFavPresetKey}
              newPhotos={favPhotos}
            />

            <PhotoAttachmentInput photos={favPhotos} onChange={setFavPhotos} maxPhotos={4} allowShared />

            <button
              type="submit"
              disabled={savingFavorite}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white"
            >
              {savingFavorite ? 'Guardando...' : 'Guardar en favoritas'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
