import React, { useEffect, useMemo, useState } from 'react';
import { ArchiveRestore, Check, Loader2, X } from 'lucide-react';
import {
  importSelectedFromSoloSpace,
  loadSoloSpaceForImport,
  type SoloSpaceSnapshot,
} from '../../services/coupleService';
import type { ActiveRole } from '../../types/asolas';
import { loadPairingSharePrefs } from '../../lib/pairingSharePrefs';

interface Props {
  fromCoupleId: string;
  toCoupleId: string;
  uid: string;
  myRole: ActiveRole;
  existingWishTitles: Set<string>;
  existingFantasyTitles: Set<string>;
  existingFavoriteTitles: Set<string>;
  existingAgreementTitles: Set<string>;
  onImported: (count: number) => void;
  onClose: () => void;
}

type SectionKey = 'wish' | 'fantasy' | 'fav' | 'ag';

const norm = (s: string) => s.trim().toLowerCase();

export const ImportSoloSpaceModal: React.FC<Props> = ({
  fromCoupleId,
  toCoupleId,
  uid,
  myRole,
  existingWishTitles,
  existingFantasyTitles,
  existingFavoriteTitles,
  existingAgreementTitles,
  onImported,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<SoloSpaceSnapshot>({
    wishlistItems: [],
    fantasies: [],
    favoriteFantasies: [],
    agreements: [],
  });
  const [selected, setSelected] = useState<Record<SectionKey, Set<string>>>({
    wish: new Set(),
    fantasy: new Set(),
    fav: new Set(),
    ag: new Set(),
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadSoloSpaceForImport(fromCoupleId)
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        const prefs = loadPairingSharePrefs(uid);
        setSelected({
          wish:
            prefs.mode === 'ALL' || prefs.wish
              ? new Set(
                  data.wishlistItems
                    .filter((i) => !existingWishTitles.has(norm(i.title)))
                    .map((i) => i.id)
                )
              : new Set(),
          fantasy:
            prefs.mode === 'ALL' || prefs.fantasy
              ? new Set(
                  data.fantasies
                    .filter((i) => !existingFantasyTitles.has(norm(i.title)))
                    .map((i) => i.id)
                )
              : new Set(),
          fav:
            prefs.mode === 'ALL' || prefs.fav
              ? new Set(
                  data.favoriteFantasies
                    .filter((i) => !existingFavoriteTitles.has(norm(i.title)))
                    .map((i) => i.id)
                )
              : new Set(),
          ag:
            prefs.mode === 'ALL' || prefs.ag
              ? new Set(
                  data.agreements
                    .filter((i) => !existingAgreementTitles.has(norm(i.title)))
                    .map((i) => i.id)
                )
              : new Set(),
        });
      })
      .catch(() => {
        if (active) setError('No pudimos leer tu espacio anterior. Intenta de nuevo más tarde.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    fromCoupleId,
    uid,
    existingWishTitles,
    existingFantasyTitles,
    existingFavoriteTitles,
    existingAgreementTitles,
  ]);

  const sections = useMemo(
    () => [
      {
        key: 'wish' as SectionKey,
        label: 'Lista de deseos',
        items: snapshot.wishlistItems.map((i) => ({
          id: i.id,
          title: i.title,
          meta: i.category,
          alreadyExists: existingWishTitles.has(norm(i.title)),
        })),
      },
      {
        key: 'fantasy' as SectionKey,
        label: 'Fantasías',
        items: snapshot.fantasies.map((i) => ({
          id: i.id,
          title: i.title,
          meta: i.secretMode ? `${i.mood} · Secreta` : i.mood,
          alreadyExists: existingFantasyTitles.has(norm(i.title)),
        })),
      },
      {
        key: 'fav' as SectionKey,
        label: 'Favoritas',
        items: snapshot.favoriteFantasies.map((i) => ({
          id: i.id,
          title: i.title,
          meta: i.intensity ? `${i.category} · ${i.intensity}` : i.category,
          alreadyExists: existingFavoriteTitles.has(norm(i.title)),
        })),
      },
      {
        key: 'ag' as SectionKey,
        label: 'Acuerdos y límites',
        items: snapshot.agreements.map((i) => ({
          id: i.id,
          title: i.title,
          meta: i.kind,
          alreadyExists: existingAgreementTitles.has(norm(i.title)),
        })),
      },
    ],
    [
      snapshot,
      existingWishTitles,
      existingFantasyTitles,
      existingFavoriteTitles,
      existingAgreementTitles,
    ]
  );

  const totalSelected =
    selected.wish.size + selected.fantasy.size + selected.fav.size + selected.ag.size;
  const totalAvailable = sections.reduce((sum, s) => sum + s.items.length, 0);

  const toggleItem = (key: SectionKey, id: string) => {
    setSelected((prev) => {
      const nextSet = new Set(prev[key]);
      if (nextSet.has(id)) {
        nextSet.delete(id);
      } else {
        nextSet.add(id);
      }
      return { ...prev, [key]: nextSet };
    });
  };

  const toggleSectionAll = (key: SectionKey, selectableIds: string[]) => {
    setSelected((prev) => {
      const allSelected = selectableIds.every((id) => prev[key].has(id));
      return {
        ...prev,
        [key]: allSelected ? new Set() : new Set(selectableIds),
      };
    });
  };

  const handleImport = async () => {
    if (totalSelected === 0 || importing) return;
    setImporting(true);
    setError(null);
    try {
      const count = await importSelectedFromSoloSpace({
        fromCoupleId,
        toCoupleId,
        uid,
        myRole,
        wishlistItems: snapshot.wishlistItems.filter((i) => selected.wish.has(i.id)),
        fantasies: snapshot.fantasies.filter((i) => selected.fantasy.has(i.id)),
        favoriteFantasies: snapshot.favoriteFantasies.filter((i) => selected.fav.has(i.id)),
        agreements: snapshot.agreements.filter((i) => selected.ag.has(i.id)),
      });
      onImported(count);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos importar los elementos seleccionados. Intenta de nuevo.'
      );
      setImporting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[var(--as-border)] shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <ArchiveRestore className="w-5 h-5 text-[var(--as-gold)] shrink-0" />
              <h3 className="font-display text-2xl font-semibold text-[var(--as-text)]">
                Importar de tu espacio anterior
              </h3>
            </div>
            <p className="text-xs text-[var(--as-muted)] leading-relaxed">
              Elige qué deseas traer a este espacio compartido. Tu espacio anterior seguirá intacto.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Cerrar"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--as-muted)] hover:text-[var(--as-text)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[var(--as-muted)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--as-gold)]" />
              <span>Buscando tus listas y fantasías guardadas...</span>
            </div>
          ) : totalAvailable === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--as-text)]">
                Tu espacio anterior no tiene elementos para importar.
              </p>
              <p className="text-xs text-[var(--as-muted)]">
                Tus fantasías de &ldquo;Mis privadas&rdquo; ya están disponibles automáticamente.
              </p>
            </div>
          ) : (
            sections
              .filter((s) => s.items.length > 0)
              .map((section) => {
                const selectableIds = section.items
                  .filter((i) => !i.alreadyExists)
                  .map((i) => i.id);
                const allChecked =
                  selectableIds.length > 0 && selectableIds.every((id) => selected[section.key].has(id));
                return (
                  <div key={section.key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--as-border)]/70">
                      <span className="text-xs font-semibold text-[var(--as-gold)]">
                        {section.label}{' '}
                        <span className="font-mono-num text-[var(--as-muted)] font-normal">
                          · {selected[section.key].size}/{selectableIds.length}
                        </span>
                      </span>
                      {selectableIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleSectionAll(section.key, selectableIds)}
                          className="min-h-[32px] px-2 text-xs font-medium text-[var(--as-muted)] hover:text-[var(--as-text)] whitespace-nowrap"
                        >
                          {allChecked ? 'Ninguno' : 'Marcar todos'}
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-[var(--as-border)]/50">
                      {section.items.map((item) => {
                        const checked = selected[section.key].has(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={item.alreadyExists || importing}
                            onClick={() => toggleItem(section.key, item.id)}
                            className={`w-full min-h-[46px] py-2.5 px-1 flex items-center justify-between gap-3 text-left transition-opacity ${
                              item.alreadyExists ? 'opacity-45 cursor-not-allowed' : 'hover:opacity-90'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                  item.alreadyExists
                                    ? 'border-[var(--as-border)] bg-[var(--as-elevated)]'
                                    : checked
                                      ? 'border-[var(--as-crimson)] bg-[var(--as-crimson)] text-white'
                                      : 'border-[var(--as-border)] bg-[var(--as-bg)]'
                                }`}
                              >
                                {(checked || item.alreadyExists) && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[var(--as-text)] truncate">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[var(--as-muted)]">
                                  {item.alreadyExists ? 'Ya existe en este espacio' : item.meta}
                                </p>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
          )}

          {error && (
            <p className="text-xs text-[var(--as-crimson-bright)] bg-[var(--as-crimson-deep)]/20 border border-[var(--as-crimson)]/40 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="px-5 py-4 pb-safe border-t border-[var(--as-border)] bg-[var(--as-card)] flex flex-col sm:flex-row gap-2 shrink-0">
          <button
            type="button"
            disabled={loading || importing || totalSelected === 0}
            onClick={handleImport}
            className="flex-1 min-h-[46px] rounded-xl bg-[var(--as-crimson)] hover:bg-[var(--as-crimson-deep)] text-xs font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            {importing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Importando...</span>
              </>
            ) : (
              <span>
                Importar seleccionados ({totalSelected})
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border border-[var(--as-border)] text-xs font-medium text-[var(--as-muted)] hover:text-[var(--as-text)]"
          >
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
};
