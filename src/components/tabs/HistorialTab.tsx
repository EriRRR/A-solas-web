import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Star, Trash2, X } from 'lucide-react';
import type { ActivityLog, ActiveRole, InitiatorRole, WishlistItem } from '../../types/asolas';
import { addActivityLog, deleteSubcollectionDoc } from '../../services/coupleService';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName: string;
  partnerName: string;
  logs: ActivityLog[];
  wishlistItems: WishlistItem[];
}

function toDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const HistorialTab: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  myName,
  partnerName,
  logs,
  wishlistItems,
}) => {
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ROMANCE');
  const [rating, setRating] = useState(5);
  const [initiatedBy, setInitiatedBy] = useState<InitiatorRole>('BOTH');
  const [notes, setNotes] = useState('');
  const [dateStr, setDateStr] = useState(() => toDateKey(Date.now()));
  const [linkedItemId, setLinkedItemId] = useState('');
  const [saving, setSaving] = useState(false);

  const logsByDay = useMemo(() => {
    const map = new Map<string, ActivityLog[]>();
    logs.forEach((l) => {
      const key = toDateKey(l.occurredAtMillis);
      const list = map.get(key) || [];
      list.push(l);
      map.set(key, list);
    });
    return map;
  }, [logs]);

  const calendarDays = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Mon = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, key: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const k = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key: k });
    }
    return cells;
  }, [cursor]);

  const displayedLogs = useMemo(() => {
    const base = [...logs].sort((a, b) => b.occurredAtMillis - a.occurredAtMillis);
    if (!selectedDay) return base;
    return base.filter((l) => toDateKey(l.occurredAtMillis) === selectedDay);
  }, [logs, selectedDay]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const occurredAtMillis = new Date(y, (m || 1) - 1, d || 1, 22, 0, 0).getTime();
      await addActivityLog(coupleId, uid, {
        title,
        notes,
        linkedItemId,
        category,
        rating,
        initiatedBy,
        occurredAtMillis,
      });
      setTitle('');
      setNotes('');
      setLinkedItemId('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  const monthLabel = cursor.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Vuestro historial</h2>
          <p className="text-xs text-[var(--as-muted)] font-mono-num">{logs.length} encuentros registrados</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar</span>
        </button>
      </div>

      {/* Interactive Calendar */}
      <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            aria-label="Mes anterior"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--as-elevated)] text-[var(--as-muted)]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold capitalize text-[var(--as-text)]">{monthLabel}</span>
          <button
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            aria-label="Mes siguiente"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--as-elevated)] text-[var(--as-muted)]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-[var(--as-subtle)]">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarDays.map((cell) => {
            if (!cell.day) return <div key={cell.key} />;
            const count = logsByDay.get(cell.key)?.length || 0;
            const isSelected = selectedDay === cell.key;
            return (
              <button
                key={cell.key}
                onClick={() => setSelectedDay(isSelected ? null : cell.key)}
                className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs font-mono-num transition-colors border ${
                  isSelected
                    ? 'border-[var(--as-gold)] bg-[var(--as-crimson)] text-white'
                    : count > 0
                      ? 'border-[var(--as-crimson)]/50 bg-[var(--as-elevated)] text-[var(--as-text)]'
                      : 'border-transparent text-[var(--as-muted)] hover:bg-[var(--as-elevated)]'
                }`}
              >
                <span>{cell.day}</span>
                {count > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--as-gold)] mt-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {selectedDay && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--as-border)] text-xs">
            <span className="text-[var(--as-muted)]">Mostrando fecha: {selectedDay}</span>
            <button onClick={() => setSelectedDay(null)} className="text-[var(--as-gold)] font-medium">
              Ver todo el historial
            </button>
          </div>
        )}
      </div>

      {/* Log entries */}
      {displayedLogs.length === 0 ? (
        <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-2">
          <p className="font-display text-xl">Sin registros en esta selección</p>
          <p className="text-xs text-[var(--as-muted)]">Guarda un momento especial con vuestra valoración y notas.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {displayedLogs.map((log) => (
            <article key={log.id} className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--as-muted)]">
                    <span className="text-[var(--as-gold)] font-medium">{log.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{new Date(log.occurredAtMillis).toLocaleDateString('es-ES')}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {log.initiatedBy === 'BOTH'
                        ? 'Ambos'
                        : log.initiatedBy === myRole
                          ? myName.split(' ')[0]
                          : partnerName.split(' ')[0]}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[var(--as-text)] mt-1">{log.title}</h3>
                </div>
                <button
                  onClick={() => deleteSubcollectionDoc(coupleId, 'activityLogs', log.id)}
                  aria-label="Eliminar registro"
                  className="p-1.5 text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1" aria-label={`Puntuación ${log.rating} de 5`}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-3.5 h-3.5 ${
                      s <= log.rating ? 'text-[var(--as-gold)] fill-current' : 'text-[var(--as-border)]'
                    }`}
                  />
                ))}
              </div>

              {log.notes && <p className="text-xs text-[var(--as-muted)] leading-relaxed">{log.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {/* Modal Register */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold">Registrar encuentro</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Noche de velas y música"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)]"
            />
            {wishlistItems.length > 0 && (
              <select
                value={linkedItemId}
                onChange={(e) => {
                  setLinkedItemId(e.target.value);
                  const found = wishlistItems.find((w) => w.id === e.target.value);
                  if (found && !title) setTitle(found.title);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="">Vincular deseo cumplido (opcional)</option>
                {wishlistItems.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
              >
                <option value="ROMANCE">Romance</option>
                <option value="SENSORIAL">Sensorial</option>
                <option value="JUEGOS">Juegos</option>
                <option value="LUGARES">Lugares</option>
                <option value="FANTASIAS">Fantasías</option>
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--as-muted)]">Valoración</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setRating(s)}
                    className="p-1.5"
                    aria-label={`${s} estrellas`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        s <= rating ? 'text-[var(--as-gold)] fill-current' : 'text-[var(--as-border)]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <select
              value={initiatedBy}
              onChange={(e) => setInitiatedBy(e.target.value as InitiatorRole)}
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
            >
              <option value="BOTH">Iniciativa mutua</option>
              <option value="PARTNER_ONE">Iniciativa {myRole === 'PARTNER_ONE' ? myName : partnerName}</option>
              <option value="PARTNER_TWO">Iniciativa {myRole === 'PARTNER_TWO' ? myName : partnerName}</option>
            </select>
            <textarea
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Qué les gustó más..."
              className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] text-sm font-semibold text-white"
            >
              {saving ? 'Guardando...' : 'Guardar en historial'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
