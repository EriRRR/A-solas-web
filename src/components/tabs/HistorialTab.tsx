import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import type { ActivityLog, ActiveRole, InitiatorRole, WishlistItem } from '../../types/asolas';
import { addActivityLog, deleteSubcollectionDoc, updateActivityLog } from '../../services/coupleService';

interface Props {
  coupleId: string;
  uid: string;
  myRole: ActiveRole;
  myName: string;
  partnerName: string;
  logs: ActivityLog[];
  wishlistItems: WishlistItem[];
}

const PRESET_TITLES: Array<{ title: string; category: string }> = [
  { title: 'Noche romántica', category: 'ROMANCE' },
  { title: 'Encuentro espontáneo', category: 'ROMANCE' },
  { title: 'Juego sensorial', category: 'SENSORIAL' },
  { title: 'Mañana tranquila', category: 'ROMANCE' },
  { title: 'Escapada especial', category: 'LUGARES' },
];

const PRESET_ACCESSORIES: string[] = [
  'Juguetes',
  'Esposas / ataduras',
  'Trajes / lencería',
  'Venda de ojos',
  'Aceites / velas',
  'Lubricante',
  'Dados / cartas',
  'Plumas / caricias',
];

function toDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateKeyLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString('es-419', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const HistorialTab: React.FC<Props> = ({
  coupleId,
  uid,
  myRole,
  logs,
  wishlistItems,
}) => {
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editingLog, setEditingLog] = useState<ActivityLog | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ROMANCE');
  const [rating, setRating] = useState(5);
  const [initiatedBy, setInitiatedBy] = useState<InitiatorRole>('BOTH');
  const [accessories, setAccessories] = useState<string[]>([]);
  const [customAccessory, setCustomAccessory] = useState('');
  const [notes, setNotes] = useState('');
  const [dateStr, setDateStr] = useState(() => toDateKey(Date.now()));
  const [linkedItemId, setLinkedItemId] = useState('');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [saving, setSaving] = useState(false);

  const todayKey = toDateKey(Date.now());
  const nowDate = new Date();
  const isCurrentMonth =
    cursor.getFullYear() === nowDate.getFullYear() && cursor.getMonth() === nowDate.getMonth();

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

  const stats = useMemo(() => {
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const thisMonthCount = logs.filter((l) => {
      const d = new Date(l.occurredAtMillis);
      return d.getFullYear() === y && d.getMonth() === m;
    }).length;
    const avgRating =
      logs.length > 0
        ? (logs.reduce((acc, l) => acc + (l.rating || 0), 0) / logs.length).toFixed(1)
        : '—';
    return { thisMonthCount, avgRating };
  }, [logs, cursor]);

  const availableAccessoryChips = useMemo(() => {
    const knownLower = new Set(PRESET_ACCESSORIES.map((item) => item.toLowerCase()));
    const extras = accessories.filter((item) => !knownLower.has(item.toLowerCase()));
    return [...PRESET_ACCESSORIES, ...extras];
  }, [accessories]);

  const openCreateModal = (targetDate?: string) => {
    setEditingLog(null);
    setTitle('');
    setCategory('ROMANCE');
    setRating(5);
    setInitiatedBy('BOTH');
    setAccessories([]);
    setCustomAccessory('');
    setNotes('');
    setDateStr(targetDate || selectedDay || toDateKey(Date.now()));
    setLinkedItemId('');
    setShowOptionalDetails(false);
    setShowAdd(true);
  };

  const openEditModal = (log: ActivityLog) => {
    setEditingLog(log);
    setTitle(log.title);
    setCategory(log.category || 'ROMANCE');
    setRating(log.rating || 5);
    setInitiatedBy(log.initiatedBy || 'BOTH');
    setAccessories(Array.isArray(log.accessories) ? log.accessories : []);
    setCustomAccessory('');
    setNotes(log.notes || '');
    setDateStr(toDateKey(log.occurredAtMillis));
    setLinkedItemId(log.linkedItemId || '');
    setShowOptionalDetails(Boolean(log.notes?.trim() || log.linkedItemId));
    setShowAdd(true);
  };

  const toggleAccessory = (label: string) => {
    const normalized = label.trim().toLowerCase();
    setAccessories((prev) => {
      const exists = prev.some((item) => item.toLowerCase() === normalized);
      if (exists) {
        return prev.filter((item) => item.toLowerCase() !== normalized);
      }
      if (prev.length >= 15) return prev;
      return [...prev, label.trim().slice(0, 60)];
    });
  };

  const handleAddCustomAccessory = () => {
    const trimmed = customAccessory.trim().slice(0, 60);
    if (!trimmed) return;
    setAccessories((prev) => {
      if (prev.some((item) => item.toLowerCase() === trimmed.toLowerCase()) || prev.length >= 15) {
        return prev;
      }
      return [...prev, trimmed];
    });
    setCustomAccessory('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const occurredAtMillis = new Date(y, (m || 1) - 1, d || 1, 22, 0, 0).getTime();
      if (editingLog) {
        await updateActivityLog(coupleId, editingLog.id, {
          title: title.trim().slice(0, 140),
          notes: notes.trim().slice(0, 1000),
          linkedItemId,
          category: category.slice(0, 40),
          rating: Math.max(1, Math.min(5, Math.round(rating))),
          initiatedBy,
          occurredAtMillis,
          accessories,
        });
      } else {
        await addActivityLog(coupleId, uid, {
          title,
          notes,
          linkedItemId,
          category,
          rating,
          initiatedBy,
          occurredAtMillis,
          accessories,
        });
      }
      setEditingLog(null);
      setTitle('');
      setAccessories([]);
      setCustomAccessory('');
      setNotes('');
      setLinkedItemId('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  const monthLabel = cursor.toLocaleDateString('es-419', { month: 'long', year: 'numeric' });
  const partnerRole: InitiatorRole = myRole === 'PARTNER_ONE' ? 'PARTNER_TWO' : 'PARTNER_ONE';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-semibold">Historial compartido</h2>
          <p className="text-xs text-[var(--as-muted)] font-mono-num">
            {logs.length} total · {stats.thisMonthCount} este mes · {stats.avgRating} ★ media
          </p>
        </div>
        <button
          onClick={() => openCreateModal()}
          className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3.5 py-2 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Calendar */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              aria-label="Mes anterior"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--as-elevated)] text-[var(--as-muted)]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold capitalize text-[var(--as-text)] truncate">
                {monthLabel}
              </span>
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => setCursor(new Date(nowDate.getFullYear(), nowDate.getMonth(), 1))}
                  className="px-2 py-1 rounded-lg border border-[var(--as-border)] text-[11px] font-medium text-[var(--as-gold)] hover:border-[var(--as-gold)]"
                >
                  Hoy
                </button>
              )}
            </div>
            <button
              type="button"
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
              const isToday = cell.key === todayKey;
              return (
                <button
                  type="button"
                  key={cell.key}
                  onClick={() => setSelectedDay(isSelected ? null : cell.key)}
                  aria-label={`${cell.day} ${monthLabel}${count > 0 ? `, ${count} registros` : ''}`}
                  className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs font-mono-num transition-colors border ${
                    isSelected
                      ? 'border-[var(--as-gold)] bg-[var(--as-crimson)] text-white'
                      : count > 0
                        ? 'border-[var(--as-crimson)]/50 bg-[var(--as-elevated)] text-[var(--as-text)]'
                        : isToday
                          ? 'border-[var(--as-gold)]/45 text-[var(--as-gold)] hover:bg-[var(--as-elevated)]'
                          : 'border-transparent text-[var(--as-muted)] hover:bg-[var(--as-elevated)]'
                  }`}
                >
                  <span>{cell.day}</span>
                  {count > 0 && (
                    <span className="w-3.5 h-0.5 rounded-full bg-[var(--as-gold)] mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-[var(--as-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            {selectedDay ? (
              <>
                <span className="text-[var(--as-muted)]">
                  Fecha: <strong className="text-[var(--as-text)] font-medium">{formatDateKeyLabel(selectedDay)}</strong>
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="min-h-[34px] text-[var(--as-muted)] hover:text-[var(--as-text)] font-medium"
                  >
                    Ver todos
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateModal(selectedDay)}
                    className="min-h-[34px] rounded-lg bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-3 text-xs font-semibold text-white transition-colors"
                  >
                    + Registrar este día
                  </button>
                </div>
              </>
            ) : (
              <span className="text-[11px] text-[var(--as-subtle)]">
                Toca cualquier día para filtrar o registrar un encuentro directo.
              </span>
            )}
          </div>
        </div>

        {/* Log entries */}
        <div className="lg:col-span-7">
          {displayedLogs.length === 0 ? (
            <div className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-8 text-center space-y-3">
              <p className="font-display text-xl">
                {selectedDay ? 'Sin registros en esta fecha' : 'Aún no hay encuentros registrados'}
              </p>
              <p className="text-xs text-[var(--as-muted)]">
                Guarda un encuentro en segundos con fecha, calificación y accesorios usados.
              </p>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDay || undefined)}
                className="min-h-[42px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{selectedDay ? 'Registrar este día' : 'Registrar encuentro'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3.5">
              {displayedLogs.map((log) => (
                <article
                  key={log.id}
                  className="rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--as-muted)]">
                        <span className="text-[var(--as-gold)] font-medium">{log.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {new Date(log.occurredAtMillis).toLocaleDateString('es-419')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {log.initiatedBy === 'BOTH'
                            ? 'Ambos'
                            : log.initiatedBy === myRole
                              ? 'Mi iniciativa'
                              : 'Pareja'}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[var(--as-text)] mt-1 break-words">
                        {log.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(log)}
                        aria-label="Editar registro"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-gold)]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubcollectionDoc(coupleId, 'activityLogs', log.id)}
                        aria-label="Eliminar registro"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-subtle)] hover:text-[var(--as-crimson-bright)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1" aria-label={`Calificación ${log.rating} de 5`}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= log.rating ? 'text-[var(--as-gold)] fill-current' : 'text-[var(--as-border)]'
                        }`}
                      />
                    ))}
                  </div>

                  {log.accessories && log.accessories.length > 0 && (
                    <p className="text-xs text-[var(--as-muted)] leading-relaxed break-words">
                      <span className="text-[var(--as-gold)] font-medium">Accesorios:</span>{' '}
                      {log.accessories.join(' · ')}
                    </p>
                  )}

                  {log.notes && (
                    <p className="text-xs text-[var(--as-muted)] leading-relaxed break-words">
                      {log.notes}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Simplified Modal Register */}
      {showAdd && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAdd(false);
              setEditingLog(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-5 sm:p-6 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-semibold">
                {editingLog ? 'Editar encuentro' : 'Registrar encuentro'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setEditingLog(null);
                }}
                aria-label="Cerrar"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingLog && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {PRESET_TITLES.map((preset) => {
                  const active = title === preset.title;
                  return (
                    <button
                      type="button"
                      key={preset.title}
                      onClick={() => {
                        setTitle(preset.title);
                        setCategory(preset.category);
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        active
                          ? 'border-[var(--as-gold)] bg-[var(--as-elevated)] text-[var(--as-gold)]'
                          : 'border-[var(--as-border)] bg-[var(--as-elevated)]/60 text-[var(--as-muted)] hover:text-[var(--as-text)]'
                      }`}
                    >
                      {preset.title}
                    </button>
                  );
                })}
              </div>
            )}

            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Noche de velas y música"
              className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3.5 text-sm text-[var(--as-text)] focus:outline-none focus:border-[var(--as-gold)]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 min-w-0">
                <label className="text-xs text-[var(--as-muted)]">Fecha</label>
                <input
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full min-w-0 min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-xs text-[var(--as-muted)]">Categoría</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)]"
                >
                  <option value="ROMANCE">Romance</option>
                  <option value="SENSORIAL">Sensorial</option>
                  <option value="JUEGOS">Juegos</option>
                  <option value="LUGARES">Lugares</option>
                  <option value="FANTASIAS">Fantasías</option>
                  <option value="OTRO">Otro</option>
                </select>
              </div>
            </div>

            {/* Accessories / Props Selector */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--as-text)]">
                  ¿Usaron juguetes, trajes o accesorios?
                </span>
                {accessories.length > 0 && (
                  <span className="text-[11px] text-[var(--as-gold)] font-mono-num">
                    {accessories.length} selec.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {availableAccessoryChips.map((item) => {
                  const selected = accessories.some(
                    (a) => a.toLowerCase() === item.toLowerCase()
                  );
                  return (
                    <button
                      type="button"
                      key={item}
                      onClick={() => toggleAccessory(item)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                        selected
                          ? 'border-[var(--as-gold)] bg-[var(--as-crimson)]/25 text-[var(--as-gold)]'
                          : 'border-[var(--as-border)] bg-[var(--as-elevated)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={customAccessory}
                  onChange={(e) => setCustomAccessory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomAccessory();
                    }
                  }}
                  placeholder="+ Otro accesorio (ej. hielo, antifaz...)"
                  className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] px-3 text-xs text-[var(--as-text)] placeholder:text-[var(--as-subtle)]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomAccessory}
                  disabled={!customAccessory.trim()}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] hover:border-[var(--as-gold)] text-xs font-medium text-[var(--as-text)] disabled:opacity-50 shrink-0"
                >
                  Agregar
                </button>
              </div>
            </div>

            {/* Segmented Initiator + Star Rating */}
            <div className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <span className="text-xs text-[var(--as-muted)]">Iniciativa</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { value: 'BOTH' as InitiatorRole, label: 'Ambos' },
                    { value: myRole as InitiatorRole, label: 'Mi iniciativa' },
                    { value: partnerRole, label: 'Pareja' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.value}
                      onClick={() => setInitiatedBy(opt.value)}
                      className={`min-h-[38px] rounded-xl text-xs font-medium border transition-colors ${
                        initiatedBy === opt.value
                          ? 'bg-[var(--as-crimson)] border-[var(--as-crimson)] text-white'
                          : 'border-[var(--as-border)] bg-[var(--as-elevated)] text-[var(--as-muted)] hover:text-[var(--as-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--as-muted)]">Calificación</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setRating(s)}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center"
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
            </div>

            {/* Optional details collapsible */}
            <div className="border-t border-[var(--as-border)]/70 pt-3 space-y-3">
              <button
                type="button"
                onClick={() => setShowOptionalDetails((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-[var(--as-gold)]"
              >
                <span>Notas y deseo cumplido (opcional)</span>
                {showOptionalDetails ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showOptionalDetails && (
                <div className="space-y-3">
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

                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Qué les gustó más o algún recuerdo..."
                    className="w-full rounded-xl border border-[var(--as-border)] bg-[var(--as-elevated)] p-3 text-sm text-[var(--as-text)]"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-sm font-semibold text-white disabled:opacity-60 transition-colors"
            >
              {saving ? 'Guardando...' : editingLog ? 'Guardar cambios' : 'Guardar en historial'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
