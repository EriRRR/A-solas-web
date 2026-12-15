import React, { useState } from 'react';
import { BellRing, Check, PhoneCall, Clock } from 'lucide-react';
import type { ActiveRole, IntimateSignal } from '../types/asolas';
import { acknowledgeIntimateSignal, respondToIntimateSignal } from '../services/coupleService';

interface Props {
  coupleId: string;
  myRole: ActiveRole;
  partnerName: string;
  signals: IntimateSignal[];
}

export const SignalBanner: React.FC<Props> = ({ coupleId, myRole, partnerName, signals }) => {
  const [busySaving, setBusySaving] = useState(false);

  // Incoming pending signal for me OR responded signal sent by me not yet acknowledged
  const activeSignal = signals.find(
    (s) =>
      (s.recipientRole === myRole && s.replyStatus === 'PENDING') ||
      (s.senderRole === myRole && s.replyStatus !== 'PENDING' && !s.acknowledgedBySender)
  );

  if (!activeSignal) return null;

  const isRecipient = activeSignal.recipientRole === myRole;

  const handleReply = async (status: 'BUSY' | 'CALL_ME') => {
    setBusySaving(true);
    try {
      await respondToIntimateSignal(
        coupleId,
        activeSignal.id,
        status,
        status === 'CALL_ME' ? 'Llámame que quiero ver' : 'Estoy ocupado ahora, luego te escribo'
      );
    } finally {
      setBusySaving(false);
    }
  };

  const handleAck = async () => {
    setBusySaving(true);
    try {
      await acknowledgeIntimateSignal(coupleId, activeSignal.id);
    } finally {
      setBusySaving(false);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-[var(--as-crimson)]/60 bg-[var(--as-card)] p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--as-crimson)]/20 border border-[var(--as-crimson)]/40 flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5 text-[var(--as-crimson-bright)]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--as-gold)]">
              {isRecipient ? `Señal de ${partnerName}` : `Respuesta de ${partnerName}`}
            </p>
            <span className="text-[11px] text-[var(--as-subtle)]">
              {activeSignal.signalType === 'TOY_AT_HOME' ? 'Consolador en casa' : 'A solas en casa'}
            </span>
          </div>
          <h4 className="text-sm font-semibold text-[var(--as-text)] mt-0.5">{activeSignal.title}</h4>
          {activeSignal.message && (
            <p className="text-xs text-[var(--as-muted)] mt-1">{activeSignal.message}</p>
          )}

          {isRecipient ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                disabled={busySaving}
                onClick={() => handleReply('CALL_ME')}
                className="min-h-[40px] flex-1 rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3 py-2 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Llámame que quiero ver</span>
              </button>
              <button
                disabled={busySaving}
                onClick={() => handleReply('BUSY')}
                className="min-h-[40px] flex-1 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 py-2 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-[var(--as-gold)]" />
                <span>Estoy ocupado</span>
              </button>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--as-text)]">
                {activeSignal.replyStatus === 'CALL_ME'
                  ? 'Respondió: Llámame que quiero ver'
                  : 'Respondió: Estoy ocupado ahora'}
              </span>
              <button
                disabled={busySaving}
                onClick={handleAck}
                className="min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--as-gold)] flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Entendido</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
