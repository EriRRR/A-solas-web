import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Delete, KeyRound, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { auth, reauthenticateWithGoogleForPinReset } from '../lib/firebase';

interface Props {
  expectedPin: string;
  userEmail?: string | null;
  onUnlock: () => void;
  onResetPin?: (nextPin: string | null) => void;
}

type RecoveryStep = 'email_or_google' | 'code_sent' | 'set_new_pin';

export const PinLockScreen: React.FC<Props> = ({
  expectedPin,
  userEmail,
  onUnlock,
  onResetPin,
}) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  const [mode, setMode] = useState<'pin' | 'recovery'>('pin');
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep>('email_or_google');
  const [resolvedEmail, setResolvedEmail] = useState<string | null>(userEmail ?? null);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [recoveryMsg, setRecoveryMsg] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  useEffect(() => {
    if (userEmail) {
      setResolvedEmail(userEmail);
      return;
    }
    let mounted = true;
    (async () => {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
      if (mounted && auth.currentUser?.email) {
        setResolvedEmail(auth.currentUser.email);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [userEmail]);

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

  const openRecovery = () => {
    setMode('recovery');
    setRecoveryStep('email_or_google');
    setOtpCode('');
    setNewPin('');
    setConfirmPin('');
    setRecoveryError(null);
    setRecoveryMsg(null);
  };

  const handleSendEmailCode = async () => {
    setBusy(true);
    setRecoveryError(null);
    setRecoveryMsg(null);
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setRecoveryError('Primero verifica tu cuenta con Google abajo para recibir un código.');
        return;
      }
      const resp = await fetch('/api/pin-recovery/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        maskedEmail?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setRecoveryError(
          data.error ||
            'No pudimos enviar el correo ahora. Usa la verificación con Google para restablecer tu PIN.'
        );
        return;
      }
      setMaskedEmail(data.maskedEmail || resolvedEmail);
      setRecoveryStep('code_sent');
      setRecoveryMsg(`Enviamos un código de 6 dígitos a ${data.maskedEmail || 'tu correo'}.`);
    } catch {
      setRecoveryError('Error de conexión. Revisa tu internet o verifica con Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setRecoveryError('Ingresa el código de 6 dígitos.');
      return;
    }
    setBusy(true);
    setRecoveryError(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setRecoveryError('Tu sesión venció. Usa la verificación con Google.');
        return;
      }
      const resp = await fetch('/api/pin-recovery/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setRecoveryError(data.error || 'Código incorrecto.');
        return;
      }
      setRecoveryStep('set_new_pin');
      setRecoveryMsg('Identidad confirmada. Elige un PIN nuevo o desactívalo.');
    } catch {
      setRecoveryError('Error de conexión. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyWithGoogle = async () => {
    setBusy(true);
    setRecoveryError(null);
    setRecoveryMsg(null);
    try {
      const verifiedUser = await reauthenticateWithGoogleForPinReset();
      setResolvedEmail(verifiedUser.email);
      setRecoveryStep('set_new_pin');
      setRecoveryMsg('Cuenta verificada. Ya puedes cambiar o quitar tu PIN.');
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'No pudimos verificar tu cuenta.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNew = newPin.replace(/\D/g, '');
    const cleanConfirm = confirmPin.replace(/\D/g, '');
    if (cleanNew.length !== 4) {
      setRecoveryError('El PIN nuevo debe tener 4 dígitos.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setRecoveryError('Los dos PIN no coinciden.');
      return;
    }
    onResetPin?.(cleanNew);
    onUnlock();
  };

  const handleRemovePin = () => {
    onResetPin?.(null);
    onUnlock();
  };

  if (mode === 'recovery') {
    return (
      <div className="min-h-[100dvh] pt-safe pb-safe bg-[var(--as-bg)] text-[var(--as-text)] flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-sm rounded-3xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('pin')}
              aria-label="Volver al teclado del PIN"
              className="p-2 -ml-2 rounded-xl text-[var(--as-muted)] hover:text-[var(--as-text)] hover:bg-[var(--as-elevated)]"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-semibold leading-tight">Recuperar PIN</h2>
              <p className="text-[11px] text-[var(--as-muted)] truncate">
                {resolvedEmail ? `Cuenta: ${resolvedEmail}` : 'Verifica tu identidad para continuar'}
              </p>
            </div>
          </div>

          {recoveryMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{recoveryMsg}</span>
            </div>
          )}

          {recoveryError && (
            <div className="rounded-xl border border-[var(--as-crimson)]/40 bg-[var(--as-crimson)]/15 px-3.5 py-2.5 text-xs text-red-200">
              {recoveryError}
            </div>
          )}

          {recoveryStep === 'email_or_google' && (
            <div className="space-y-3">
              <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                Puedes recibir un código de 6 dígitos en tu correo registrado o confirmar tu identidad directamente con Google.
              </p>

              <button
                type="button"
                disabled={busy || !resolvedEmail}
                onClick={handleSendEmailCode}
                className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:opacity-95 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span>Enviar código a mi correo</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyWithGoogle}
                className="w-full min-h-[48px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:bg-[var(--as-bg)] disabled:opacity-50 text-[var(--as-text)] text-xs font-semibold flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4 text-[var(--as-gold)]" />}
                <span>{resolvedEmail ? 'Verificar con mi cuenta de Google' : 'Iniciar sesión con Google'}</span>
              </button>
            </div>
          )}

          {recoveryStep === 'code_sent' && (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <p className="text-xs text-[var(--as-muted)]">
                Revisa tu bandeja (y spam) en <strong className="text-[var(--as-text)]">{maskedEmail || 'tu correo'}</strong> e ingresa el código:
              </p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full min-h-[48px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-4 text-center font-mono-num text-xl tracking-[0.4em] text-[var(--as-text)]"
              />
              <button
                type="submit"
                disabled={busy || otpCode.length !== 6}
                className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:opacity-95 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                <span>Verificar código</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSendEmailCode}
                className="w-full text-[11px] text-[var(--as-gold)] hover:underline py-1"
              >
                Reenviar código
              </button>
            </form>
          )}

          {recoveryStep === 'set_new_pin' && (
            <form onSubmit={handleSaveNewPin} className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--as-muted)]">Nuevo PIN (4 dígitos)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-4 text-center font-mono-num text-lg tracking-[0.4em] text-[var(--as-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--as-muted)]">Confirmar nuevo PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-4 text-center font-mono-num text-lg tracking-[0.4em] text-[var(--as-text)]"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:opacity-95 text-white text-xs font-semibold"
              >
                Guardar PIN nuevo y entrar
              </button>
              <button
                type="button"
                onClick={handleRemovePin}
                className="w-full min-h-[42px] rounded-xl border border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)] text-xs font-medium"
              >
                Quitar bloqueo con PIN
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe bg-[var(--as-bg)] text-[var(--as-text)] flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-xs space-y-7 text-center">
        <div className="space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] flex items-center justify-center">
            <Lock className="w-6 h-6 text-[var(--as-gold)]" />
          </div>
          <h2 className="font-display text-3xl font-semibold">A Solas</h2>
          <p className="text-xs text-[var(--as-muted)]">
            {error ? 'PIN incorrecto, intenta otra vez' : 'Ingresa tu PIN de 4 dígitos'}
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

        <button
          type="button"
          onClick={openRecovery}
          className="text-xs font-medium text-[var(--as-gold)] hover:underline pt-1"
        >
          ¿Olvidaste tu PIN?
        </button>
      </div>
    </div>
  );
};
