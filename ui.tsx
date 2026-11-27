import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { ChallengeStatus, MatchStatus, Player } from './types';
import { initials } from './format';
import { IconClose, IconDown, IconUp } from './Icons';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div';
  return (
    <C onClick={onClick} className={cx('block w-full rounded-2xl bg-white p-4 text-left shadow-card', onClick && 'transition active:scale-[0.99]', className)}>
      {children}
    </C>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ball';
export function Button({ variant = 'primary', className, children, full, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; full?: boolean }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-court-700 text-white hover:bg-court-800 disabled:bg-court-200 disabled:text-court-50',
    secondary: 'bg-court-50 text-court-800 ring-1 ring-court-200 hover:bg-court-100',
    ghost: 'text-court-700 hover:bg-court-50',
    danger: 'bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50',
    ball: 'bg-ball text-court-950 hover:bg-ball-dark/80 disabled:opacity-50',
  };
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed',
        styles[variant],
        full && 'w-full',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Avatar({ player, size = 40, ring }: { player?: Player; size?: number; ring?: boolean }) {
  return (
    <div
      className={cx('flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white', ring && 'ring-2 ring-white')}
      style={{ width: size, height: size, background: player?.avatarColor ?? '#94a3b8', fontSize: size * 0.4 }}
    >
      {initials(player)}
    </div>
  );
}

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'dark' }) {
  const t = {
    gray: 'bg-gray-100 text-gray-700',
    green: 'bg-court-100 text-court-800',
    yellow: 'bg-ball-soft text-[#5f6b0a]',
    red: 'bg-red-50 text-red-700',
    blue: 'bg-sky-50 text-sky-800',
    dark: 'bg-court-900 text-white',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', t)}>{children}</span>;
}

export const challengeLabel: Record<ChallengeStatus, [string, 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'dark']> = {
  pending: ['En attente', 'yellow'],
  accepted: ['Accepté', 'green'],
  refused: ['Refusé', 'red'],
  scheduled: ['Programmé', 'blue'],
  done: ['Terminé', 'dark'],
  cancelled: ['Annulé', 'gray'],
};

export const matchLabel: Record<MatchStatus, [string, 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'dark']> = {
  to_schedule: ['Date à fixer', 'yellow'],
  scheduled: ['Programmé', 'blue'],
  result_pending: ['Score à confirmer', 'yellow'],
  disputed: ['Litige', 'red'],
  validated: ['Officiel', 'dark'],
};

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="flex rounded-xl bg-court-100/70 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition',
            value === o.value ? 'bg-white text-court-900 shadow-sm' : 'text-court-700',
          )}
        >
          {o.label}
          {!!o.count && <span className="rounded-full bg-ball px-1.5 text-[11px] font-bold text-court-950">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-end justify-between">
      <h2 className="font-display text-lg font-bold uppercase tracking-wide text-court-900">{children}</h2>
      {action}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border-2 border-dashed border-court-200 p-6 text-center text-sm text-ink-mute">{children}</div>;
}

export function Evolution({ delta }: { delta: number | null }) {
  if (delta === null) return <span className="text-[11px] font-semibold text-sky-700">NEW</span>;
  if (delta === 0) return <span className="inline-block w-5 text-center text-ink-mute">–</span>;
  const up = delta > 0;
  return (
    <span className={cx('inline-flex items-center text-xs font-bold', up ? 'text-court-600' : 'text-red-600')}>
      {up ? <IconUp size={14} /> : <IconDown size={14} />}
      {Math.abs(delta)}
    </span>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div className="absolute inset-0 bg-court-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal
            className="relative max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-mist pb-[calc(env(safe-area-inset-bottom)+20px)]"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between bg-mist/95 px-5 pb-2 pt-3 backdrop-blur">
              <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-gray-300" />
              <h3 className="mt-2 font-display text-xl font-bold uppercase text-court-900">{title}</h3>
              <button onClick={onClose} aria-label="Fermer" className="mt-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink-soft shadow-sm">
                <IconClose size={18} />
              </button>
            </div>
            <div className="px-5 pt-2">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Comme Field, mais pour un groupe de boutons (un <label> autour de plusieurs boutons les mélange). */
export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-3" role="group" aria-label={label}>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-mute">{label}</span>
      {children}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-mute">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = 'w-full min-h-[46px] rounded-xl border border-court-200 bg-white px-3 text-base text-ink outline-none focus:border-court-500 focus:ring-2 focus:ring-court-200';

/** Bouton à double appui : le 1er appui demande confirmation, le 2e exécute (remplace confirm()). */
export function ConfirmButton({ onConfirm, confirmLabel = 'Confirmer ?', children, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { onConfirm: () => void; confirmLabel?: string; variant?: Variant; full?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button {...rest} variant={armed ? 'primary' : rest.variant} className={cx(rest.className, armed && '!bg-red-600 !text-white !ring-red-600')} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? confirmLabel : children}
    </Button>
  );
}
