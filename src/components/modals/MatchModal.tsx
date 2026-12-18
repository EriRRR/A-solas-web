import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Heart,
  HelpCircle,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { POSES_CATALOG, type PoseCatalogItem } from '../../data/posesCatalog';
import {
  addNextTimePost,
  deleteMatchVote,
  makeMatchVoteId,
  upsertMatchVote,
} from '../../services/coupleService';
import type {
  ActiveRole,
  Fantasy,
  MatchTargetType,
  MatchVote,
  MatchVoteChoice,
  WishlistItem,
} from '../../types/asolas';
import { PoseIllustration } from '../PoseIllustration';
import { ReferenceBanner } from '../ReferenceVisual';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  partnerName: string;
  wishlistItems: WishlistItem[];
  fantasies: Fantasy[];
  matchVotes: MatchVote[];
  onClose: () => void;
}

type MatchView = 'votar' | 'coincidencias';
type TargetFilter = 'ALL' | MatchTargetType;

interface MatchDeckItem {
  key: string;
  targetType: MatchTargetType;
  targetId: string;
  title: string;
  subtitle: string;
  description: string;
  categoryLabel: string;
  photoFileNames?: string[];
  pose?: PoseCatalogItem;
}

const TARGET_LABEL: Record<MatchTargetType, string> = {
  WISH: 'Deseo',
  FANTASY: 'Fantasía',
  POSE: 'Pose',
};

const FILTER_OPTIONS: Array<{ id: TargetFilter; label: string }> = [
  { id: 'ALL', label: 'Todo' },
  { id: 'WISH', label: 'Deseos' },
  { id: 'FANTASY', label: 'Fantasías' },
  { id: 'POSE', label: 'Poses' },
];

