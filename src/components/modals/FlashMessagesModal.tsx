import React, { useRef, useState } from 'react';
import { Eye, Flame, Mic, Send, Square, Trash2, X } from 'lucide-react';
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

export const FlashMessagesModal: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  partnerName,
  messages,
  onClose,
}) => {
  const [kind, setKind] = useState<'TEXT' | 'VOICE'>('TEXT');
  const [textBody, setTextBody] = useState('');
  const [destructAfterRead, setDestructAfterRead] = useState(true);
  const [ttlHours, setTtlHours] = useState(6);
  const [sending, setSending] = useState(false);

  const [recording, setRecording] = useState(false);
  const [audioBase64, setAudioBase64] = useState('');
  const [audioDuration, setAudioDuration] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startMsRef = useRef<number>(0);

  const now = Date.now();
  const visibleMessages = messages.filter((m) => m.expiresAtMillis > now);
  const recipientRole: ActiveRole = myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE';

  const startRecording = async () => {
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      startMsRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const dur = Math.max(1, Math.round((Date.now() - startMsRef.current) / 1000));
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = typeof reader.result === 'string' ? reader.result : '';
          if (res.length > 600000) {
            setVoiceError('Nota demasiado larga. Graba un audio corto (máx. ~20s).');
            return;
          }
          setAudioBase64(res);
          setAudioDuration(dur);
        };
        reader.readAsDataURL(blob);
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setVoiceError('Para grabar una nota de voz, concede permiso de micrófono en tu navegador (en vista previa integrada puede estar bloqueado).');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'TEXT' && !textBody.trim()) return;
    if (kind === 'VOICE' && !audioBase64) return;
    setSending(true);
    try {
      await sendFlashMessage(coupleId, uid, {
        senderRole: myRole,
        recipientRole,
        kind,
        textBody: kind === 'TEXT' ? textBody : '',
        audioBase64: kind === 'VOICE' ? audioBase64 : '',
        audioDurationSec: kind === 'VOICE' ? audioDuration : 0,
        destructAfterRead,
        ttlHours,
        expiresAtMillis: Date.now() + ttlHours * 3600 * 1000,
        openedByRecipient: false,
      });
      setTextBody('');
      setAudioBase64('');
      setAudioDuration(0);
    } finally {
      setSending(false);
    }
  };

  const handleOpenMessage = async (msg: FlashMessage) => {
    setRevealedIds((prev) => ({ ...prev, [msg.id]: true }));
    if (msg.recipientRole === myRole && !msg.openedByRecipient) {
      await markFlashMessageOpened(coupleId, msg.id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-5 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[var(--as-crimson-bright)]" />
            <h3 className="font-display text-2xl font-semibold">Modo Destello</h3>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="space-y-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--as-elevated)] border border-[var(--as-border)]">
            <button
              type="button"
              onClick={() => setKind('TEXT')}
              className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                kind === 'TEXT' ? 'bg-[var(--as-crimson)] text-white' : 'text-[var(--as-muted)]'
              }`}
            >
              Texto efímero
            </button>
            <button
              type="button"
              onClick={() => setKind('VOICE')}
              className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                kind === 'VOICE' ? 'bg-[var(--as-crimson)] text-white' : 'text-[var(--as-muted)]'
              }`}
            >
              Nota de voz
            </button>
          </div>

          {kind === 'TEXT' ? (
            <textarea
              rows={2}
              maxLength={1200}
              value={textBody}
              onChange={(e) => setTextBody(e.target.value)}
              placeholder={`Mensaje secreto para ${partnerName}...`}
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
            />
          ) : (
            <div className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--as-muted)]">
                  {recording
                    ? 'Grabando audio...'
                    : audioBase64
                      ? `Audio listo (${audioDuration}s)`
                      : 'Graba una nota corta (máx. 20s)'}
                </span>
                {!recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="min-h-[38px] rounded-xl bg-[var(--as-crimson)] px-3 text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Grabar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="min-h-[38px] rounded-xl bg-[var(--as-gold)] px-3 text-xs font-semibold text-black flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Detener</span>
                  </button>
                )}
              </div>
              {voiceError && <p className="text-xs text-[var(--as-crimson-bright)]">{voiceError}</p>}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-xs text-[var(--as-muted)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={destructAfterRead}
                onChange={(e) => setDestructAfterRead(e.target.checked)}
                className="w-4 h-4 accent-[var(--as-crimson)]"
              />
              <span>Autodestruir al leer</span>
            </label>
            <select
              value={ttlHours}
              onChange={(e) => setTtlHours(Number(e.target.value))}
              className="min-h-[36px] rounded-lg border border-[var(--as-border)] bg-[var(--as-elevated)] px-2 text-xs"
            >
              <option value={1}>Expira en 1h</option>
              <option value={6}>Expira en 6h</option>
              <option value={24}>Expira en 24h</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={sending || (kind === 'TEXT' ? !textBody.trim() : !audioBase64)}
            className="w-full min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Enviando...' : 'Enviar Destello'}</span>
          </button>
        </form>

        <div className="pt-3 border-t border-[var(--as-border)] space-y-2.5">
          <p className="text-xs font-medium text-[var(--as-muted)]">Destellos activos ({visibleMessages.length})</p>
          {visibleMessages.length === 0 ? (
            <p className="text-xs text-[var(--as-subtle)]">No hay destellos activos ahora.</p>
          ) : (
            visibleMessages.map((m) => {
              const isSender = m.senderRole === myRole;
              const isRevealed = revealedIds[m.id] || isSender;
              const alreadyBurned = m.destructAfterRead && m.openedByRecipient && !revealedIds[m.id] && !isSender;
              if (alreadyBurned) return null;

              return (
                <div key={m.id} className="rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--as-muted)]">
                    <span className="text-[var(--as-gold)]">{isSender ? 'Enviado por ti' : `De ${partnerName}`}</span>
                    <button
                      onClick={() => deleteSubcollectionDoc(coupleId, 'flashMessages', m.id)}
                      aria-label="Destruir mensaje"
                      className="text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!isRevealed ? (
                    <button
                      onClick={() => handleOpenMessage(m)}
                      className="w-full min-h-[40px] rounded-lg bg-[var(--as-crimson)]/20 border border-[var(--as-crimson)]/50 text-xs font-semibold text-[var(--as-text)] flex items-center justify-center gap-2"
                    >
                      <Eye className="w-4 h-4 text-[var(--as-crimson-bright)]" />
                      <span>Toca para revelar ({m.kind === 'VOICE' ? `${m.audioDurationSec || 0}s audio` : 'texto'})</span>
                    </button>
                  ) : m.kind === 'TEXT' ? (
                    <p className="text-sm text-[var(--as-text)] leading-relaxed">{m.textBody}</p>
                  ) : m.audioBase64 ? (
                    <audio controls src={m.audioBase64} className="w-full h-9" />
                  ) : null}

                  {isRevealed && m.destructAfterRead && !isSender && (
                    <button
                      onClick={() => deleteSubcollectionDoc(coupleId, 'flashMessages', m.id)}
                      className="text-[11px] text-[var(--as-crimson-bright)] font-medium"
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
