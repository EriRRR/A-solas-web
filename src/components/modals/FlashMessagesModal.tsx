import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Flame,
  KeyRound,
  Lock,
  Mic,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  decryptWhisperAudio,
  decryptWhisperText,
  encryptWhisperAudio,
  encryptWhisperText,
  isEncryptedEnvelope,
} from '../../lib/whisperCrypto';
import {
  deleteSubcollectionDoc,
  markFlashMessageOpened,
  sendFlashMessage,
} from '../../services/coupleService';
import type { ActiveRole, FlashMessage } from '../../types/asolas';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  partnerName: string;
  messages: FlashMessage[];
  onClose: () => void;
}

const MAX_WHISPER_SECONDS = 30;
const MAX_ENCRYPTED_PAYLOAD_LEN = 620000;

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function selectBestAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

function formatExpiryLeft(expiresAtMillis: number): string {
  const diffMs = expiresAtMillis - Date.now();
  if (diffMs <= 0) return 'Expirado';
  const totalMin = Math.ceil(diffMs / 60000);
  if (totalMin < 60) return `${totalMin} min`;
  const hrs = Math.round(totalMin / 60);
  return `${hrs} h`;
}

export const FlashMessagesModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  partnerName,
  messages,
  onClose,
}) => {
  const [kind, setKind] = useState<'VOICE' | 'TEXT'>('VOICE');
  const [textBody, setTextBody] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [showPassphraseInput, setShowPassphraseInput] = useState(false);
  const [destructAfterRead, setDestructAfterRead] = useState(true);
  const [ttlHours, setTtlHours] = useState(6);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => new Array(14).fill(0.14));
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [decryptedTextMap, setDecryptedTextMap] = useState<Record<string, string>>({});
  const [decryptedAudioMap, setDecryptedAudioMap] = useState<Record<string, string>>({});
  const [unlockPassMap, setUnlockPassMap] = useState<Record<string, string>>({});
  const [unlockPromptId, setUnlockPromptId] = useState<string | null>(null);
  const [unlockErrorMap, setUnlockErrorMap] = useState<Record<string, string>>({});
  const [decryptingId, setDecryptingId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [countdownMap, setCountdownMap] = useState<Record<string, number>>({});

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startMsRef = useRef<number>(0);
  const previewUrlRef = useRef<string | null>(null);
  const decryptedAudioRef = useRef<Record<string, string>>({});
  const countdownTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    previewUrlRef.current = previewUrl;
  }, [previewUrl]);

  useEffect(() => {
    decryptedAudioRef.current = decryptedAudioMap;
  }, [decryptedAudioMap]);

  const stopMeterAndTimer = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLevels(new Array(14).fill(0.14));
  };

  useEffect(() => {
    return () => {
      stopMeterAndTimer();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      Object.values(decryptedAudioRef.current).forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
      Object.values(countdownTimersRef.current).forEach((id) => window.clearInterval(id));
    };
  }, []);

  const now = Date.now();
  const visibleMessages = messages.filter((m) => m.expiresAtMillis > now);
  const recipientRole: ActiveRole = myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE';

  const clearRecordedAudio = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setRecordedBlob(null);
    setAudioDuration(0);
    setRecSeconds(0);
    setVoiceError(null);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    stopMeterAndTimer();
    setRecording(false);
  };

  const startRecording = async () => {
    setVoiceError(null);
    setSendError(null);
    clearRecordedAudio();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Tu navegador no permite grabar audio aquí. Prueba en Chrome o Safari actualizado.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = selectBestAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });

      chunksRef.current = [];
      startMsRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const chosenMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: chosenMime });
        const dur = Math.max(1, Math.min(MAX_WHISPER_SECONDS, Math.round((Date.now() - startMsRef.current) / 1000)));
        if (blob.size < 200) {
          setVoiceError('El susurro quedó muy corto. Mantén unos segundos más e intenta de nuevo.');
          return;
        }
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setPreviewUrl(url);
        setAudioDuration(dur);
      };

      // Live audio level meter (best-effort)
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(dataArray);
            const nextBars: number[] = [];
            for (let i = 0; i < 14; i += 1) {
              const val = dataArray[i] ?? 0;
              nextBars.push(Math.max(0.14, Math.min(1, val / 180)));
            }
            setLevels(nextBars);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Fallback silently without meter
      }

      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecSeconds(0);

      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startMsRef.current) / 1000);
        setRecSeconds(Math.min(MAX_WHISPER_SECONDS, elapsed));
        if (elapsed >= MAX_WHISPER_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch {
      setVoiceError(
        'Concede permiso de micrófono en tu navegador para grabar susurros de voz (en algunas vistas integradas puede estar bloqueado).'
      );
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    if (kind === 'TEXT' && !textBody.trim()) return;
    if (kind === 'VOICE' && !recordedBlob) return;
    setSending(true);
    try {
      const cleanPass = passphrase.trim();
      if (kind === 'TEXT') {
        const { payload, hasPassphrase } = await encryptWhisperText(textBody, coupleId, cleanPass);
        if (payload.length > 2750) {
          setSendError('El texto cifrado quedó demasiado largo. Acórtalo un poco.');
          return;
        }
        await sendFlashMessage(coupleId, uid, {
          senderRole: myRole,
          recipientRole,
          kind: 'TEXT',
          textBody: payload,
          audioBase64: '',
          audioDurationSec: 0,
          encrypted: true,
          hasPassphrase,
          destructAfterRead,
          ttlHours,
          expiresAtMillis: Date.now() + ttlHours * 3600 * 1000,
          openedByRecipient: false,
        });
        setTextBody('');
      } else if (recordedBlob) {
        const { payload, hasPassphrase, mimeType } = await encryptWhisperAudio(
          recordedBlob,
          coupleId,
          cleanPass
        );
        if (payload.length > MAX_ENCRYPTED_PAYLOAD_LEN) {
          setSendError('El audio cifrado supera el límite permitido. Graba un susurro más corto (máx. 25s).');
          return;
        }
        await sendFlashMessage(coupleId, uid, {
          senderRole: myRole,
          recipientRole,
          kind: 'VOICE',
          textBody: '',
          audioBase64: payload,
          audioDurationSec: audioDuration,
          audioMimeType: mimeType,
          encrypted: true,
          hasPassphrase,
          destructAfterRead,
          ttlHours,
          expiresAtMillis: Date.now() + ttlHours * 3600 * 1000,
          openedByRecipient: false,
        });
        clearRecordedAudio();
      }
      setPassphrase('');
      setShowPassphraseInput(false);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'No pudimos cifrar y enviar el susurro.');
    } finally {
      setSending(false);
    }
  };

  const destroyMessageNow = async (msgId: string) => {
    const timer = countdownTimersRef.current[msgId];
    if (timer) {
      window.clearInterval(timer);
      delete countdownTimersRef.current[msgId];
    }
    const existingUrl = decryptedAudioMap[msgId];
    if (existingUrl && existingUrl.startsWith('blob:')) {
      URL.revokeObjectURL(existingUrl);
    }
    setDecryptedAudioMap((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    setDecryptedTextMap((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    setCountdownMap((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    await deleteSubcollectionDoc(coupleId, 'flashMessages', msgId);
  };

  const cancelAutoDestructCountdown = (msgId: string) => {
    const timer = countdownTimersRef.current[msgId];
    if (timer) {
      window.clearInterval(timer);
      delete countdownTimersRef.current[msgId];
    }
    setCountdownMap((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
  };

  const startAutoDestructAfterAudio = (msg: FlashMessage) => {
    if (!msg.destructAfterRead || msg.senderRole === myRole) return;
    if (countdownTimersRef.current[msg.id]) return;
    setCountdownMap((prev) => ({ ...prev, [msg.id]: 3 }));
    const id = window.setInterval(() => {
      setCountdownMap((prev) => {
        const current = prev[msg.id];
        if (current === undefined) {
          window.clearInterval(id);
          delete countdownTimersRef.current[msg.id];
          return prev;
        }
        if (current <= 1) {
          window.clearInterval(id);
          delete countdownTimersRef.current[msg.id];
          destroyMessageNow(msg.id);
          const next = { ...prev };
          delete next[msg.id];
          return next;
        }
        return { ...prev, [msg.id]: current - 1 };
      });
    }, 1000);
    countdownTimersRef.current[msg.id] = id;
  };

  const decryptAndReveal = async (msg: FlashMessage, providedPass?: string) => {
    setDecryptingId(msg.id);
    setUnlockErrorMap((prev) => {
      const next = { ...prev };
      delete next[msg.id];
      return next;
    });
    try {
      if (msg.kind === 'TEXT') {
        const raw = msg.textBody || '';
        const plain = isEncryptedEnvelope(raw)
          ? await decryptWhisperText(raw, coupleId, providedPass)
          : raw;
        setDecryptedTextMap((prev) => ({ ...prev, [msg.id]: plain }));
      } else {
        const raw = msg.audioBase64 || '';
        if (!raw) throw new Error('Audio no disponible.');
        const { objectUrl } = await decryptWhisperAudio(
          raw,
          coupleId,
          providedPass,
          msg.audioMimeType || 'audio/webm'
        );
        setDecryptedAudioMap((prev) => ({ ...prev, [msg.id]: objectUrl }));
      }

      setRevealedIds((prev) => ({ ...prev, [msg.id]: true }));
      setUnlockPromptId((prev) => (prev === msg.id ? null : prev));

      if (msg.recipientRole === myRole && !msg.openedByRecipient) {
        await markFlashMessageOpened(coupleId, msg.id);
      }
    } catch {
      setUnlockErrorMap((prev) => ({
        ...prev,
        [msg.id]: msg.hasPassphrase
          ? 'Clave incorrecta. Confirma la palabra secreta con tu pareja.'
          : 'No pudimos descifrar este mensaje en este dispositivo.',
      }));
    } finally {
      setDecryptingId(null);
    }
  };

  const handleTapReveal = (msg: FlashMessage) => {
    if (msg.hasPassphrase) {
      setUnlockPromptId(msg.id);
      return;
    }
    decryptAndReveal(msg);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !recording) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 sm:p-6 pb-safe space-y-4 max-h-[92dvh] overflow-y-auto overscroll-contain">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-[var(--as-crimson-bright)] shrink-0" />
              <h3 className="font-display text-2xl font-semibold leading-tight">Susurros y Destellos</h3>
            </div>
            <p className="text-[11px] text-[var(--as-muted)] mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--as-gold)] shrink-0" />
              <span>Cifrados AES-256 en tu dispositivo antes de enviarse</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar susurros"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)] hover:text-[var(--as-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)]">
            <button
              type="button"
              onClick={() => {
                if (recording) stopRecording();
                setKind('VOICE');
                setSendError(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                kind === 'VOICE' ? 'bg-[var(--as-crimson)] text-white' : 'text-[var(--as-muted)]'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Susurro de voz</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (recording) stopRecording();
                setKind('TEXT');
                setSendError(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                kind === 'TEXT' ? 'bg-[var(--as-crimson)] text-white' : 'text-[var(--as-muted)]'
              }`}
            >
              Texto efímero
            </button>
          </div>

          {kind === 'TEXT' ? (
            <textarea
              rows={2}
              maxLength={1000}
              value={textBody}
              onChange={(e) => setTextBody(e.target.value)}
              placeholder={`Mensaje cifrado para ${partnerName}...`}
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
            />
          ) : (
            <div className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--as-text)]">
                    {recording
                      ? 'Grabando susurro...'
                      : previewUrl
                        ? `Susurro listo (${audioDuration}s)`
                        : `Graba hasta ${MAX_WHISPER_SECONDS}s`}
                  </p>
                  <p className="text-[11px] font-mono-num text-[var(--as-muted)]">
                    {recording
                      ? `${formatSec(recSeconds)} / ${formatSec(MAX_WHISPER_SECONDS)}`
                      : previewUrl
                        ? 'Escúchalo antes de cifrarlo'
                        : 'Privado y cifrado al enviar'}
                  </p>
                </div>

                {!recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="min-h-[40px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{previewUrl ? 'Regrabar' : 'Grabar'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="min-h-[40px] rounded-xl bg-[var(--as-gold)] px-3.5 text-xs font-semibold text-black flex items-center gap-1.5 shrink-0 animate-pulse"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Detener</span>
                  </button>
                )}
              </div>

              {recording && (
                <div
                  className="flex items-center justify-center gap-1 h-9 px-2 rounded-lg bg-[var(--as-bg)]/60"
                  aria-label="Nivel de audio"
                >
                  {levels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-1.5 rounded-full bg-[var(--as-crimson-bright)] transition-all duration-75"
                      style={{ height: `${Math.round(lvl * 28)}px` }}
                    />
                  ))}
                </div>
              )}

              {previewUrl && !recording && (
                <div className="space-y-2">
                  <audio controls src={previewUrl} className="w-full h-9" />
                  <button
                    type="button"
                    onClick={clearRecordedAudio}
                    className="text-[11px] text-[var(--as-muted)] hover:text-[var(--as-crimson-bright)] flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Descartar audio</span>
                  </button>
                </div>
              )}

              {voiceError && <p className="text-xs text-[var(--as-crimson-bright)]">{voiceError}</p>}
            </div>
          )}

          {/* Optional extra zero-knowledge passphrase */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setShowPassphraseInput((v) => !v);
                if (showPassphraseInput) setPassphrase('');
              }}
              className="text-[11px] font-medium text-[var(--as-gold)] hover:underline flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {showPassphraseInput
                  ? 'Quitar palabra clave secreta'
                  : 'Proteger con palabra clave secreta (opcional)'}
              </span>
            </button>

            {showPassphraseInput && (
              <div className="space-y-1">
                <input
                  type="password"
                  maxLength={60}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Palabra que solo ustedes dos conozcan"
                  className="w-full min-h-[42px] rounded-xl border border-[var(--as-gold)]/40 bg-[var(--as-elevated)] px-3.5 text-xs text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
                />
                <p className="text-[10px] text-[var(--as-subtle)]">
                  Esta clave nunca se guarda en el servidor; tu pareja deberá escribirla para escuchar el susurro.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-[var(--as-muted)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={destructAfterRead}
                onChange={(e) => setDestructAfterRead(e.target.checked)}
                className="w-4 h-4 accent-[var(--as-crimson)]"
              />
              <span>{kind === 'VOICE' ? 'Autodestruir al escuchar' : 'Autodestruir al leer'}</span>
            </label>
            <select
              value={ttlHours}
              onChange={(e) => setTtlHours(Number(e.target.value))}
              className="min-h-[36px] rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2 text-xs text-[var(--as-text)]"
            >
              <option value={1}>Expira en 1 h</option>
              <option value={6}>Expira en 6 h</option>
              <option value={24}>Expira en 24 h</option>
            </select>
          </div>

          {sendError && (
            <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
              {sendError}
            </p>
          )}

          <button
            type="submit"
            disabled={sending || recording || (kind === 'TEXT' ? !textBody.trim() : !recordedBlob)}
            className="w-full min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>
              {sending
                ? 'Cifrando y enviando...'
                : kind === 'VOICE'
                  ? 'Cifrar y enviar susurro'
                  : 'Cifrar y enviar destello'}
            </span>
          </button>
        </form>

        <div className="pt-3 border-t border-[var(--as-border)] space-y-2.5">
          <p className="text-xs font-medium text-[var(--as-muted)]">
            Activos ({visibleMessages.length})
          </p>
          {visibleMessages.length === 0 ? (
            <p className="text-xs text-[var(--as-subtle)]">
              No hay susurros ni destellos activos ahora.
            </p>
          ) : (
            visibleMessages.map((m) => {
              const isSender = m.senderRole === myRole;
              const alreadyBurned =
                m.destructAfterRead &&
                m.openedByRecipient &&
                !revealedIds[m.id] &&
                !isSender;
              if (alreadyBurned) return null;

              const isRevealed = Boolean(revealedIds[m.id]);
              const isEncrypted = Boolean(
                m.encrypted || isEncryptedEnvelope(m.textBody) || isEncryptedEnvelope(m.audioBase64)
              );
              const needsPassPrompt = unlockPromptId === m.id && !isRevealed;
              const countdown = countdownMap[m.id];

              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--as-muted)]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[var(--as-gold)] font-medium truncate">
                        {isSender ? 'Enviado por ti' : `De ${partnerName}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num shrink-0">
                        {formatExpiryLeft(m.expiresAtMillis)}
                      </span>
                      {isEncrypted && (
                        <Lock
                          className="w-3 h-3 text-[var(--as-gold)] shrink-0"
                          aria-label="Cifrado AES-256"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => destroyMessageNow(m.id)}
                      aria-label="Destruir mensaje"
                      className="text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!isRevealed ? (
                    needsPassPrompt ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          decryptAndReveal(m, unlockPassMap[m.id] || '');
                        }}
                        className="space-y-2"
                      >
                        <input
                          type="password"
                          autoFocus
                          required
                          value={unlockPassMap[m.id] || ''}
                          onChange={(e) =>
                            setUnlockPassMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          placeholder="Escribe la palabra clave secreta"
                          className="w-full min-h-[40px] rounded-lg border border-[var(--as-gold)]/50 bg-[var(--as-card)] px-3 text-xs text-[var(--as-text)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={decryptingId === m.id}
                            className="flex-1 min-h-[38px] rounded-lg bg-[var(--as-crimson)] text-xs font-semibold text-white disabled:opacity-60"
                          >
                            {decryptingId === m.id ? 'Descifrando...' : 'Descifrar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setUnlockPromptId(null)}
                            className="min-h-[38px] px-3 rounded-lg border border-[var(--as-border)] text-xs text-[var(--as-muted)]"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        disabled={decryptingId === m.id}
                        onClick={() => handleTapReveal(m)}
                        className="w-full min-h-[42px] rounded-lg bg-[var(--as-crimson)]/20 border border-[var(--as-crimson)]/50 hover:bg-[var(--as-crimson)]/30 text-xs font-semibold text-[var(--as-text)] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                      >
                        {m.hasPassphrase ? (
                          <KeyRound className="w-4 h-4 text-[var(--as-gold)]" />
                        ) : (
                          <Eye className="w-4 h-4 text-[var(--as-crimson-bright)]" />
                        )}
                        <span>
                          {decryptingId === m.id
                            ? 'Descifrando...'
                            : m.kind === 'VOICE'
                              ? `Escuchar susurro cifrado (${m.audioDurationSec || 0}s)`
                              : 'Toca para descifrar y leer'}
                        </span>
                      </button>
                    )
                  ) : m.kind === 'TEXT' ? (
                    <p className="text-sm text-[var(--as-text)] leading-relaxed break-words">
                      {decryptedTextMap[m.id] ?? m.textBody}
                    </p>
                  ) : decryptedAudioMap[m.id] ? (
                    <div className="space-y-1.5">
                      <audio
                        controls
                        src={decryptedAudioMap[m.id]}
                        onEnded={() => startAutoDestructAfterAudio(m)}
                        className="w-full h-9"
                      />
                      {countdown !== undefined && (
                        <div className="flex items-center justify-between text-[11px] text-[var(--as-crimson-bright)]">
                          <span>Se destruirá automáticamente en {countdown}s...</span>
                          <button
                            type="button"
                            onClick={() => cancelAutoDestructCountdown(m.id)}
                            className="underline text-[var(--as-muted)]"
                          >
                            Mantener un momento
                          </button>
                        </div>
                      )}
                    </div>
                  ) : null}

                  {unlockErrorMap[m.id] && (
                    <p className="text-[11px] text-[var(--as-crimson-bright)]">
                      {unlockErrorMap[m.id]}
                    </p>
                  )}

                  {isRevealed && m.destructAfterRead && !isSender && countdown === undefined && (
                    <button
                      type="button"
                      onClick={() => destroyMessageNow(m.id)}
                      className="text-[11px] text-[var(--as-crimson-bright)] font-medium hover:underline"
                    >
                      Cerrar y destruir ahora
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
