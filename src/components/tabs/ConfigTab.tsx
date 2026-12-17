import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  EyeOff,
  Lock,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveRole,
  Agreement,
  AgreementKind,
  AgreementScope,
  CoupleSpace,
  PanicModeType,
  ThemeAppearance,
} from '../../types/asolas';
import {
  addAgreement,
  deleteSubcollectionDoc,
  regenerateInviteCode,
  updateAgreement,
  updateCoupleNames,
} from '../../services/coupleService';
import { signOutUser } from '../../lib/firebase';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface Props {
  couple: CoupleSpace;
  uid: string;
  myRole: ActiveRole;
  agreements: Agreement[];
  theme: ThemeAppearance;
  onChangeTheme: (t: ThemeAppearance) => void;
  hasPin: boolean;
  onSetPin: (pin: string | null) => void;
  panicMode: PanicModeType;
  onChangePanicMode: (m: PanicModeType) => void;
  onTriggerPanic: () => void;
}

export const ConfigTab: React.FC<Props> = ({
  couple,
  uid,
  myRole,
  agreements,
  theme,
  onChangeTheme,
  hasPin,
  onSetPin,
  panicMode,
  onChangePanicMode,
  onTriggerPanic,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const [p1Name, setP1Name] = useState(couple.partnerOneName || '');
  const [p2Name, setP2Name] = useState(couple.partnerTwoName || '');
  const [savingNames, setSavingNames] = useState(false);
  const [savedNamesMsg, setSavedNamesMsg] = useState(false);

  const [showAddAgreement, setShowAddAgreement] = useState(false);
  const [agTitle, setAgTitle] = useState('');
  const [agDetails, setAgDetails] = useState('');
  const [agKind, setAgKind] = useState<AgreementKind>('AGREEMENT');
  const [agScope, setAgScope] = useState<AgreementScope>('INTIMACY');
  const [agEssential, setAgEssential] = useState(true);

  const [pinInput, setPinInput] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setP1Name(couple.partnerOneName || '');
    setP2Name(couple.partnerTwoName || '');
  }, [couple.partnerOneName, couple.partnerTwoName]);

  useEffect(() => {
    if (!couple.inviteCode) return;
    QRCode.toDataURL(couple.inviteCode, {
      width: 220,
      margin: 2,
      color: { dark: '#0A090B', light: '#F7EDEF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [couple.inviteCode]);

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(couple.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await regenerateInviteCode(couple.id, couple.ownerUid, couple.partnerOneName, couple.inviteCode);
    } finally {
      setRegenerating(false);
    }
  };

  const handleSaveNames = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNames(true);
    try {
      await updateCoupleNames(couple.id, p1Name, p2Name);
      setSavedNamesMsg(true);
      setTimeout(() => setSavedNamesMsg(false), 2000);
    } finally {
      setSavingNames(false);
    }
  };

  const handleCreateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agTitle.trim()) return;
    await addAgreement(couple.id, uid, {
      title: agTitle,
      details: agDetails,
      kind: agKind,
      scope: agScope,
      partnerOneConfirmed: myRole === 'PARTNER_ONE',
      partnerTwoConfirmed: myRole === 'PARTNER_TWO',
      essential: agEssential,
    });
    setAgTitle('');
    setAgDetails('');
    setShowAddAgreement(false);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) return;
    onSetPin(pinInput);
    setPinInput('');
    setShowPinSetup(false);
  };

  return (
    <div className="space-y-6">
      {/* Pairing & QR */}
      <section className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[var(--as-gold)]" />
          <h2 className="font-display text-2xl font-semibold">Emparejamiento</h2>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
          {qrDataUrl && (
            <div className="p-2.5 rounded-2xl bg-[#F7EDEF] shrink-0">
              <img src={qrDataUrl} alt="Código QR de invitación" loading="lazy" decoding="async" className="w-36 h-36 rounded-lg" />
            </div>
          )}

          <div className="flex-1 w-full space-y-3">
            <div>
              <p className="text-xs text-[var(--as-muted)]">Código de invitación</p>
              <p className="font-mono-num text-2xl font-semibold tracking-widest text-[var(--as-gold)] mt-0.5">
                {couple.inviteCode}
              </p>
              <p className="text-xs text-[var(--as-subtle)] mt-1">
                Integrantes vinculados: {couple.memberUids.length} / 2
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCopyCode}
                className="min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--as-text)] flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[var(--as-gold)]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar código'}</span>
              </button>
              {couple.ownerUid === uid && (
                <button
                  disabled={regenerating}
                  onClick={handleRegenerate}
                  className="min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--as-muted)] hover:text-[var(--as-text)] flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Nuevo código</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Couple Names */}
      <form
        onSubmit={handleSaveNames}
        className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-4"
      >
        <h3 className="font-display text-xl font-semibold">Nombres de la pareja</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[var(--as-muted)]">Pareja 1</label>
            <input
              type="text"
              required
              maxLength={80}
              value={p1Name}
              onChange={(e) => setP1Name(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--as-muted)]">Pareja 2</label>
            <input
              type="text"
              maxLength={80}
              value={p2Name}
              onChange={(e) => setP2Name(e.target.value)}
              placeholder="Esperando unión"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingNames}
          className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] px-4 py-2 text-xs font-semibold text-white"
        >
          {savedNamesMsg ? 'Nombres guardados' : savingNames ? 'Guardando...' : 'Actualizar nombres'}
        </button>
      </form>

      {/* Agreements & Boundaries */}
      <section className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[var(--as-gold)]" />
            <h3 className="font-display text-xl font-semibold">Acuerdos y límites</h3>
          </div>
          <button
            onClick={() => setShowAddAgreement(true)}
            className="min-h-[40px] rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)] px-3 py-1.5 text-xs font-semibold text-[var(--as-text)] flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir</span>
          </button>
        </div>

        {agreements.length === 0 ? (
          <p className="text-xs text-[var(--as-muted)]">
            Definan aquí sus acuerdos de intimidad, privacidad, palabra de seguridad o cuidado posterior.
          </p>
        ) : (
          <div className="space-y-2.5">
            {agreements.map((ag) => {
              const myConfirmed = myRole === 'PARTNER_ONE' ? ag.partnerOneConfirmed : ag.partnerTwoConfirmed;
              const bothConfirmed = ag.partnerOneConfirmed && ag.partnerTwoConfirmed;
              return (
                <div
                  key={ag.id}
                  className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                        <span className="text-[var(--as-gold)]">{ag.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ag.scope}</span>
                        {ag.essential && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--as-crimson-bright)]">Esencial</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[var(--as-text)] mt-0.5">{ag.title}</p>
                    </div>
                    <button
                      onClick={() => deleteSubcollectionDoc(couple.id, 'agreements', ag.id)}
                      aria-label="Eliminar acuerdo"
                      className="p-1.5 text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {ag.details && <p className="text-xs text-[var(--as-muted)]">{ag.details}</p>}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[var(--as-subtle)]">
                      {bothConfirmed ? 'Confirmado por ambos' : 'Pendiente confirmación mutua'}
                    </span>
                    <button
                      onClick={() =>
                        updateAgreement(
                          couple.id,
                          ag.id,
                          myRole === 'PARTNER_ONE'
                            ? { partnerOneConfirmed: !myConfirmed }
                            : { partnerTwoConfirmed: !myConfirmed }
                        )
                      }
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border ${
                        myConfirmed
                          ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                          : 'border-[var(--as-border)] text-[var(--as-muted)]'
                      }`}
                    >
                      {myConfirmed ? 'Confirmado' : 'Confirmar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Appearance & Privacy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-[var(--as-gold)]" />
            <h3 className="font-display text-xl font-semibold">Apariencia</h3>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => onChangeTheme('night')}
              className={`min-h-[54px] rounded-xl border p-3 text-left transition-colors ${
                theme === 'night'
                  ? 'border-[var(--as-gold)] bg-[#0A090B]'
                  : 'border-[var(--as-border)] bg-[#0A090B]/70'
              }`}
            >
              <p className="text-xs font-semibold text-[#F7EDEF]">Negro Nocturno</p>
              <p className="text-[11px] text-[#B6A4AD]">#0A090B actual</p>
            </button>
            <button
              onClick={() => onChangeTheme('bordeaux')}
              className={`min-h-[54px] rounded-xl border p-3 text-left transition-colors ${
                theme === 'bordeaux'
                  ? 'border-[var(--as-gold)] bg-[#26070D]'
                  : 'border-[var(--as-border)] bg-[#26070D]/80'
              }`}
            >
              <p className="text-xs font-semibold text-[#F7EDEF]">Burdeos Clásico</p>
              <p className="text-[11px] text-[#D2B2BA]">#26070D clásico</p>
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-[var(--as-gold)]" />
            <h3 className="font-display text-xl font-semibold">Privacidad y Pánico</h3>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowPinSetup((v) => !v)}
              className="min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-xs font-medium text-[var(--as-text)]"
            >
              {hasPin ? 'Cambiar PIN local' : 'Activar PIN de 4 dígitos'}
            </button>
            {hasPin && (
              <button
                onClick={() => onSetPin(null)}
                className="min-h-[40px] rounded-xl border border-[var(--as-border)] px-3.5 text-xs text-[var(--as-crimson-bright)]"
              >
                Quitar PIN
              </button>
            )}
          </div>

          {showPinSetup && (
            <form onSubmit={handleSavePin} className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4 dígitos"
                className="flex-1 min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 font-mono-num text-sm"
              />
              <button type="submit" className="px-4 rounded-xl bg-[var(--as-crimson)] text-xs font-semibold text-white">
                Guardar
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-[var(--as-border)]/70 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--as-muted)]">Pantalla de pánico</span>
              <div className="flex gap-1">
                {(['calculator', 'notes'] as PanicModeType[]).map((pm) => (
                  <button
                    key={pm}
                    onClick={() => onChangePanicMode(pm)}
                    className={`px-2.5 py-1 rounded-lg text-xs border ${
                      panicMode === pm
                        ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                        : 'border-[var(--as-border)] text-[var(--as-muted)]'
                    }`}
                  >
                    {pm === 'calculator' ? 'Calculadora' : 'Notas'}
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={onTriggerPanic}
              className="w-full min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-2"
            >
              <EyeOff className="w-4 h-4 text-[var(--as-gold)]" />
              <span>Activar pantalla neutral ahora (doble toque para volver)</span>
            </button>
          </div>
        </section>
      </div>

      {/* PWA iPhone Installation Guide */}
      <section className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-[var(--as-gold)]" />
          <h3 className="font-display text-xl font-semibold">Instalar en iPhone (iOS Safari)</h3>
        </div>
        {isInstalled ? (
          <p className="text-xs text-[var(--as-gold)]">
            A Solas ya se está ejecutando instalada en modo pantalla completa.
          </p>
        ) : (
          <>
            <ol className="text-xs text-[var(--as-muted)] space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Abre esta web en <strong className="text-[var(--as-text)]">Safari</strong> en tu iPhone.
              </li>
              <li>
                Toca el botón <strong className="text-[var(--as-text)] inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline text-[var(--as-gold)]" /> Compartir</strong> en la barra inferior.
              </li>
              <li>
                Selecciona <strong className="text-[var(--as-text)]">Añadir a pantalla de inicio</strong> y confirma con &ldquo;Añadir&rdquo;.
              </li>
            </ol>
            {isInstallable && (
              <button
                onClick={install}
                className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] px-4 py-2 text-xs font-semibold text-white"
              >
                Instalar aplicación en este navegador
              </button>
            )}
            {isIOS && (
              <p className="text-[11px] text-[var(--as-subtle)]">
                Una vez instalada, se abrirá sin barras de navegador y con el icono privado de A Solas.
              </p>
            )}
          </>
        )}
      </section>

      {/* Sign out */}
      <button
        onClick={() => signOutUser()}
        className="w-full min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] text-xs font-semibold text-[var(--as-crimson-bright)] flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        <span>Cerrar sesión</span>
      </button>

      {/* Modal Add Agreement */}
      {showAddAgreement && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleCreateAgreement}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Nuevo acuerdo o límite</h3>
              <button type="button" onClick={() => setShowAddAgreement(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={140}
              value={agTitle}
              onChange={(e) => setAgTitle(e.target.value)}
              placeholder="Ej. Palabra de pausa inmediata"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={agKind}
                onChange={(e) => setAgKind(e.target.value as AgreementKind)}
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="AGREEMENT">Acuerdo</option>
                <option value="RULE">Regla</option>
                <option value="BOUNDARY">Límite</option>
                <option value="CHECKIN">Check-in</option>
              </select>
              <select
                value={agScope}
                onChange={(e) => setAgScope(e.target.value as AgreementScope)}
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="INTIMACY">Intimidad</option>
                <option value="PRIVACY">Privacidad</option>
                <option value="COMMUNICATION">Comunicación</option>
                <option value="AFTERCARE">Aftercare</option>
                <option value="GENERAL">General</option>
              </select>
            </div>
            <textarea
              rows={3}
              maxLength={1000}
              value={agDetails}
              onChange={(e) => setAgDetails(e.target.value)}
              placeholder="Detalles claros para ambos..."
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
            />
            <label className="flex items-center justify-between text-xs text-[var(--as-muted)]">
              <span>Marcar como esencial</span>
              <input
                type="checkbox"
                checked={agEssential}
                onChange={(e) => setAgEssential(e.target.checked)}
                className="w-5 h-5 accent-[var(--as-crimson)]"
              />
            </label>
            <button type="submit" className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] text-sm font-semibold text-white">
              Guardar acuerdo
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
