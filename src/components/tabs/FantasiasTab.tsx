import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  EyeOff,
  Flame,
  Gift,
  Heart,
  Plus,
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
  deleteSubcollectionDoc,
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
} from '../../types/asolas';
import { PoseIllustration } from '../PoseIllustration';
import type { CompressedPhotoResult } from '../../lib/imageCompression';
import { LazyPhotoStrip, PhotoAttachmentInput } from '../PhotoAttachments';

export type FantasySubTab = 'vuestras' | 'poses' | 'favoritas' | 'descubrir';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  partnerName: string;
  activeSubTab: FantasySubTab;
  onChangeSubTab: (t: FantasySubTab) => void;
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
  partnerName,
  activeSubTab,
  onChangeSubTab,
  fantasies,
  poseStatuses,
  favorites,
}) => {
  // Vuestras state
  const [showAddFantasy, setShowAddFantasy] = useState(false);
  const [fTitle, setFTitle] = useState('');
  const [fScenario, setFScenario] = useState('');
  const [fMood, setFMood] = useState<FantasyMood>('APASIONADA');
  const [fSecret, setFSecret] = useState(true);
  const [fPhotos, setFPhotos] = useState<CompressedPhotoResult[]>([]);
  const [savingFantasy, setSavingFantasy] = useState(false);

  // Poses state
  const [poseFilter, setPoseFilter] = useState<'ALL' | PoseCategory>('ALL');
  const [editingPoseNotesId, setEditingPoseNotesId] = useState<string | null>(null);
  const [poseNoteDraft, setPoseNoteDraft] = useState('');

  // Favoritas state
  const [favCategory, setFavCategory] = useState<FavoriteCategory>('ALL');
  const [couponCreatedForId, setCouponCreatedForId] = useState<string | null>(null);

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

  const filteredPoses = useMemo(() => {
    if (poseFilter === 'ALL') return POSES_CATALOG;
    return POSES_CATALOG.filter((p) => p.category === poseFilter);
  }, [poseFilter]);

  const filteredFavorites = useMemo(() => {
    if (favCategory === 'ALL') return favorites;
    return favorites.filter((f) => f.category === favCategory);
  }, [favorites, favCategory]);

  const handleCreateFantasy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim()) return;
    setSavingFantasy(true);
    try {
      await addFantasy(coupleId, uid, {
        title: fTitle,
        scenario: fScenario,
        mood: fMood,
        partnerOneInterest: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
        partnerTwoInterest: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
        secretMode: fSecret,
        matched: false,
        photoFileNames: fPhotos.map((p) => p.fileName),
      });
      setFTitle('');
      setFScenario('');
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
    try {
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
        body: JSON.stringify({
          category: aiCategory,
          intensity: aiIntensity,
          prompt: aiPrompt,
          existingTitles: favorites.map((f) => f.title),
        }),
      });
      const data = (await resp.json()) as { items?: DiscoveredIdea[]; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'No pudimos generar ideas ahora.');
      }
      setAiResults(data.items || []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error consultando al curador IA.');
    } finally {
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
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)]">
        {[
          { id: 'vuestras', label: 'Vuestras' },
          { id: 'poses', label: 'Poses' },
          { id: 'favoritas', label: 'Favoritas' },
          { id: 'descubrir', label: 'Descubrir IA' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => onChangeSubTab(tab.id as FantasySubTab)}
            className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold whitespace-nowrap truncate transition-colors ${
              activeSubTab === tab.id
                ? 'bg-[var(--as-crimson)] text-white'
                : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. VUESTRAS */}
      {activeSubTab === 'vuestras' && (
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
              <span>Añadir</span>
            </button>
          </div>

          {fantasies.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2">
              <p className="font-display text-xl">Vuestro baúl secreto está vacío</p>
              <p className="text-xs text-[var(--as-muted)]">
                Propón una fantasía o activa el modo secreto para descubrir coincidencias sin presión.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {fantasies.map((f) => {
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
                        className="p-2 text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {hideDetails ? (
                      <div className="rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)] p-3 flex items-center gap-2.5 text-xs text-[var(--as-muted)]">
                        <EyeOff className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
                        <span>
                          {partnerName} propuso una fantasía en modo secreto. Si respondes &ldquo;Me atrae&rdquo;, se revelará si ambos coinciden.
                        </span>
                      </div>
                    ) : (
                      <>
                        {f.scenario && <p className="text-xs text-[var(--as-muted)] leading-relaxed">{f.scenario}</p>}
                        <LazyPhotoStrip fileNames={f.photoFileNames} />
                      </>
                    )}

                    <div className="pt-2 border-t border-[var(--as-border)]/70 flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--as-subtle)]">
                        {f.secretMode && !f.matched
                          ? `${partnerName}: oculto hasta coincidir`
                          : `${partnerName}: ${partnerInterest === 'YES' ? 'Sí' : partnerInterest === 'NO' ? 'No por ahora' : 'Pendiente'}`}
                      </span>

                      <div className="flex items-center gap-1.5">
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
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {[
              { id: 'ALL', label: 'Todas' },
              { id: 'CONEXION', label: 'Conexión' },
              { id: 'CLASICAS', label: 'Clásicas' },
              { id: 'PROFUNDAS', label: 'Profundas' },
              { id: 'AVENTURA', label: 'Aventura' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setPoseFilter(cat.id as 'ALL' | PoseCategory)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  poseFilter === cat.id
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] bg-[var(--as-card)] text-[var(--as-muted)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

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
                        aria-label="No nos va"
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
                        {status?.notes ? `Nota: ${status.notes}` : '+ Añadir nota de pareja'}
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
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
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

          {filteredFavorites.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-3">
              <p className="font-display text-xl">Aún no hay favoritas guardadas</p>
              <p className="text-xs text-[var(--as-muted)]">
                Explora &ldquo;Descubrir IA&rdquo; para guardar experiencias curadas y convertirlas en cupones.
              </p>
              <button
                onClick={() => onChangeSubTab('descubrir')}
                className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>Ir a Descubrir IA</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredFavorites.map((fav) => (
                <article
                  key={fav.id}
                  className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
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
                        className="p-2 text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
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
                    <LazyPhotoStrip fileNames={fav.photoFileNames} />
                  </div>

                  <button
                    onClick={() => handleCreateCouponFromFav(fav)}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-3 py-2 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-2 transition-colors"
                  >
                    <Gift className="w-4 h-4 text-[var(--as-gold)]" />
                    <span>
                      {couponCreatedForId === fav.id
                        ? 'Cupón enviado a Planes'
                        : `Regalar como cupón a ${partnerName}`}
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
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleCreateFantasy}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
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

            <PhotoAttachmentInput photos={fPhotos} onChange={setFPhotos} maxPhotos={4} />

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
    </div>
  );
};
