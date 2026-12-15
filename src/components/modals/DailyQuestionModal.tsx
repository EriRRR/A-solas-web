import React, { useState } from 'react';
import { Lock, Sparkles, Unlock, X } from 'lucide-react';
import { getDailySeedForKey, getTodayKey } from '../../data/dailyQuestionsDeck';
import { submitDailyAnswer } from '../../services/coupleService';
import type { ActiveRole, DailyQuestion } from '../../types/asolas';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName: string;
  partnerName: string;
  questions: DailyQuestion[];
  onClose: () => void;
}

export const DailyQuestionModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  myName,
  partnerName,
  questions,
  onClose,
}) => {
  const dayKey = getTodayKey();
  const seed = getDailySeedForKey(dayKey);
  const todayDoc = questions.find((q) => q.dayKey === dayKey) || null;

  const [answer, setAnswer] = useState('');
  const [saving, setSaving] = useState(false);

  const myAnswered = todayDoc
    ? myRole === 'PARTNER_ONE'
      ? todayDoc.partnerOneAnswered
      : todayDoc.partnerTwoAnswered
    : false;
  const partnerAnswered = todayDoc
    ? myRole === 'PARTNER_ONE'
      ? todayDoc.partnerTwoAnswered
      : todayDoc.partnerOneAnswered
    : false;
  const revealed = Boolean(todayDoc?.revealed || (myAnswered && partnerAnswered));

  const myAnswerText = todayDoc
    ? myRole === 'PARTNER_ONE'
      ? todayDoc.partnerOneAnswer
      : todayDoc.partnerTwoAnswer
    : '';
  const partnerAnswerText = todayDoc
    ? myRole === 'PARTNER_ONE'
      ? todayDoc.partnerTwoAnswer
      : todayDoc.partnerOneAnswer
    : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    setSaving(true);
    try {
      await submitDailyAnswer(coupleId, uid, myRole, todayDoc, { ...seed, dayKey }, answer);
      setAnswer('');
    } finally {
      setSaving(false);
    }
  };

  const displayCategory = todayDoc?.category || seed.category;
  const displayQuestion = todayDoc?.questionText || seed.questionText;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--as-gold)]" />
            <h3 className="font-display text-2xl font-semibold">Carta del día</h3>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--as-gold)]/40 bg-[var(--as-elevated)] p-4 space-y-2">
          <div className="flex items-center gap-2 text-[11px] text-[var(--as-gold)]">
            <span>{displayCategory}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{dayKey}</span>
          </div>
          <p className="font-display text-xl leading-snug text-[var(--as-text)]">{displayQuestion}</p>
        </div>

        {!myAnswered ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              rows={3}
              required
              maxLength={1200}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Escribe tu respuesta sincera (se revelará cuando ambos respondan)..."
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white"
            >
              {saving ? 'Sellando respuesta...' : 'Enviar mi respuesta'}
            </button>
          </form>
        ) : !revealed ? (
          <div className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-4 space-y-2 text-center">
            <Lock className="w-5 h-5 text-[var(--as-gold)] mx-auto" />
            <p className="text-sm font-semibold">Tu carta está sellada</p>
            <p className="text-xs text-[var(--as-muted)]">
              Esperando a que {partnerName} responda para revelar ambas respuestas a la vez.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs text-[var(--as-gold)]">
              <Unlock className="w-4 h-4" />
              <span>Respuestas reveladas</span>
            </div>
            <div className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold text-[var(--as-gold)]">{myName}</p>
              <p className="text-sm text-[var(--as-text)] leading-relaxed">{myAnswerText}</p>
            </div>
            <div className="rounded-xl border border-[var(--as-crimson)]/50 bg-[var(--as-elevated)] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold text-[var(--as-crimson-bright)]">{partnerName}</p>
              <p className="text-sm text-[var(--as-text)] leading-relaxed">{partnerAnswerText}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
