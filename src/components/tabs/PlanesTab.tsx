import React, { useState } from 'react';
import { CalendarCheck2, CalendarClock, Check, Gift, History, MessageSquareHeart, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import type {
  ActiveRole,
  Coupon,
  InitiatorRole,
  NextTimePost,
  PlanKind,
  VoteState,
  WishlistItem,
} from '../../types/asolas';
import {
  addCoupon,
  addNextTimePost,
  completePlanToHistory,
  deleteSubcollectionDoc,
  redeemCouponAndCreatePlan,
  updateNextTimePost,
} from '../../services/coupleService';

export type PlanesSubTab = 'propuestas' | 'cupones';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName: string;
  partnerName: string;
  activeSubTab: PlanesSubTab;
  onChangeSubTab: (t: PlanesSubTab) => void;
  posts: NextTimePost[];
  coupons: Coupon[];
  wishlistItems: WishlistItem[];
  onPlanLoggedToHistory?: (planTitle: string) => void;
}

const PLAN_KIND_LABELS: Record<PlanKind, string> = {
  ROMANTIC_DATE: 'Cita romántica',
  UPCOMING_PLAN: 'Próximo plan',
  SPECIAL_ACTIVITY: 'Actividad especial',
  WISHLIST_PICK: 'De la lista',
};

const PLAN_TO_CATEGORY: Record<PlanKind, string> = {
  ROMANTIC_DATE: 'ROMANCE',
  UPCOMING_PLAN: 'ROMANCE',
  SPECIAL_ACTIVITY: 'SENSORIAL',
  WISHLIST_PICK: 'ROMANCE',
};

const PRESET_ACCESSORIES = [
  'Juguetes',
  'Esposas / ataduras',
  'Trajes / lencería',
  'Venda de ojos',
  'Aceites / velas',
  'Lubricante',
  'Dados / cartas',
];

function todayDateInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const VOTE_LABELS: Record<VoteState, string> = {
  PENDING: 'Pendiente',
  YES: 'Sí',
  MAYBE: 'Quizás',
  NO: 'No',
};

