import React, { useState } from 'react';
import { BellRing, Home, Sparkles, X } from 'lucide-react';
import type { ActiveRole, IntimateSignal, SignalType } from '../../types/asolas';
import { sendIntimateSignal } from '../../services/coupleService';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  partnerName: string;
  signals: IntimateSignal[];
  onClose: () => void;
}

export const SignalsModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  partnerName,
  signals,
  onClose,
}) => {
  const [signalType, setSignalType] = useState<SignalType>('ALONE_AT_HOME');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const recipientRole: ActiveRole = myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE';

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await sendIntimateSignal(coupleId, uid, {
        senderRole: myRole,
        recipientRole,
        signalType,
        title: signalType === 'TOY_AT_HOME' ? 'Consolador en casa' : 'Sola/o en casa',
        message: message.trim() || (signalType === 'TOY_AT_HOME' ? 'Pensando en ti ahora mismo.' : 'Tengo la casa para mí. ¿Hablamos?'),
        replyStatus: 'PENDING',
        replyMessage: '',
        respondedAtMillis: 0,
        acknowledgedBySender: false,
      });
      setMessage('');
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="w-5 h-5 text-[var(--as-crimson-bright)]" />
            <h3 className="font-display text-2xl font-semibold">Señal en casa</h3>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSignalType('ALONE_AT_HOME')}
              className={`min-h-[64px] rounded-xl border p-3 text-left transition-colors ${
                signalType === 'ALONE_AT_HOME'
                  ? 'border-[var(--as-crimson)] bg-[var(--as-crimson)]/15 text-[var(--as-text)]'
                  : 'border-[var(--as-border)] bg-[var(--as-elevated)] text-[var(--as-muted)]'
              }`}
            >
              <Home className="w-4 h-4 text-[var(--as-gold)] mb-1" />
              <p className="text-xs font-semibold">Sola/o en casa</p>
            </button>
            <button
              type="button"
              onClick={() => setSignalType('TOY_AT_HOME')}
              className={`min-h-[64px] rounded-xl border p-3 text-left transition-colors ${
                signalType === 'TOY_AT_HOME'
                  ? 'border-[var(--as-crimson)] bg-[var(--as-crimson)]/15 text-[var(--as-text)]'
                  : 'border-[var(--as-border)] bg-[var(--as-elevated)] text-[var(--as-muted)]'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[var(--as-crimson-bright)] mb-1" />
              <p className="text-xs font-semibold">Consolador en casa</p>
            </button>
          </div>

          <input
            type="text"
            maxLength={400}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={`Mensaje corto para ${partnerName} (opcional)...`}
            className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
          />

          <button
            type="submit"
            disabled={sending}
            className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white"
          >
            {sending ? 'Enviando señal...' : `Enviar aviso en vivo a ${partnerName}`}
          </button>
        </form>

        {signals.length > 0 && (
          <div className="pt-3 border-t border-[var(--as-border)] space-y-2">
            <p className="text-xs font-medium text-[var(--as-muted)]">Últimas señales</p>
            {signals.slice(0, 3).map((s) => (
              <div key={s.id} className="rounded-xl bg-[var(--as-elevated)] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between text-[var(--as-gold)]">
                  <span>{s.title}</span>
                  <span className="text-[11px] text-[var(--as-subtle)]">
                    {s.replyStatus === 'PENDING' ? 'Esperando' : s.replyStatus === 'CALL_ME' ? 'Llámame' : 'Ocupado'}
                  </span>
                </div>
                {s.message && <p className="text-[var(--as-muted)]">{s.message}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
