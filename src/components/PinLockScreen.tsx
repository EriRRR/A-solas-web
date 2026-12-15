import React, { useState } from 'react';
import { Delete, Lock } from 'lucide-react';

interface Props {
  expectedPin: string;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<Props> = ({ expectedPin, onUnlock }) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  const press = (d: string) => {
    if (digits.length >= 4) return;
    const next = digits + d;
    setDigits(next);
    setError(false);
    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setError(true);
        setTimeout(() => setDigits(''), 320);
      }
    }
  };

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe bg-[var(--as-bg)] text-[var(--as-text)] flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-xs space-y-8 text-center">
        <div className="space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] flex items-center justify-center">
            <Lock className="w-6 h-6 text-[var(--as-gold)]" />
          </div>
          <h2 className="font-display text-3xl font-semibold">A Solas</h2>
          <p className="text-xs text-[var(--as-muted)]">
            {error ? 'PIN incorrecto, intenta otra vez' : 'Introduce tu PIN de 4 dígitos'}
          </p>
        </div>

        <div className="flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full border transition-all ${
                digits.length > i
                  ? 'bg-[var(--as-crimson-bright)] border-[var(--as-crimson-bright)] scale-110'
                  : error
                    ? 'border-[var(--as-crimson)]'
                    : 'border-[var(--as-border)]'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              onClick={() => press(n)}
              className="h-16 rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] active:scale-95 transition-all text-xl font-semibold font-mono-num"
            >
              {n}
            </button>
          ))}
          <div />
          <button
            onClick={() => press('0')}
            className="h-16 rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] active:scale-95 transition-all text-xl font-semibold font-mono-num"
          >
            0
          </button>
          <button
            onClick={() => setDigits((prev) => prev.slice(0, -1))}
            aria-label="Borrar dígito"
            className="h-16 rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] active:scale-95 transition-all flex items-center justify-center text-[var(--as-muted)]"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