export const PlanesTab: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  myName,
  partnerName,
  activeSubTab,
  onChangeSubTab,
  posts,
  coupons,
  wishlistItems,
  onPlanLoggedToHistory,
}) => {
  const [showAddPlan, setShowAddPlan] = useState(false);
  const [editingPlan, setEditingPlan] = useState<NextTimePost | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pMessage, setPMessage] = useState('');
  const [pKind, setPKind] = useState<PlanKind>('ROMANTIC_DATE');
  const [pWhen, setPWhen] = useState('');
  const [pWishId, setPWishId] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  const [showAddCoupon, setShowAddCoupon] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cCat, setCCat] = useState('Mimo');
  const [savingCoupon, setSavingCoupon] = useState(false);

  const [redeemTarget, setRedeemTarget] = useState<Coupon | null>(null);
  const [redeemWhen, setRedeemWhen] = useState('Este fin de semana');
  const [redeeming, setRedeeming] = useState(false);

  const [reactingPostId, setReactingPostId] = useState<string | null>(null);
  const [reactionDraft, setReactionDraft] = useState('');

  // Complete plan -> Historial modal state
  const [completeTarget, setCompleteTarget] = useState<NextTimePost | null>(null);
  const [logTitle, setLogTitle] = useState('');
  const [logDate, setLogDate] = useState(todayDateInput);
  const [logCategory, setLogCategory] = useState('ROMANCE');
  const [logRating, setLogRating] = useState(5);
  const [logInitiatedBy, setLogInitiatedBy] = useState<InitiatorRole>('BOTH');
  const [logAccessories, setLogAccessories] = useState<string[]>([]);
  const [logNotes, setLogNotes] = useState('');
  const [completingPlan, setCompletingPlan] = useState(false);

  const openCompletePlanModal = (post: NextTimePost) => {
    setCompleteTarget(post);
    setLogTitle(post.title);
    setLogDate(todayDateInput());
    setLogCategory(PLAN_TO_CATEGORY[post.planKind] || 'ROMANCE');
    setLogRating(5);
    setLogInitiatedBy('BOTH');
    setLogAccessories([]);
    setLogNotes('');
  };

  const handleToggleLogAccessory = (acc: string) => {
    setLogAccessories((prev) =>
      prev.includes(acc) ? prev.filter((a) => a !== acc) : [...prev, acc]
    );
  };

  const handleCompletePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget || !logTitle.trim() || completingPlan) return;
    setCompletingPlan(true);
    try {
      const [y, m, d] = logDate.split('-').map(Number);
      const occurredAtMillis =
        y && m && d ? new Date(y, m - 1, d, 21, 0, 0).getTime() : Date.now();
      const firstMentionId = completeTarget.mentionedItemIds?.[0] || '';
      const matchedWish = firstMentionId
        ? wishlistItems.find((w) => w.id === firstMentionId)
        : undefined;
      await completePlanToHistory(
        coupleId,
        uid,
        completeTarget,
        {
          title: logTitle.trim().slice(0, 140),
          category: logCategory,
          rating: logRating,
          initiatedBy: logInitiatedBy,
          occurredAtMillis,
          notes: logNotes.trim().slice(0, 1000),
          accessories: logAccessories,
          linkedItemId: matchedWish?.id || '',
        },
        Boolean(matchedWish)
      );
      const doneTitle = logTitle.trim();
      setCompleteTarget(null);
      onPlanLoggedToHistory?.(doneTitle);
    } finally {
      setCompletingPlan(false);
    }
  };

  const openCreatePlanModal = () => {
    setEditingPlan(null);
    setPTitle('');
    setPMessage('');
    setPKind('ROMANTIC_DATE');
    setPWhen('');
    setPWishId('');
    setShowAddPlan(true);
  };

  const openEditPlanModal = (post: NextTimePost) => {
    setEditingPlan(post);
    setPTitle(post.title);
    setPMessage(post.message || '');
    setPKind(post.planKind);
    setPWhen(post.targetWhen || '');
    setPWishId(post.mentionedItemIds?.[0] || '');
    setShowAddPlan(true);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    setSavingPlan(true);
    try {
      const linkedWish = wishlistItems.find((w) => w.id === pWishId);
      if (editingPlan) {
        await updateNextTimePost(coupleId, editingPlan.id, {
          title: pTitle.trim().slice(0, 140),
          message: pMessage.trim().slice(0, 1000),
          planKind: pKind,
          targetWhen: pWhen.trim().slice(0, 120),
          mentionedItemIds: linkedWish ? [linkedWish.id] : [],
          mentionedItemTitles: linkedWish ? [linkedWish.title] : [],
        });
      } else {
        await addNextTimePost(coupleId, uid, {
          authorRole: myRole,
          title: pTitle,
          message: pMessage,
          planKind: pKind,
          targetWhen: pWhen,
          mentionedItemIds: linkedWish ? [linkedWish.id] : [],
          mentionedItemTitles: linkedWish ? [linkedWish.title] : [],
          partnerReaction: '',
          partnerOneVote: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
          partnerTwoVote: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
          status: 'ACTIVE',
        });
      }
      setEditingPlan(null);
      setPTitle('');
      setPMessage('');
      setPWhen('');
      setPWishId('');
      setShowAddPlan(false);
    } finally {
      setSavingPlan(false);
    }
  };

  const handleVote = async (post: NextTimePost, vote: VoteState) => {
    await updateNextTimePost(
      coupleId,
      post.id,
      myRole === 'PARTNER_ONE' ? { partnerOneVote: vote } : { partnerTwoVote: vote }
    );
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim()) return;
    setSavingCoupon(true);
    try {
      await addCoupon(coupleId, uid, {
        title: cTitle,
        description: cDesc,
        categoryLabel: cCat,
        issuedByRole: myRole,
        recipientRole: myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE',
        status: 'AVAILABLE',
      });
      setCTitle('');
      setCDesc('');
      setShowAddCoupon(false);
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleRedeemConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemTarget) return;
    setRedeeming(true);
    try {
      await redeemCouponAndCreatePlan(coupleId, uid, myRole, redeemTarget, redeemWhen);
      setRedeemTarget(null);
      onChangeSubTab('propuestas');
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)]">
        <button
          onClick={() => onChangeSubTab('propuestas')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
            activeSubTab === 'propuestas'
              ? 'bg-[var(--as-crimson)] text-white'
              : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
          }`}
        >
          Propuestas ({posts.filter((p) => p.status === 'ACTIVE').length})
        </button>
        <button
          onClick={() => onChangeSubTab('cupones')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
            activeSubTab === 'cupones'
              ? 'bg-[var(--as-crimson)] text-white'
              : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
          }`}
        >
          Cupones ({coupons.filter((c) => c.status === 'AVAILABLE').length})
        </button>
      </div>

      {activeSubTab === 'propuestas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Próximos planes</h2>
              <p className="text-xs text-[var(--as-muted)]">Propuestas con votación de ambos para elegir la siguiente cita.</p>
            </div>
            <button
              onClick={openCreatePlanModal}
              className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Proponer</span>
            </button>
          </div>

          {posts.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2">
              <p className="font-display text-xl">Sin propuestas activas</p>
              <p className="text-xs text-[var(--as-muted)]">
                Propón una cita, escapada o actividad especial, o canjea uno de tus cupones.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {posts.map((post) => {
                const myVote = myRole === 'PARTNER_ONE' ? post.partnerOneVote : post.partnerTwoVote;
                const partnerVote = myRole === 'PARTNER_ONE' ? post.partnerTwoVote : post.partnerOneVote;
                const bothYes = post.partnerOneVote === 'YES' && post.partnerTwoVote === 'YES';

                return (
                  <article
                    key={post.id}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      bothYes && post.status === 'ACTIVE'
                        ? 'border-[var(--as-gold)]/70 bg-[var(--as-card)]'
                        : 'border-[var(--as-border)] bg-[var(--as-card)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--as-muted)]">
                          <span className="text-[var(--as-gold)] font-medium">{PLAN_KIND_LABELS[post.planKind]}</span>
                          {post.targetWhen && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{post.targetWhen}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{post.status === 'DONE' ? 'Realizado' : bothYes ? 'Confirmado' : 'Votando'}</span>
                        </div>
                        <h3 className="text-base font-semibold text-[var(--as-text)] mt-1 break-words">{post.title}</h3>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={() =>
                            updateNextTimePost(coupleId, post.id, {
                              status: post.status === 'DONE' ? 'ACTIVE' : 'DONE',
                            })
                          }
                          aria-label="Cambiar estado"
                          className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors ${
                            post.status === 'DONE' ? 'text-[var(--as-gold)]' : 'text-[var(--as-subtle)] hover:text-[var(--as-text)]'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditPlanModal(post)}
                          aria-label="Editar propuesta"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-gold)]"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteSubcollectionDoc(coupleId, 'nextTimePosts', post.id)}
                          aria-label="Eliminar propuesta"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {post.message && <p className="text-xs text-[var(--as-muted)] leading-relaxed">{post.message}</p>}

                    {post.mentionedItemTitles && post.mentionedItemTitles.length > 0 && (
                      <p className="text-[11px] text-[var(--as-gold)]">
                        Vinculado: {post.mentionedItemTitles.join(' · ')}
                      </p>
                    )}

                    {post.partnerReaction && (
                      <p className="text-[11px] text-[var(--as-muted)] flex items-center gap-1.5">
                        <MessageSquareHeart className="w-3.5 h-3.5 text-[var(--as-gold)] shrink-0" />
                        <span>Nota rápida: {post.partnerReaction}</span>
                      </p>
                    )}

                    <div className="pt-2 border-t border-[var(--as-border)]/70 space-y-2">
                      <div className="flex items-center justify-between text-xs text-[var(--as-subtle)]">
                        <span>
                          Pareja: <strong className="text-[var(--as-text)]">{VOTE_LABELS[partnerVote]}</strong>
                        </span>
                        <span>
                          Mi voto: <strong className="text-[var(--as-text)]">{VOTE_LABELS[myVote]}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {(['YES', 'MAYBE', 'NO'] as VoteState[]).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleVote(post, v)}
                            className={`min-h-[38px] rounded-lg text-xs font-medium border transition-colors ${
                              myVote === v
                                ? v === 'YES'
                                  ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                                  : 'bg-[var(--as-elevated)] border-[var(--as-gold)] text-[var(--as-gold)]'
                                : 'border-[var(--as-border)] text-[var(--as-muted)]'
                            }`}
                          >
                            {VOTE_LABELS[v]}
                          </button>
                        ))}
                      </div>

                      {reactingPostId === post.id ? (
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            maxLength={240}
                            value={reactionDraft}
                            onChange={(e) => setReactionDraft(e.target.value)}
                            placeholder="Agrega una reacción o nota breve..."
                            className="flex-1 min-h-[36px] rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2.5 text-xs text-[var(--as-text)]"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              await updateNextTimePost(coupleId, post.id, {
                                partnerReaction: reactionDraft.trim().slice(0, 240),
                              });
                              setReactingPostId(null);
                            }}
                            className="px-3 rounded-lg bg-[var(--as-gold)] text-black text-xs font-semibold"
                          >
                            Guardar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReactingPostId(post.id);
                            setReactionDraft(post.partnerReaction || '');
                          }}
                          className="text-[11px] text-[var(--as-subtle)] hover:text-[var(--as-text)] text-left"
                        >
                          {post.partnerReaction ? 'Editar reacción' : '+ Agregar reacción rápida'}
                        </button>
                      )}

                      {post.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => openCompletePlanModal(post)}
                          className="w-full min-h-[40px] rounded-xl border border-[var(--as-gold)]/55 bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-3 text-xs font-semibold text-[var(--as-gold)] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <CalendarCheck2 className="w-4 h-4" />
                          <span>Marcar cumplido y guardar en historial</span>
                        </button>
                      ) : (
                        <p className="text-[11px] text-[var(--as-gold)] flex items-center gap-1.5 pt-0.5">
                          <History className="w-3.5 h-3.5" />
                          <span>Plan marcado como realizado</span>
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'cupones' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Cupones intercambiables</h2>
              <p className="text-xs text-[var(--as-muted)]">Al canjear un cupón, se crea automáticamente un plan compartido.</p>
            </div>
            <button
              onClick={() => setShowAddCoupon(true)}
              className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Crear cupón</span>
            </button>
          </div>

          {coupons.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2">
              <p className="font-display text-xl">No hay cupones todavía</p>
              <p className="text-xs text-[var(--as-muted)]">
                Crea un cupón especial para tu pareja o regala uno desde tus Fantasías Favoritas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {coupons.map((coupon) => {
                const isForMe = coupon.recipientRole === myRole;
                const isAvailable = coupon.status === 'AVAILABLE';

                return (
                  <article
                    key={coupon.id}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                      isAvailable
                        ? 'border-[var(--as-gold)]/50 bg-[var(--as-card)]'
                        : 'border-[var(--as-border)] bg-[var(--as-card)] opacity-75'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                          <span className="text-[var(--as-gold)] font-medium">{coupon.categoryLabel || 'Especial'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{isForMe ? 'Para ti' : 'Para pareja'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{isAvailable ? 'Disponible' : 'Canjeado'}</span>
                        </div>
                        <button
                          onClick={() => deleteSubcollectionDoc(coupleId, 'coupons', coupon.id)}
                          aria-label="Eliminar cupón"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)] shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <h3 className="text-base font-semibold text-[var(--as-text)]">{coupon.title}</h3>
                      {coupon.description && <p className="text-xs text-[var(--as-muted)]">{coupon.description}</p>}
                    </div>

                    {isAvailable ? (
                      <button
                        onClick={() => setRedeemTarget(coupon)}
                        className="min-h-[42px] w-full rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3 py-2 text-xs font-semibold text-white flex items-center justify-center gap-2"
                      >
                        <Gift className="w-4 h-4" />
                        <span>Canjear y agendar plan</span>
                      </button>
                    ) : (
                      <div className="text-xs text-[var(--as-gold)] flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4" />
                        <span>Plan agendado automáticamente</span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Add Plan */}
      {showAddPlan && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddPlan(false);
              setEditingPlan(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreatePlan}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">
                {editingPlan ? 'Editar propuesta' : 'Proponer plan'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddPlan(false);
                  setEditingPlan(null);
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={140}
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="Título del plan"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={pKind}
                onChange={(e) => setPKind(e.target.value as PlanKind)}
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="ROMANTIC_DATE">Cita romántica</option>
                <option value="UPCOMING_PLAN">Próximo plan</option>
                <option value="SPECIAL_ACTIVITY">Actividad especial</option>
                <option value="WISHLIST_PICK">De la lista</option>
              </select>
              <input
                type="text"
                maxLength={120}
                value={pWhen}
                onChange={(e) => setPWhen(e.target.value)}
                placeholder="¿Cuándo? Ej. Viernes 21h"
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              />
            </div>
            {wishlistItems.length > 0 && (
              <select
                value={pWishId}
                onChange={(e) => setPWishId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="">Vincular un deseo de la lista (opcional)</option>
                {wishlistItems.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                  </option>
                ))}
              </select>
            )}
            <textarea
              rows={3}
              maxLength={1000}
              value={pMessage}
              onChange={(e) => setPMessage(e.target.value)}
              placeholder="Mensaje o detalles..."
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
            />
            <button
              type="submit"
              disabled={savingPlan}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] text-sm font-semibold text-white"
            >
              {savingPlan ? 'Guardando...' : editingPlan ? 'Guardar cambios' : 'Publicar propuesta'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Add Coupon */}
      {showAddCoupon && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddCoupon(false);
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreateCoupon}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Regalar cupón</h3>
              <button type="button" onClick={() => setShowAddCoupon(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={140}
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Ej. Cupón por masaje de 30 minutos"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
            <input
              type="text"
              maxLength={60}
              value={cCat}
              onChange={(e) => setCCat(e.target.value)}
              placeholder="Categoría (ej. Sensorial, Mimo, Sorpresa)"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
            <textarea
              rows={3}
              maxLength={600}
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Condiciones o promesa especial..."
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
            />
            <button
              type="submit"
              disabled={savingCoupon}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] text-sm font-semibold text-white"
            >
              {savingCoupon ? 'Creando...' : 'Enviar cupón a pareja'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Redeem Coupon */}
      {redeemTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setRedeemTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleRedeemConfirm}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Canjear cupón</h3>
              <button type="button" onClick={() => setRedeemTarget(null)} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[var(--as-text)] font-medium">{redeemTarget.title}</p>
            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">¿Para cuándo lo agendarán?</label>
              <input
                type="text"
                required
                maxLength={120}
                value={redeemWhen}
                onChange={(e) => setRedeemWhen(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
              />
            </div>
            <button
              type="submit"
              disabled={redeeming}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] text-sm font-semibold text-white"
            >
              {redeeming ? 'Canjeando...' : 'Confirmar canje y crear plan'}
            </button>
          </form>
        </div>
      )}

      {/* Modal Complete Plan -> Historial */}
      {completeTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !completingPlan) setCompleteTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCompletePlanSubmit}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[var(--as-text)]">
                  Registrar en historial
                </h3>
                <p className="text-xs text-[var(--as-muted)] mt-0.5">
                  Marca este plan como cumplido y guarda el recuerdo en su calendario.
                </p>
              </div>
              <button
                type="button"
                disabled={completingPlan}
                onClick={() => setCompleteTarget(null)}
                aria-label="Cerrar"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)] shrink-0"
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
                value={logTitle}
                onChange={(e) => setLogTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="text-xs text-[var(--as-muted)]">Fecha</label>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[var(--as-muted)]">Categoría</label>
                <select
                  value={logCategory}
                  onChange={(e) => setLogCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                >
                  <option value="ROMANCE">Romance</option>
                  <option value="SENSORIAL">Sensorial</option>
                  <option value="JUEGOS">Juegos</option>
                  <option value="LUGARES">Lugares</option>
                  <option value="FANTASIAS">Fantasías</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Calificación</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setLogRating(star)}
                    aria-label={`${star} estrellas`}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] flex items-center justify-center"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= logRating
                          ? 'text-[var(--as-gold)] fill-[var(--as-gold)]'
                          : 'text-[var(--as-subtle)]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">¿Quién tomó la iniciativa?</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'BOTH', label: 'Ambos' },
                  { id: myRole, label: 'Yo' },
                  {
                    id: myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE',
                    label: partnerName,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLogInitiatedBy(opt.id as InitiatorRole)}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-medium border truncate ${
                      logInitiatedBy === opt.id
                        ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                        : 'border-[var(--as-border)] text-[var(--as-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Accesorios usados (opcional)</label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_ACCESSORIES.map((acc) => {
                  const active = logAccessories.includes(acc);
                  return (
                    <button
                      key={acc}
                      type="button"
                      onClick={() => handleToggleLogAccessory(acc)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        active
                          ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                          : 'border-[var(--as-border)] bg-[var(--as-bg)] text-[var(--as-muted)]'
                      }`}
                    >
                      {acc}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--as-muted)]">Nota breve (opcional)</label>
              <textarea
                rows={2}
                maxLength={1000}
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="¿Qué fue lo mejor del momento?"
                className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2.5 text-sm text-[var(--as-text)] resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={completingPlan}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white disabled:opacity-60"
            >
              {completingPlan ? 'Guardando...' : 'Confirmar y guardar en historial'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
