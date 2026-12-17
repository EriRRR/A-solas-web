import React, { useState } from 'react';
import { Lock, Share, Smartphone } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const AuthScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Inicio de sesión cancelado.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('Este dominio aún no está autorizado en Firebase Authentication (Dominios autorizados).');
      } else if (code === 'auth/popup-blocked') {
        setError('Tu navegador bloqueó la ventana de Google. Habilita ventanas emergentes e inténtalo otra vez.');
      } else {
        setError('No pudimos iniciar sesión con Google. Revisa tu conexión e inténtalo de nuevo.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe px-6 flex flex-col items-center justify-center bg-[var(--as-bg)] text-[var(--as-text)] relative overflow-hidden">
      <div
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #8F142B 0%, transparent 70%)' }}
      />

      <div className="w-full max-w-md relative z-10 flex flex-col items-center text-center space-y-8">
        <div className="w-20 h-20 rounded-3xl border border-[var(--as-border)] bg-[var(--as-card)] flex items-center justify-center shadow-2xl">
          <img src="/icon.svg" alt="Emblema A Solas" decoding="async" className="w-14 h-14 rounded-2xl" />
        </div>

        <div className="space-y-3 max-w-sm">
          <p className="text-xs tracking-[0.22em] uppercase text-[var(--as-gold)] font-medium">
            Espacio Privado de Pareja
          </p>
          <h1 className="font-display text-5xl font-semibold tracking-tight text-[var(--as-text)]">
            A Solas
          </h1>
          <p className="text-sm leading-relaxed text-[var(--as-muted)]">
            Sincronización en tiempo real entre iPhone y Android para compartir deseos, fantasías, planes, recuerdos y señales íntimas.
          </p>
        </div>

        <div className="w-full rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 space-y-4">
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] active:scale-[0.99] transition-all px-5 py-3 text-sm font-semibold text-white flex items-center justify-center gap-3 disabled:opacity-60"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1H12.18V13.83H18.69C18.36 17.64 15.19 19.27 12.19 19.27C8.36 19.27 5 16.25 5 12C5 7.9 8.2 4.73 12.2 4.73C15.29 4.73 17.1 6.7 17.1 6.7L19 4.72C19 4.72 16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12C2.03 17.05 6.16 22 12.25 22C17.6 22 21.5 18.33 21.5 12.91C21.5 11.76 21.35 11.1 21.35 11.1Z"
              />
            </svg>
            <span>{loading ? 'Conectando con Google...' : 'Continuar con Google'}</span>
          </button>

          {error && (
            <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-center gap-2 text-xs text-[var(--as-subtle)] pt-1">
            <Lock className="w-3.5 h-3.5 text-[var(--as-gold)]" />
            <span>Acceso cifrado solo para dos cuentas vinculadas</span>
          </div>
        </div>

        {!isInstalled && (isInstallable || isIOS) && (
          <div className="w-full">
            {isInstallable ? (
              <button
                onClick={install}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-2 hover:border-[var(--as-gold)]/60 transition-colors"
              >
                <Smartphone className="w-4 h-4 text-[var(--as-gold)]" />
                Instalar A Solas en este dispositivo
              </button>
            ) : (
              <button
                onClick={() => setShowIOSHelp((v) => !v)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-2"
              >
                <Share className="w-4 h-4 text-[var(--as-gold)]" />
                Cómo instalar en iPhone (Safari)
              </button>
            )}
            {showIOSHelp && (
              <div className="mt-3 rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 text-left text-xs text-[var(--as-muted)] space-y-1.5">
                <p className="font-semibold text-[var(--as-text)]">Instalar en pantalla de inicio:</p>
                <p>1. Toca el botón Compartir en la barra inferior de Safari.</p>
                <p>2. Desliza y elige &ldquo;Añadir a pantalla de inicio&rdquo;.</p>
                <p>3. Abre A Solas desde tu pantalla de inicio a pantalla completa.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
