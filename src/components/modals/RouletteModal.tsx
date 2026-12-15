import React, { useMemo, useState } from 'react';
import { CalendarPlus, Dices, Sparkles, X } from 'lucide-react';
import { POSES_CATALOG } from '../../data/posesCatalog';
import { addNextTimePost } from '../../services/coupleService';
import type { ActiveRole, WishlistItem } from '../../types/asolas';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  wishlistItems: WishlistItem[];
  onClose: () => void;
}

const FALLBACK_PROMPTS = [
  { title: 'Masaje de 15 minutos con luz tenue', detail: 'Sin prisas, alternando ritmo y temperatura.' },
  { title: 'Tres canciones lentas bailando pegados', detail: 'Con el teléfono en silencio y contacto cercano.' },
  { title: 'Vendar los ojos y adivinar tres caricias', detail: 'Exploren texturas suaves con calma.' },
  { title: 'Juego de susurros al oído', detail: 'Cada uno dice algo que desea vivir esta semana.' },
];

export const RouletteModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  wishlistItems,
  onClose,
}) => {
  const pool = useMemo(() => {
    const acceptedWishes = wishlistItems
      .filter((w) => w.myConsent !== 'DECLINE' && w.partnerConsent !== 'DECLINE')
      .map((w) => ({
        title: w.title,
        detail: w.notes || `De vuestra lista (${w.category})`,
        source: 'Lista de deseos',
      }));
    const poses = POSES_CATALOG.slice(0, 6).map((p) => ({
      title: `Probar: ${p.name}`,
      detail: p.subtitle,
      source: 'Catálogo de poses',
    }));
    const prompts = FALLBACK_PROMPTS.map((p) => ({ ...p, source: 'Sugerencia sorpresa' }));
    return [...acceptedWishes, ...poses, ...prompts];
  }, [wishlistItems]);

  const [picked, setPicked] = useState(() => pool[Math.floor(Math.random() * pool.length)]);
  const [spinning, setSpinning] = useState(false);
  const [scheduled, setScheduled] = useState(false);

  const spin = () => {
    setSpinning(true);
    setScheduled(false);
    setTimeout(() => {
      const next = pool[Math.floor(Math.random() * pool.length)];
      setPicked(next);
      setSpinning(false);
    }, 360);
  };

  const handleSchedule = async () => {
    await addNextTimePost(coupleId, uid, {
      authorRole: myRole,
      title: picked.title,
      message: `${picked.source}: ${picked.detail}`,
      planKind: 'SPECIAL_ACTIVITY',
      targetWhen: 'Esta noche',
      mentionedItemIds: [],
      mentionedItemTitles: [],
      partnerReaction: '',
      partnerOneVote: myRole === 'PARTNER_ONE' ? 'YES' : 'PENDING',
      partnerTwoVote: myRole === 'PARTNER_TWO' ? 'YES' : 'PENDING',
      status: 'ACTIVE',
    });
    setScheduled(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dices className="w-5 h-5 text-[var(--as-gold)]" />
            <h3 className="font-display text-2xl font-semibold">Ruleta sorpresa</h3>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className={`rounded-2xl border border-[var(--as-gold)]/50 bg-[var(--as-elevated)] p-6 text-center space-y-2 transition-opacity ${
            spinning ? 'opacity-40' : 'opacity-100'
          }`}
        >
          <p className="text-[11px] text-[var(--as-gold)] uppercase tracking-widest">{picked.source}</p>
          <h4 className="font-display text-2xl font-semibold text-[var(--as-text)]">{picked.title}</h4>
          <p className="text-xs text-[var(--as-muted)] leading-relaxed">{picked.detail}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={spin}
            disabled={spinning}
            className="min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            <span>Girar otra vez</span>
          </button>
          <button
            onClick={handleSchedule}
            disabled={scheduled}
            className="min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-semibold text-[var(--as-gold)] flex items-center justify-center gap-1.5"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>{scheduled ? 'En Planes' : 'Proponer plan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
