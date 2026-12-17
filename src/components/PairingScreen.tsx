import React, { useEffect, useState } from 'react';
import { HeartHandshake, KeyRound, LogOut } from 'lucide-react';
import { createCoupleSpace, joinCoupleWithCode, type PairingResult } from '../services/coupleService';
import { signOutUser } from '../lib/firebase';

const PENDING_CODE_KEY = 'asolas_pending_invite_code';

interface Props {
  uid: string;
  defaultName: string;
  onPairingStart?: () => void;
  onPairingEnd?: () => void;
  onPaired: (result: PairingResult) => void;
}

export const PairingScreen: React.FC<Props> = ({
  uid,
  defaultName,
  onPairingStart,
  onPairingEnd,
  onPaired,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>('join');
  const [displayName, setDisplayName] = useState(defaultName || '');
  const [inviteCode, setInviteCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('code')?.trim().toUpperCase();
      if (fromUrl) return fromUrl;
      return sessionStorage.getItem(PENDING_CODE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!displayName && defaultName) {
      setDisplayName(defaultName);
    }
  }, [defaultName, displayName]);

  useEffect(() => {
    try {
      if (inviteCode.trim()) {
        sessionStorage.setItem(PENDING_CODE_KEY, inviteCode.trim().toUpperCase());
      } else {
        sessionStorage.removeItem(PENDING_CODE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [inviteCode]);

  const formatPairingError = (err: unknown, fallback: string): string => {
    if (!(err instanceof Error)) return fallback;
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed?.error) {
        return 'No pudimos completar la vinculación con ese código. Verifica que sea correcto y esté vigente.';
      }
    } catch {
      // Plain error message
    }
    return err.message || fallback;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    onPairingStart?.();
    try {
      const result = await createCoupleSpace(uid, displayName);
      try {
        sessionStorage.removeItem(PENDING_CODE_KEY);
        const url = new URL(window.location.href);
        if (url.searchParams.has('code')) {
          url.searchParams.delete('code');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
      } catch {
        // Ignore
      }
      onPaired(result);
    } catch (err) {
      setError(formatPairingError(err, 'No pudimos crear el espacio.'));
    } finally {
      setLoading(false);
      onPairingEnd?.();
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    onPairingStart?.();
    try {
      const result = await joinCoupleWithCode(uid, displayName, inviteCode);
      try {
        sessionStorage.removeItem(PENDING_CODE_KEY);
        const url = new URL(window.location.href);
        if (url.searchParams.has('code')) {
          url.searchParams.delete('code');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
      } catch {
        // Ignore
      }
      onPaired(result);
    } catch (err) {
      setError(formatPairingError(err, 'No pudimos unirte con ese código.'));
    } finally {
      setLoading(false);
      onPairingEnd?.();
    }
  };

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe px-5 flex flex-col items-center justify-center bg-[var(--as-bg)] text-[var(--as-text)]">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <p className="text-xs tracking-[0.2em] uppercase text-[var(--as-gold)]">Vinculación Privada</p>
          <h1 className="font-display text-4xl font-semibold">Conecta tu espacio</h1>
          <p className="text-sm text-[var(--as-muted)]">
            Únete con el código de tu app Android o crea un espacio nuevo para compartir.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)]">
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'join'
                ? 'bg-[var(--as-crimson)] text-white'
                : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
            }`}
          >
            Tengo un código
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'create'
                ? 'bg-[var(--as-crimson)] text-white'
                : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
            }`}
          >
            Crear espacio nuevo
          </button>
        </div>

        <form
          onSubmit={mode === 'join' ? handleJoin : handleCreate}
          className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--as-muted)]">Tu nombre en la pareja</label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej. Sofía o Alex"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2.5 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
            />
          </div>

          {mode === 'join' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--as-muted)]">Código de invitación</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[var(--as-gold)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={32}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="EJ. A7K9P2"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] pl-10 pr-3.5 py-2.5 font-mono-num tracking-widest uppercase text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-4 py-3 text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
          >
            <HeartHandshake className="w-4 h-4" />
            <span>
              {loading
                ? 'Sincronizando...'
                : mode === 'join'
                  ? 'Unirme al espacio'
                  : 'Crear espacio privado'}
            </span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => signOutUser()}
          className="w-full min-h-[44px] text-xs text-[var(--as-muted)] hover:text-[var(--as-text)] flex items-center justify-center gap-2"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cambiar de cuenta Google</span>
        </button>
      </div>
    </div>
  );
};
