import React from 'react';
import { Bell, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export interface DiscreetNotice {
  id: string;
  label: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface Props {
  notice: DiscreetNotice | null;
  onDismiss: () => void;
}

export const DiscreetNoticeToast: React.FC<Props> = ({ notice, onDismiss }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {notice && (
        <motion.div
          key={notice.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: prefersReducedMotion ? 0 : 8 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="fixed left-4 right-4 bottom-20 md:bottom-6 md:left-auto md:right-6 md:max-w-sm z-40 rounded-2xl border border-[var(--as-gold)]/50 bg-[var(--as-card)]/95 backdrop-blur-md px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-[var(--as-gold)] shrink-0" />
            <p className="text-xs font-medium text-[var(--as-text)] leading-snug">
              {notice.label}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {notice.onAction && (
              <button
                type="button"
                onClick={() => {
                  notice.onAction?.();
                  onDismiss();
                }}
                className="min-h-[36px] px-3 rounded-lg bg-[var(--as-elevated)] hover:border-[var(--as-gold)] border border-[var(--as-border)] text-xs font-semibold text-[var(--as-gold)] whitespace-nowrap"
              >
                {notice.actionLabel || 'Ver'}
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar aviso"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--as-muted)] hover:text-[var(--as-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