export const MatchModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  partnerName,
  wishlistItems,
  fantasies,
  matchVotes,
  onClose,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [view, setView] = useState<MatchView>('votar');
  const [filter, setFilter] = useState<TargetFilter>('ALL');
  const [saving, setSaving] = useState(false);
  const [matchBanner, setMatchBanner] = useState<string | null>(null);
  const [proposedKeys, setProposedKeys] = useState<Record<string, boolean>>({});
  const [lastVoteUndo, setLastVoteUndo] = useState<{
    voteId: string;
    previousVote: MatchVoteChoice | null;
    targetType: MatchTargetType;
    targetId: string;
    targetTitle: string;
  } | null>(null);

  // Build unified deck of wishes, fantasies, and poses
  const allItems = useMemo<MatchDeckItem[]>(() => {
    const wishDeck: MatchDeckItem[] = wishlistItems
      .filter((w) => !w.completed)
      .map((w) => ({
        key: `WISH:${w.id}`,
        targetType: 'WISH',
        targetId: w.id,
        title: w.title,
        subtitle: w.category,
        description: w.notes || 'Deseo de su lista compartida.',
        categoryLabel: w.category,
        photoFileNames: w.photoFileNames,
      }));

    const fantasyDeck: MatchDeckItem[] = fantasies.map((f) => ({
      key: `FANTASY:${f.id}`,
      targetType: 'FANTASY',
      targetId: f.id,
      title: f.title,
      subtitle: f.mood,
      description: f.scenario || 'Fantasía propuesta para explorar juntos.',
      categoryLabel: f.mood,
      photoFileNames: f.photoFileNames,
    }));

    const poseDeck: MatchDeckItem[] = POSES_CATALOG.map((p) => ({
      key: `POSE:${p.id}`,
      targetType: 'POSE',
      targetId: p.id,
      title: p.name,
      subtitle: `${p.category} · Intensidad ${p.intimacyLevel}`,
      description: p.description,
      categoryLabel: p.category,
      pose: p,
    }));

    return [...wishDeck, ...fantasyDeck, ...poseDeck];
  }, [wishlistItems, fantasies]);

  const myVotesMap = useMemo(() => {
    const map = new Map<string, MatchVote>();
    for (const v of matchVotes) {
      if (v.userId === uid) {
        map.set(`${v.targetType}:${v.targetId}`, v);
      }
    }
    return map;
  }, [matchVotes, uid]);

  // Only keep partner's YES votes in memory for mutual match detection — never expose NO/MAYBE
  const partnerYesKeys = useMemo(() => {
    const set = new Set<string>();
    for (const v of matchVotes) {
      if (v.userId !== uid && v.vote === 'YES') {
        set.add(`${v.targetType}:${v.targetId}`);
      }
    }
    return set;
  }, [matchVotes, uid]);

  const scopedItems = useMemo(
    () => (filter === 'ALL' ? allItems : allItems.filter((item) => item.targetType === filter)),
    [allItems, filter]
  );

  const pendingItems = useMemo(
    () => scopedItems.filter((item) => !myVotesMap.has(item.key)),
    [scopedItems, myVotesMap]
  );

  const mutualMatches = useMemo(() => {
    const itemByKey = new Map(allItems.map((i) => [i.key, i]));
    const list: MatchDeckItem[] = [];
    for (const [key, myVote] of myVotesMap.entries()) {
      if (myVote.vote !== 'YES' || !partnerYesKeys.has(key)) continue;
      if (filter !== 'ALL' && myVote.targetType !== filter) continue;
      const found = itemByKey.get(key);
      if (found) {
        list.push(found);
      } else {
        list.push({
          key,
          targetType: myVote.targetType,
          targetId: myVote.targetId,
          title: myVote.targetTitle,
          subtitle: TARGET_LABEL[myVote.targetType],
          description: 'Ambos eligieron Sí en esta idea.',
          categoryLabel: TARGET_LABEL[myVote.targetType],
        });
      }
    }
    return list;
  }, [allItems, myVotesMap, partnerYesKeys, filter]);

  const totalMutualCount = useMemo(() => {
    let count = 0;
    for (const [key, myVote] of myVotesMap.entries()) {
      if (myVote.vote === 'YES' && partnerYesKeys.has(key)) count++;
    }
    return count;
  }, [myVotesMap, partnerYesKeys]);

  const votedInScope = scopedItems.length - pendingItems.length;
  const currentItem = pendingItems[0] || null;

  const handleVote = async (item: MatchDeckItem, choice: MatchVoteChoice) => {
    if (saving) return;
    setSaving(true);
    setMatchBanner(null);
    const existing = myVotesMap.get(item.key);
    try {
      const voteId = await upsertMatchVote(
        coupleId,
        uid,
        myRole,
        item.targetType,
        item.targetId,
        item.title,
        choice,
        Boolean(existing)
      );
      setLastVoteUndo({
        voteId,
        previousVote: existing?.vote ?? null,
        targetType: item.targetType,
        targetId: item.targetId,
        targetTitle: item.title,
      });
      if (choice === 'YES' && partnerYesKeys.has(item.key)) {
        setMatchBanner(`Coincidencia mutua: ${item.title}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    if (!lastVoteUndo || saving) return;
    setSaving(true);
    setMatchBanner(null);
    try {
      if (lastVoteUndo.previousVote) {
        await upsertMatchVote(
          coupleId,
          uid,
          myRole,
          lastVoteUndo.targetType,
          lastVoteUndo.targetId,
          lastVoteUndo.targetTitle,
          lastVoteUndo.previousVote,
          true
        );
      } else {
        await deleteMatchVote(
          coupleId,
          lastVoteUndo.voteId || makeMatchVoteId(lastVoteUndo.targetType, lastVoteUndo.targetId, uid)
        );
      }
      setLastVoteUndo(null);
    } finally {
      setSaving(false);
    }
  };

  const handleProposePlan = async (item: MatchDeckItem) => {
    if (proposedKeys[item.key]) return;
    await addNextTimePost(coupleId, uid, {
      authorRole: myRole,
      title: item.title,
      message: `¡Coincidimos en Match privado! ${item.description}`.slice(0, 1000),
      planKind: item.targetType === 'WISH' ? 'WISHLIST_PICK' : 'SPECIAL_ACTIVITY',
      targetWhen: 'Próxima cita',
      mentionedItemIds: item.targetType === 'WISH' ? [item.targetId] : [],
      mentionedItemTitles: item.targetType === 'WISH' ? [item.title] : [],
      partnerReaction: 'Desde Match privado',
      partnerOneVote: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
      partnerTwoVote: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
      status: 'ACTIVE',
    });
    setProposedKeys((prev) => ({ ...prev, [item.key]: true }));
  };

  const handleResetCategoryVotes = async () => {
    if (saving) return;
    setSaving(true);
    try {
      for (const item of scopedItems) {
        const vote = myVotesMap.get(item.key);
        if (vote && vote.vote !== 'YES') {
          await deleteMatchVote(coupleId, vote.id);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const hasNonYesToRevisit = useMemo(
    () => scopedItems.some((item) => {
      const v = myVotesMap.get(item.key);
      return v && v.vote !== 'YES';
    }),
    [scopedItems, myVotesMap]
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3 border-b border-[var(--as-border)] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-[var(--as-crimson-bright)] shrink-0" />
              <h3 className="font-display text-2xl font-semibold text-[var(--as-text)]">
                Match privado
              </h3>
            </div>
            <p className="text-xs text-[var(--as-muted)] mt-0.5 leading-relaxed">
              Vota en silencio. Solo se revela cuando tú y {partnerName} eligen &ldquo;Sí&rdquo;.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Match privado"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)] hover:text-[var(--as-text)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* View switcher + target filters */}
        <div className="px-5 pt-3 pb-2 space-y-2.5 shrink-0 border-b border-[var(--as-border)]/70">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)]">
            <button
              type="button"
              onClick={() => setView('votar')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                view === 'votar'
                  ? 'bg-[var(--as-crimson)] text-white'
                  : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
              }`}
            >
              Votar · {pendingItems.length}
            </button>
            <button
              type="button"
              onClick={() => setView('coincidencias')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                view === 'coincidencias'
                  ? 'bg-[var(--as-crimson)] text-white'
                  : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
              }`}
            >
              Coincidencias · {totalMutualCount}
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  filter === opt.id
                    ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                    : 'border-[var(--as-border)] bg-[var(--as-bg)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 pb-safe space-y-4">
          {matchBanner && (
            <div className="rounded-xl border border-[var(--as-gold)]/70 bg-[var(--as-elevated)] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
                <p className="text-xs font-semibold text-[var(--as-gold)] truncate">
                  {matchBanner}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setView('coincidencias');
                  setMatchBanner(null);
                }}
                className="text-xs font-semibold text-[var(--as-text)] underline whitespace-nowrap shrink-0"
              >
                Ver
              </button>
            </div>
          )}

          {view === 'votar' ? (
            currentItem ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-[11px] text-[var(--as-muted)]">
                  <span>
                    <span className="font-mono-num">{votedInScope}</span> de{' '}
                    <span className="font-mono-num">{scopedItems.length}</span> votados
                  </span>
                  {lastVoteUndo && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1 text-[var(--as-gold)] hover:underline disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Deshacer último</span>
                    </button>
                  )}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentItem.key}
                    initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12, scale: prefersReducedMotion ? 1 : 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -10, scale: prefersReducedMotion ? 1 : 0.98 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-4 space-y-3"
                  >
                    {currentItem.pose ? (
                      <PoseIllustration artType={currentItem.pose.artType} />
                    ) : (
                      <ReferenceBanner
                        title={currentItem.title}
                        details={currentItem.description}
                        category={currentItem.categoryLabel}
                        photoFileNames={currentItem.photoFileNames}
                        coupleId={coupleId}
                      />
                    )}

                    <div className="space-y-1">
                      <p className="text-[11px] text-[var(--as-gold)] font-medium">
                        {TARGET_LABEL[currentItem.targetType]} · {currentItem.subtitle}
                      </p>
                      <h4 className="font-display text-2xl font-semibold text-[var(--as-text)] leading-tight">
                        {currentItem.title}
                      </h4>
                      <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                        {currentItem.description}
                      </p>
                      {currentItem.pose && (
                        <p className="text-[11px] text-[var(--as-subtle)] pt-0.5">
                          Consejo: {currentItem.pose.tip}
                        </p>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVote(currentItem, 'PASS')}
                    className="min-h-[52px] rounded-xl border border-[var(--as-border)] bg-[var(--as-bg)] hover:border-[var(--as-subtle)] text-xs font-semibold text-[var(--as-muted)] hover:text-[var(--as-text)] flex flex-col items-center justify-center gap-0.5 disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                    <span>Paso</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVote(currentItem, 'MAYBE')}
                    className="min-h-[52px] rounded-xl border border-[var(--as-gold)]/50 bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-semibold text-[var(--as-gold)] flex flex-col items-center justify-center gap-0.5 disabled:opacity-50"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span>Quizás</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVote(currentItem, 'YES')}
                    className="min-h-[52px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex flex-col items-center justify-center gap-0.5 disabled:opacity-50"
                  >
                    <Heart className="w-4 h-4" />
                    <span>Sí, quiero</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-3">
                <Sparkles className="w-7 h-7 text-[var(--as-gold)] mx-auto" />
                <p className="font-display text-2xl text-[var(--as-text)]">
                  ¡Ya votaste todo en esta vista!
                </p>
                <p className="text-xs text-[var(--as-muted)] max-w-xs mx-auto leading-relaxed">
                  Revisa tus coincidencias mutuas o vuelve a evaluar los que dejaste en Quizás o Paso.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setView('coincidencias')}
                    className="min-h-[42px] px-4 rounded-xl bg-[var(--as-crimson)] text-xs font-semibold text-white"
                  >
                    Ver coincidencias ({totalMutualCount})
                  </button>
                  {hasNonYesToRevisit && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleResetCategoryVotes}
                      className="min-h-[42px] px-4 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-text)] disabled:opacity-50"
                    >
                      Repasar Quizás y Paso
                    </button>
                  )}
                </div>
              </div>
            )
          ) : mutualMatches.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="font-display text-xl text-[var(--as-text)]">
                Aún no hay coincidencias aquí
              </p>
              <p className="text-xs text-[var(--as-muted)] max-w-xs mx-auto leading-relaxed">
                Cuando ambos elijan &ldquo;Sí, quiero&rdquo; en el mismo deseo, fantasía o pose, aparecerá aquí automáticamente.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {mutualMatches.map((item) => {
                const proposed = Boolean(proposedKeys[item.key]);
                return (
                  <article
                    key={item.key}
                    className="rounded-2xl border border-[var(--as-gold)]/55 bg-[var(--as-elevated)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[var(--as-gold)] font-medium">
                          {TARGET_LABEL[item.targetType]} · {item.subtitle}
                        </p>
                        <h4 className="text-base font-semibold text-[var(--as-text)] mt-0.5 break-words">
                          {item.title}
                        </h4>
                      </div>
                      <Sparkles className="w-4 h-4 text-[var(--as-gold)] shrink-0 mt-1" />
                    </div>
                    <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                      {item.description}
                    </p>
                    <button
                      type="button"
                      disabled={proposed}
                      onClick={() => handleProposePlan(item)}
                      className={`w-full min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                        proposed
                          ? 'border-[var(--as-gold)]/50 bg-[var(--as-card)] text-[var(--as-gold)]'
                          : 'border-[var(--as-crimson)] bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-white'
                      }`}
                    >
                      {proposed ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Plan propuesto en Planes</span>
                        </>
                      ) : (
                        <>
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Proponer como cita</span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
