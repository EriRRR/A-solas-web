import React, { useEffect, useState } from 'react';
import { ArchiveRestore, HeartHandshake, KeyRound, Lock, LogOut, RotateCcw } from 'lucide-react';
import {
  createCoupleSpace,
  joinCoupleWithCode,
  reopenOwnSpace,
  type PairingResult,
} from '../services/coupleService';
import { discoverAndRecoverBestSpace } from '../services/recoveryService';
import { signOutUser } from '../lib/firebase';
import type { PrivateFantasy } from '../types/asolas';
import { PrivateFantasiesPanel } from './PrivateFantasiesPanel';

const PENDING_CODE_KEY = 'asolas_pending_invite_code';

interface Props {
  uid: string;
  defaultName: string;
  ownCoupleId?: string;
  privateFantasies: PrivateFantasy[];
  onPairingStart?: () => void;
  onPairingEnd?: () => void;
  onPaired: (result: PairingResult) => void;
}

export const PairingScreen: React.FC<Props> = ({
  uid,
  defaultName,
  ownCoupleId,
  privateFantasies,
  onPairingStart,
  onPairingEnd,
  onPaired,
}) => {
  const [screenView, setScreenView] = useState<'pair' | 'privadas'>('pair');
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
  const [recovering, setRecovering] = useState(false);
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);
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

  const clearPendingCode = () => {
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
  };

  const handleReopenSavedSpace = async () => {
    if (!ownCoupleId || loading) return;
    setError(null);
    setLoading(true);
    onPairingStart?.();
    try {
      const result = await reopenOwnSpace(uid, ownCoupleId, displayName);
      clearPendingCode();
      onPaired(result);
    } catch (err) {
      setError(formatPairingError(err, 'No pudimos abrir tu espacio guardado.'));
    } finally {
      setLoading(false);
      onPairingEnd?.();
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    onPairingStart?.();
    try {
      const result = await createCoupleSpace(uid, displayName);
      clearPendingCode();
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
      clearPendingCode();
      onPaired(result);
    } catch (err) {
      setError(formatPairingError(err, 'No pudimos unirte con ese código.'));
    } finally {
      setLoading(false);
      onPairingEnd?.();
    }
  };

  const handleSearchAndRecover = async () => {
    if (recovering || loading) return;
    setError(null);
    setRecoveryInfo(null);
    setRecovering(true);
    onPairingStart?.();
    try {
      const outcome = await discoverAndRecoverBestSpace(uid, displayName || 'Mi Amor', {
        minItemsRequired: 1,
      });
      if (outcome.recovered && outcome.pairing) {
        clearPendingCode();
        onPaired(outcome.pairing);
      } else {
        setRecoveryInfo(
          'No encontramos otros datos huérfanos para esta cuenta en Firestore ni en la caché de este navegador.'
        );
      }
    } catch (err) {
      setError(formatPairingError(err, 'No pudimos completar la búsqueda de datos anteriores.'));
    } finally {
      setRecovering(false);
      onPairingEnd?.();
    }
  };

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe px-5 py-8 flex flex-col items-center justify-center bg-[var(--as-bg)] text-[var(--as-text)]">
      <div className={`w-full space-y-6 transition-all ${screenView === 'privadas' ? 'max-w-3xl' : 'max-w-md'}`}>
        <div className="text-center space-y-2">
          <p className="text-xs tracking-[0.2em] uppercase text-[var(--as-gold)]">Espacio Personal y Pareja</p>
          <h1 className="font-display text-4xl font-semibold">A Solas</h1>
          <p className="text-sm text-[var(--as-muted)]">
            Tus fantasías privadas son siempre tuyas. Puedes gestionarlas aquí, abrir tu espacio guardado o vincularte en pareja cuando quieras.
          </p>
        </div>

        {/* Top Switcher: Pair vs Personal Private Fantasies */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)] max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setScreenView('pair')}
            className={`min-h-[44px] rounded-lg px-3 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              screenView === 'pair'
                ? 'bg-[var(--as-crimson)] text-white'
                : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Conectar pareja</span>
          </button>
          <button
            type="button"
            onClick={() => setScreenView('privadas')}
            className={`min-h-[44px] rounded-lg px-3 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              screenView === 'privadas'
                ? 'bg-[var(--as-crimson)] text-white'
                : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              Mis privadas{privateFantasies.length > 0 ? ` (${privateFantasies.length})` : ''}
            </span>
          </button>
        </div>

        {screenView === 'privadas' ? (
          <PrivateFantasiesPanel uid={uid} privateFantasies={privateFantasies} />
        ) : (
          <div className="space-y-4">
            {ownCoupleId && (
              <div className="rounded-2xl border border-[var(--as-gold)]/50 bg-[var(--as-card)] p-5 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--as-gold)]">Tu espacio guardado está intacto</p>
                  <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                    Conservamos todo lo que agregaste anteriormente (fantasías, deseos, poses, acuerdos e historial).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleReopenSavedSpace}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--as-elevated)] border border-[var(--as-gold)]/60 hover:border-[var(--as-gold)] px-4 py-2.5 text-xs font-semibold text-[var(--as-text)] flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                >
                  <ArchiveRestore className="w-4 h-4 text-[var(--as-gold)]" />
                  <span>{loading ? 'Abriendo...' : 'Abrir mi espacio guardado'}</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-card)] border border-[var(--as-border)]">
              <button
                type="button"
                onClick={() => {
                  setMode('join');
                  setError(null);
                }}
                className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'join'
                    ? 'bg-[var(--as-elevated)] text-[var(--as-text)] border border-[var(--as-border)]'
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
                    ? 'bg-[var(--as-elevated)] text-[var(--as-text)] border border-[var(--as-border)]'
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

            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 space-y-2.5">
              <button
                type="button"
                disabled={recovering || loading}
                onClick={handleSearchAndRecover}
                className="w-full min-h-[42px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-3.5 py-2 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--as-gold)]" />
                <span>
                  {recovering ? 'Buscando datos anteriores...' : 'Buscar y recuperar espacio anterior'}
                </span>
              </button>
              {recoveryInfo && (
                <p className="text-[11px] text-[var(--as-muted)] text-center leading-relaxed">
                  {recoveryInfo}
                </p>
              )}
            </div>
          </div>
        )}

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
