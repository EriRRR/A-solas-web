import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  EyeOff,
  HardDrive,
  Info,
  Link2,
  Lock,
  LogOut,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Share,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlink,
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
  type PairingResult,
} from '../../services/coupleService';
import { discoverAndRecoverBestSpace } from '../../services/recoveryService';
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
  onUnlinkCouple: () => Promise<void>;
  onRecoveredSpace: (result: PairingResult, itemCount: number) => void;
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
  onUnlinkCouple,
  onRecoveredSpace,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const [p1Name, setP1Name] = useState(couple.partnerOneName || '');
  const [p2Name, setP2Name] = useState(couple.partnerTwoName || '');
  const [savingNames, setSavingNames] = useState(false);
  const [savedNamesMsg, setSavedNamesMsg] = useState(false);

  const [showAddAgreement, setShowAddAgreement] = useState(false);
  const [editingAgreement, setEditingAgreement] = useState<Agreement | null>(null);
  const [agTitle, setAgTitle] = useState('');
  const [agDetails, setAgDetails] = useState('');
  const [agKind, setAgKind] = useState<AgreementKind>('AGREEMENT');
  const [agScope, setAgScope] = useState<AgreementScope>('INTIMACY');
  const [agEssential, setAgEssential] = useState(true);

  const [pinInput, setPinInput] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);

  const [storagePersisted, setStoragePersisted] = useState<'checking' | 'persisted' | 'standard' | 'unsupported'>('checking');
  const [storageUsageText, setStorageUsageText] = useState<string | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [storageFeedback, setStorageFeedback] = useState<string | null>(null);

  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);
  const [recoveringPrev, setRecoveringPrev] = useState(false);
  const [recoverPrevMsg, setRecoverPrevMsg] = useState<string | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setP1Name(couple.partnerOneName || '');
    setP2Name(couple.partnerTwoName || '');
  }, [couple.partnerOneName, couple.partnerTwoName]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then((persisted) => setStoragePersisted(persisted ? 'persisted' : 'standard'))
        .catch(() => setStoragePersisted('unsupported'));
    } else {
      setStoragePersisted('unsupported');
    }
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (typeof est.usage === 'number') {
            const mb = (est.usage / (1024 * 1024)).toFixed(1);
            setStorageUsageText(`${mb} MB en uso`);
          }
        })
        .catch(() => setStorageUsageText(null));
    }
  }, []);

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

  const handleShareInviteLink = async () => {
    const inviteUrl = `${window.location.origin}/?code=${encodeURIComponent(couple.inviteCode)}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'A Solas · Invitación privada',
          text: `Únete a nuestro espacio privado en A Solas con el código ${couple.inviteCode}`,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(inviteUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const handleRequestPersistence = async () => {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
      setStoragePersisted('unsupported');
      setStorageFeedback(
        'Este navegador gestiona el almacenamiento automáticamente. Instala A Solas en pantalla de inicio para conservar mejor los datos locales.'
      );
      return;
    }
    setRequestingPersist(true);
    setStorageFeedback(null);
    try {
      const granted = await navigator.storage.persist();
      setStoragePersisted(granted ? 'persisted' : 'standard');
      setStorageFeedback(
        granted
          ? 'Almacenamiento local protegido frente a limpieza automática del navegador.'
          : 'El navegador mantiene gestión estándar. En Safari/iOS, añade la app a pantalla de inicio para proteger tus datos.'
      );
    } catch {
      setStorageFeedback('No se pudo modificar la persistencia en este navegador.');
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleClearOfflineCache = async () => {
    setClearingCache(true);
    setStorageFeedback(null);
    try {
      let deletedCaches = 0;
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
        deletedCaches = keys.length;
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('asolas_pending_invite_code');
        sessionStorage.removeItem('asolas_auth_redirect_pending');
      }
      setConfirmClearCache(false);
      setStorageFeedback(
        deletedCaches > 0
          ? `Se limpiaron ${deletedCaches} cachés locales manteniendo tu sesión y tu PIN intactos.`
          : 'No había cachés offline pendientes. Tu sesión y preferencias siguen intactas.'
      );
    } catch {
      setStorageFeedback('No pudimos limpiar la caché local en este navegador.');
    } finally {
      setClearingCache(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await regenerateInviteCode(couple.id, couple.ownerUid, couple.partnerOneName, couple.inviteCode);
    } finally {
      setRegenerating(false);
    }
  };

  const handleConfirmUnlink = async () => {
    setUnlinking(true);
    setUnlinkError(null);
    try {
      await onUnlinkCouple();
    } catch (err) {
      setUnlinkError(
        err instanceof Error ? err.message : 'No pudimos desvincular la pareja ahora. Inténtalo de nuevo.'
      );
      setUnlinking(false);
    }
  };

  const handleRecoverPrevious = async () => {
    setRecoveringPrev(true);
    setRecoverPrevMsg(null);
    try {
      const outcome = await discoverAndRecoverBestSpace(uid, couple.partnerOneName || 'Mi Amor', {
        excludeCoupleId: couple.id,
        minItemsRequired: 1,
      });
      if (outcome.recovered && outcome.pairing) {
        onRecoveredSpace(outcome.pairing, outcome.itemCount);
      } else {
        setRecoverPrevMsg('No se encontraron otros espacios huérfanos con datos anteriores.');
      }
    } catch {
      setRecoverPrevMsg('No pudimos completar la búsqueda en este momento.');
    } finally {
      setRecoveringPrev(false);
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

  const openCreateAgreementModal = () => {
    setEditingAgreement(null);
    setAgTitle('');
    setAgDetails('');
    setAgKind('AGREEMENT');
    setAgScope('INTIMACY');
    setAgEssential(true);
    setShowAddAgreement(true);
  };

  const openEditAgreementModal = (ag: Agreement) => {
    setEditingAgreement(ag);
    setAgTitle(ag.title);
    setAgDetails(ag.details || '');
    setAgKind(ag.kind);
    setAgScope(ag.scope);
    setAgEssential(ag.essential);
    setShowAddAgreement(true);
  };

  const handleCreateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agTitle.trim()) return;
    if (editingAgreement) {
      await updateAgreement(couple.id, editingAgreement.id, {
        title: agTitle.trim().slice(0, 140),
        details: agDetails.trim().slice(0, 1000),
        kind: agKind,
        scope: agScope,
        essential: agEssential,
      });
    } else {
      await addAgreement(couple.id, uid, {
        title: agTitle,
        details: agDetails,
        kind: agKind,
        scope: agScope,
        partnerOneConfirmed: myRole === 'PARTNER_ONE',
        partnerTwoConfirmed: myRole === 'PARTNER_TWO',
        essential: agEssential,
      });
    }
    setEditingAgreement(null);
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

          <div className="flex-1 w-full min-w-0 space-y-3">
            <div>
              <p className="text-xs text-[var(--as-muted)]">Código de invitación</p>
              <p className="font-mono-num text-2xl font-semibold tracking-widest text-[var(--as-gold)] mt-0.5 break-all">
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
              <button
                onClick={handleShareInviteLink}
                className="min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--as-text)] flex items-center gap-1.5"
              >
                {linkCopied ? <Check className="w-3.5 h-3.5 text-[var(--as-gold)]" /> : <Link2 className="w-3.5 h-3.5 text-[var(--as-gold)]" />}
                <span>{linkCopied ? 'Enlace copiado' : 'Compartir enlace'}</span>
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

        <div className="pt-4 border-t border-[var(--as-border)]/70 space-y-2.5">
          {!confirmUnlink ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                {couple.ownerUid === uid
                  ? 'Puedes desvincular a tu pareja o cambiar de espacio; tus fantasías privadas y este espacio guardado se conservan siempre.'
                  : 'Puedes desvincular tu cuenta de este espacio; tus fantasías privadas se conservan siempre.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={recoveringPrev}
                  onClick={handleRecoverPrevious}
                  className="min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-3.5 py-2 text-xs font-medium text-[var(--as-text)] flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[var(--as-gold)]" />
                  <span>{recoveringPrev ? 'Buscando...' : 'Recuperar datos anteriores'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmUnlink(true);
                    setUnlinkError(null);
                  }}
                  className="min-h-[40px] rounded-xl border border-[var(--as-crimson)]/40 bg-[var(--as-elevated)] hover:border-[var(--as-crimson-bright)] px-3.5 py-2 text-xs font-medium text-[var(--as-crimson-bright)] flex items-center justify-center gap-1.5"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Desvincular pareja</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--as-crimson)]/50 bg-[var(--as-elevated)] p-3.5 space-y-3">
              <p className="text-xs text-[var(--as-text)] leading-relaxed">
                {couple.ownerUid === uid
                  ? '¿Confirmas desvincular la pareja? Se retirará el acceso de tu pareja y volverás a la pantalla inicial, pero tus fantasías privadas y todo lo que guardaste en este espacio permanecerán intactos.'
                  : '¿Confirmas salir de este espacio? Tus fantasías privadas y tu espacio propio guardado seguirán intactos.'}
              </p>
              {unlinkError && <p className="text-xs text-[var(--as-crimson-bright)]">{unlinkError}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={unlinking}
                  onClick={handleConfirmUnlink}
                  className="min-h-[40px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {unlinking ? 'Desvinculando...' : 'Confirmar desvinculación'}
                </button>
                <button
                  type="button"
                  disabled={unlinking}
                  onClick={() => {
                    setConfirmUnlink(false);
                    setUnlinkError(null);
                  }}
                  className="min-h-[40px] rounded-xl border border-[var(--as-border)] px-3.5 py-2 text-xs text-[var(--as-muted)] hover:text-[var(--as-text)]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {recoverPrevMsg && <p className="text-xs text-[var(--as-gold)]">{recoverPrevMsg}</p>}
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
            onClick={openCreateAgreementModal}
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
              const partnerConfirmed = myRole === 'PARTNER_ONE' ? ag.partnerTwoConfirmed : ag.partnerOneConfirmed;
              const bothConfirmed = ag.partnerOneConfirmed && ag.partnerTwoConfirmed;
              return (
                <div
                  key={ag.id}
                  className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--as-muted)]">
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
                      <p className="text-sm font-semibold text-[var(--as-text)] mt-0.5 break-words">{ag.title}</p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAgreementModal(ag)}
                        aria-label="Editar acuerdo"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-gold)]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubcollectionDoc(couple.id, 'agreements', ag.id)}
                        aria-label="Eliminar acuerdo"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {ag.details && <p className="text-xs text-[var(--as-muted)]">{ag.details}</p>}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-[var(--as-border)]/50">
                    <div className="space-y-0.5 text-[11px] text-[var(--as-subtle)]">
                      <p className={bothConfirmed ? 'text-[var(--as-gold)] font-medium' : ''}>
                        {bothConfirmed ? 'Confirmado por ambos' : 'Pendiente confirmación mutua'}
                      </p>
                      <p>
                        Mi voto: <span className="text-[var(--as-text)]">{myConfirmed ? 'Confirmado' : 'Pendiente'}</span>
                        {' · '}
                        Pareja: <span className="text-[var(--as-text)]">{partnerConfirmed ? 'Confirmado' : 'Pendiente'}</span>
                      </p>
                    </div>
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
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium border self-start sm:self-auto ${
                        myConfirmed
                          ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                          : 'border-[var(--as-border)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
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

      {/* Local Storage & Mobile Cookie Mitigation */}
      <section className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-[var(--as-gold)] shrink-0" />
            <h3 className="font-display text-xl font-semibold">Almacenamiento local y Safari móvil</h3>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
            {storageUsageText && (
              <>
                <span className="font-mono-num">{storageUsageText}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-medium text-[var(--as-gold)]">
              {storagePersisted === 'checking'
                ? 'Comprobando...'
                : storagePersisted === 'persisted'
                  ? 'Protegido'
                  : storagePersisted === 'standard'
                    ? 'Estándar'
                    : 'Automático'}
            </span>
          </div>
        </div>

        <p className="text-xs text-[var(--as-muted)] leading-relaxed">
          Tus listas, fantasías y acuerdos se sincronizan en Firebase, mientras que tu PIN local, tema, caché sin conexión y fotos privadas adjuntas se guardan en este navegador. En Safari móvil (iOS/iPadOS), las políticas anti-rastreo (ITP) pueden limpiar almacenamiento local tras varios días sin uso si la app no está instalada en pantalla de inicio.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={requestingPersist || storagePersisted === 'persisted'}
            onClick={handleRequestPersistence}
            className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-4 py-2 text-xs font-medium text-[var(--as-text)] disabled:opacity-60"
          >
            {storagePersisted === 'persisted'
              ? 'Almacenamiento protegido'
              : requestingPersist
                ? 'Solicitando...'
                : 'Proteger almacenamiento local'}
          </button>

          {!confirmClearCache ? (
            <button
              type="button"
              onClick={() => {
                setConfirmClearCache(true);
                setStorageFeedback(null);
              }}
              className="min-h-[44px] rounded-xl border border-[var(--as-border)] px-4 py-2 text-xs font-medium text-[var(--as-muted)] hover:text-[var(--as-text)]"
            >
              Limpiar caché offline
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={clearingCache}
                onClick={handleClearOfflineCache}
                className="min-h-[44px] rounded-xl bg-[var(--as-crimson)] px-4 py-2 text-xs font-semibold text-white"
              >
                {clearingCache ? 'Limpiando...' : 'Confirmar limpieza'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearCache(false)}
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] px-3.5 py-2 text-xs text-[var(--as-muted)]"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {storageFeedback && (
          <p className="text-xs text-[var(--as-gold)] pt-1 leading-relaxed">
            {storageFeedback}
          </p>
        )}

        <div className="pt-4 border-t border-[var(--as-border)]/70 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--as-text)]">
            <Info className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
            <span>Guía para evitar bloqueos de cookies y sesión en iOS / móvil</span>
          </div>
          <ol className="text-xs text-[var(--as-muted)] space-y-2 leading-relaxed">
            <li>
              1. <strong className="text-[var(--as-text)]">Abre A Solas desde la pantalla de inicio:</strong> como app instalada evita la caducidad de 7 días de Safari (ITP) y entra con Google mediante redirección directa sin depender de iframes ni cookies de terceros.
            </li>
            <li>
              2. <strong className="text-[var(--as-text)]">Revisa los ajustes de Safari si entras desde el navegador:</strong> en <em>Ajustes &gt; Safari</em> mantén desactivado &ldquo;Bloquear todas las cookies&rdquo;, permite ventanas emergentes al iniciar sesión o desactiva temporalmente &ldquo;Evitar el seguimiento entre sitios&rdquo; si el acceso con Google se interrumpe.
            </li>
            <li>
              3. <strong className="text-[var(--as-text)]">No uses pestañas privadas:</strong> en navegación privada Safari y Chrome móvil borran la sesión local, el PIN y la caché en cuanto cierras la ventana.
            </li>
            <li>
              4. <strong className="text-[var(--as-text)]">Respalda tu almacenamiento de fotos privadas:</strong> las imágenes adjuntas a deseos y fantasías se comprimen en este dispositivo; proteger el almacenamiento local ayuda a evitar que el sistema las libere automáticamente.
            </li>
          </ol>
        </div>
      </section>

      {/* Sign out */}
      <button
        onClick={() => signOutUser()}
        className="w-full min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] text-xs font-semibold text-[var(--as-crimson-bright)] flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        <span>Cerrar sesión</span>
      </button>

      {/* Modal Add / Edit Agreement */}
      {showAddAgreement && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAddAgreement(false);
              setEditingAgreement(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreateAgreement}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">
                {editingAgreement ? 'Editar acuerdo' : 'Nuevo acuerdo o límite'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddAgreement(false);
                  setEditingAgreement(null);
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]"
              >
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              {editingAgreement ? 'Guardar cambios' : 'Guardar acuerdo'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
