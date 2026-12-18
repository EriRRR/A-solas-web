import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArchiveRestore,
  Check,
  Copy,
  EyeOff,
  HardDrive,
  HeartHandshake,
  Info,
  KeyRound,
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
  deleteUserAccountData,
  joinCoupleWithCode,
  regenerateInviteCode,
  updateAgreement,
  updateCoupleNames,
  type PairingResult,
} from '../../services/coupleService';
import {
  backupCoupleFantasiesToPrivate,
  discoverAndRecoverBestSpace,
} from '../../services/recoveryService';
import {
  deleteCurrentFirebaseUser,
  ensureRecentSignInForDeletion,
  signOutUser,
} from '../../lib/firebase';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  loadPairingSharePrefs,
  savePairingSharePrefs,
  type PairingSharePrefs,
} from '../../lib/pairingSharePrefs';

interface Props {
  couple: CoupleSpace;
  uid: string;
  myRole: ActiveRole;
  ownCoupleId?: string;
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
  onJoinedCouple: (result: PairingResult) => void;
  onOpenImportSolo?: () => void;
  onAccountDeleted: () => void;
}

export const ConfigTab: React.FC<Props> = ({
  couple,
  uid,
  myRole,
  ownCoupleId,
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
  onJoinedCouple,
  onOpenImportSolo,
  onAccountDeleted,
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

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinNameInput, setJoinNameInput] = useState(couple.partnerOneName || '');
  const [joiningCouple, setJoiningCouple] = useState(false);
  const [joinCoupleError, setJoinCoupleError] = useState<string | null>(null);

  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  const [sharePrefs, setSharePrefs] = useState<PairingSharePrefs>(() => loadPairingSharePrefs(uid));
  const [sharePrefsSaved, setSharePrefsSaved] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setSharePrefs(loadPairingSharePrefs(uid));
  }, [uid]);

  const updateSharePrefs = (next: PairingSharePrefs) => {
    setSharePrefs(next);
    savePairingSharePrefs(uid, next);
    setSharePrefsSaved(true);
    setTimeout(() => setSharePrefsSaved(false), 1800);
  };

  useEffect(() => {
    setP1Name(couple.partnerOneName || '');
    setP2Name(couple.partnerTwoName || '');
    if (!joinNameInput && couple.partnerOneName) {
      setJoinNameInput(couple.partnerOneName);
    }
  }, [couple.partnerOneName, couple.partnerTwoName, joinNameInput]);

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
          : 'El navegador mantiene gestión estándar. En Safari/iOS, agrega la app a pantalla de inicio para proteger tus datos.'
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

  const formatJoinError = (err: unknown): string => {
    if (!(err instanceof Error)) {
      return 'No pudimos vincular ese código ahora. Inténtalo de nuevo.';
    }
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed?.error) {
        return 'No pudimos completar la vinculación con ese código. Verifica que sea correcto y esté vigente.';
      }
    } catch {
      // Plain error message
    }
    return err.message || 'No pudimos vincular ese código ahora. Inténtalo de nuevo.';
  };

  const handleJoinFromSolo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joiningCouple || !joinCodeInput.trim()) return;
    setJoinCoupleError(null);
    setJoiningCouple(true);
    try {
      const myDisplay = joinNameInput.trim() || couple.partnerOneName || 'Pareja 2';
      const result = await joinCoupleWithCode(uid, myDisplay, joinCodeInput, {
        currentSoloCouple: couple,
        ownCoupleId: ownCoupleId || (couple.ownerUid === uid ? couple.id : undefined),
      });
      await backupCoupleFantasiesToPrivate(uid, couple.id).catch(() => 0);
      setJoinCodeInput('');
      onJoinedCouple(result);
    } catch (err) {
      setJoinCoupleError(formatJoinError(err));
    } finally {
      setJoiningCouple(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deletingAccount) return;
    setDeleteAccountError(null);
    setDeletingAccount(true);
    try {
      await ensureRecentSignInForDeletion();
      await deleteUserAccountData(uid, couple, ownCoupleId);
      await deleteCurrentFirebaseUser();
      onAccountDeleted();
    } catch (err) {
      setDeleteAccountError(
        err instanceof Error
          ? err.message
          : 'No pudimos eliminar la cuenta en este momento. Inténtalo de nuevo.'
      );
      setDeletingAccount(false);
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

        {couple.memberUids.length < 2 ? (
          <form
            onSubmit={handleJoinFromSolo}
            className="rounded-xl border border-[var(--as-gold)]/40 bg-[var(--as-elevated)] p-4 space-y-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--as-gold)]">
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>¿Tu pareja ya tiene cuenta? Vincular con su código</span>
              </div>
              <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                Si ambos ya crearon su cuenta en solitario, solo uno comparte su código de arriba y el otro lo ingresa aquí abajo para unirse al mismo espacio. Tus fantasías privadas y tu espacio guardado anterior se conservan intactos.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--as-muted)]">Código de tu pareja</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--as-gold)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={32}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="EJ. A7K9P2"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] pl-9 pr-3 font-mono-num tracking-widest uppercase text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--as-muted)]">Tu nombre al vincularte</label>
                <input
                  type="text"
                  maxLength={80}
                  value={joinNameInput}
                  onChange={(e) => setJoinNameInput(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] px-3.5 text-sm text-[var(--as-text)] placeholder:text-[var(--as-subtle)] focus:outline-none focus:border-[var(--as-gold)]"
                />
              </div>
            </div>

            {joinCoupleError && (
              <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
                {joinCoupleError}
              </p>
            )}

            <button
              type="submit"
              disabled={joiningCouple || !joinCodeInput.trim()}
              className="w-full sm:w-auto min-h-[44px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-4 py-2 text-xs font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              <HeartHandshake className="w-4 h-4" />
              <span>{joiningCouple ? 'Vinculando cuentas...' : 'Vincularme con este código'}</span>
            </button>
          </form>
        ) : (
          <p className="text-xs text-[var(--as-muted)] leading-relaxed rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 py-2.5">
            Ya están vinculados en pareja (2 / 2). Si alguno quiere entrar con un código distinto, primero presionen &ldquo;Desvincular pareja&rdquo; para liberar su espacio actual.
          </p>
        )}

        {/* Pairing Share Preferences */}
        <div className="pt-4 border-t border-[var(--as-border)]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--as-text)]">
                <ShieldCheck className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
                <span>¿Qué compartir al vincularse?</span>
              </div>
              <p className="text-[11px] text-[var(--as-muted)] leading-relaxed">
                Elige qué traer de tu espacio anterior cuando te vincules en pareja.
              </p>
            </div>
            {sharePrefsSaved && (
              <span className="text-[11px] font-medium text-[var(--as-gold)] flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Guardado</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)]">
            <button
              type="button"
              onClick={() =>
                updateSharePrefs({
                  mode: 'ALL',
                  wish: true,
                  fantasy: true,
                  fav: true,
                  ag: true,
                })
              }
              className={`min-h-[36px] flex-1 px-3 rounded-lg text-xs font-medium transition-colors ${
                sharePrefs.mode === 'ALL'
                  ? 'bg-[var(--as-crimson)] text-white'
                  : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
              }`}
            >
              Compartir todo
            </button>
            <button
              type="button"
              onClick={() =>
                updateSharePrefs({
                  ...sharePrefs,
                  mode: 'CUSTOM',
                })
              }
              className={`min-h-[36px] flex-1 px-3 rounded-lg text-xs font-medium transition-colors ${
                sharePrefs.mode === 'CUSTOM'
                  ? 'bg-[var(--as-crimson)] text-white'
                  : 'text-[var(--as-muted)] hover:text-[var(--as-text)]'
              }`}
            >
              Solo lo que elija
            </button>
          </div>

          {sharePrefs.mode === 'CUSTOM' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  { key: 'wish', label: 'Lista de deseos', desc: 'Ideas de tu lista anterior' },
                  { key: 'fantasy', label: 'Fantasías', desc: 'Fantasías de tu espacio previo' },
                  { key: 'fav', label: 'Favoritas', desc: 'Experiencias guardadas' },
                  { key: 'ag', label: 'Acuerdos y límites', desc: 'Reglas confirmadas' },
                ] as const
              ).map((opt) => {
                const checked = sharePrefs[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      updateSharePrefs({
                        ...sharePrefs,
                        mode: 'CUSTOM',
                        [opt.key]: !checked,
                      })
                    }
                    className={`rounded-xl border p-3 text-left flex items-center gap-3 transition-colors ${
                      checked
                        ? 'border-[var(--as-gold)]/70 bg-[var(--as-elevated)]'
                        : 'border-[var(--as-border)] bg-[var(--as-bg)]/40 opacity-80'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'border-[var(--as-crimson)] bg-[var(--as-crimson)] text-white'
                          : 'border-[var(--as-border)] bg-[var(--as-bg)]'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--as-text)]">{opt.label}</p>
                      <p className="text-[11px] text-[var(--as-muted)] truncate">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-[var(--as-subtle)] leading-relaxed flex items-start gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[var(--as-gold)] shrink-0 mt-0.5" />
            <span>
              Tu <strong className="text-[var(--as-text)]">Lista privada</strong> y <strong className="text-[var(--as-text)]">Mis fantasías privadas</strong> nunca se comparten automáticamente al vincularse.
            </span>
          </p>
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
                {ownCoupleId && ownCoupleId !== couple.id && onOpenImportSolo && (
                  <button
                    type="button"
                    onClick={onOpenImportSolo}
                    className="min-h-[40px] rounded-xl border border-[var(--as-gold)]/50 bg-[var(--as-elevated)] hover:border-[var(--as-gold)] px-3.5 py-2 text-xs font-medium text-[var(--as-gold)] flex items-center justify-center gap-1.5"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>Importar de mi espacio anterior</span>
                  </button>
                )}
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
            <span>Agregar</span>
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
                Selecciona <strong className="text-[var(--as-text)]">Agregar a pantalla de inicio</strong> y confirma con &ldquo;Agregar&rdquo;.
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
            <h3 className="font-display text-xl font-semibold">Almacenamiento local y Safari en celular</h3>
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
          Tus listas, fantasías y acuerdos se sincronizan en Firebase, mientras que tu PIN local, tema, caché sin conexión y fotos privadas adjuntas se guardan en este navegador. En Safari en celular (iOS/iPadOS), las políticas anti-rastreo (ITP) pueden limpiar almacenamiento local tras varios días sin uso si la app no está instalada en pantalla de inicio.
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
            <span>Guía para evitar bloqueos de cookies y sesión en iOS / celular</span>
          </div>
          <ol className="text-xs text-[var(--as-muted)] space-y-2 leading-relaxed">
            <li>
              1. <strong className="text-[var(--as-text)]">Abre A Solas desde la pantalla de inicio:</strong> como app instalada evita la caducidad de 7 días de Safari (ITP) y entra con Google mediante redirección directa sin depender de iframes ni cookies de terceros.
            </li>
            <li>
              2. <strong className="text-[var(--as-text)]">Revisa los ajustes de Safari si entras desde el navegador:</strong> en <em>Ajustes &gt; Safari</em> mantén desactivado &ldquo;Bloquear todas las cookies&rdquo;, permite ventanas emergentes al iniciar sesión o desactiva temporalmente &ldquo;Evitar el seguimiento entre sitios&rdquo; si el acceso con Google se interrumpe.
            </li>
            <li>
              3. <strong className="text-[var(--as-text)]">No uses pestañas privadas:</strong> en navegación privada Safari y Chrome en celular borran la sesión local, el PIN y la caché en cuanto cierras la ventana.
            </li>
            <li>
              4. <strong className="text-[var(--as-text)]">Respalda tu almacenamiento de fotos privadas:</strong> las imágenes adjuntas a deseos y fantasías se comprimen en este dispositivo; proteger el almacenamiento local ayuda a evitar que el sistema las libere automáticamente.
            </li>
          </ol>
        </div>
      </section>

      {/* Sign out & Delete Account */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => signOutUser()}
          className="w-full min-h-[46px] rounded-xl border border-[var(--as-border)] bg-[var(--as-card)] hover:bg-[var(--as-elevated)] text-xs font-semibold text-[var(--as-text)] flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4 text-[var(--as-muted)]" />
          <span>Cerrar sesión</span>
        </button>

        <section className="rounded-2xl border border-[var(--as-crimson)]/35 bg-[var(--as-card)] p-4 space-y-3">
          {!confirmDeleteAccount ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-xs font-semibold text-[var(--as-crimson-bright)]">Eliminar cuenta</h3>
                <p className="text-xs text-[var(--as-muted)] leading-relaxed">
                  Borra permanentemente tu usuario, tus fantasías privadas y tus espacios propios en A Solas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAccount(true);
                  setDeleteAccountError(null);
                }}
                className="min-h-[44px] shrink-0 rounded-xl border border-[var(--as-crimson)]/50 bg-[var(--as-elevated)] hover:border-[var(--as-crimson-bright)] px-4 py-2 text-xs font-semibold text-[var(--as-crimson-bright)] flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>Eliminar cuenta</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-[var(--as-text)] leading-relaxed">
                Esta acción es permanente y no se puede deshacer. Se eliminará tu cuenta de A Solas, tus fantasías privadas y cualquier espacio que hayas creado como titular. Si estás vinculado al espacio de tu pareja, su espacio no se borrará.
              </p>
              {deleteAccountError && (
                <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
                  {deleteAccountError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={handleConfirmDeleteAccount}
                  className="min-h-[44px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-4 py-2 text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deletingAccount ? 'Eliminando cuenta...' : 'Sí, eliminar mi cuenta'}</span>
                </button>
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => {
                    setConfirmDeleteAccount(false);
                    setDeleteAccountError(null);
                  }}
                  className="min-h-[44px] rounded-xl border border-[var(--as-border)] px-4 py-2 text-xs text-[var(--as-muted)] hover:text-[var(--as-text)]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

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
