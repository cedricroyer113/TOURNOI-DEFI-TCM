import { DAYS, MOMENTS, slotKey, todayKey } from './dispo';
import { cx } from './ui';

/** Grille des disponibilités (7 jours × matin / après-midi / soir). Modifiable si onToggle est fourni. */
export function DispoGrid({ slots, onToggle, highlight = [] }: { slots: string[]; onToggle?: (slot: string) => void; highlight?: string[] }) {
  const today = todayKey();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-center text-xs">
        <thead>
          <tr>
            <th className="w-16" />
            {DAYS.map(([d, short]) => (
              <th key={d} className={cx('font-semibold', d === today ? 'text-court-800' : 'text-ink-mute')}>{short}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MOMENTS.map(([m, label]) => (
            <tr key={m}>
              <th className="pr-1 text-left font-semibold text-ink-mute">{label}</th>
              {DAYS.map(([d, , long]) => {
                const k = slotKey(d, m);
                const on = slots.includes(k);
                const both = highlight.includes(k);
                const cls = cx(
                  'h-9 w-full min-w-[34px] rounded-lg font-bold',
                  both ? 'bg-ball text-court-950 ring-2 ring-court-600' : on ? 'bg-court-600 text-white' : 'bg-mist text-transparent',
                );
                return (
                  <td key={k}>
                    {onToggle ? (
                      <button type="button" aria-pressed={on} aria-label={`${long} ${label.toLowerCase()}`} onClick={() => onToggle(k)} className={cx(cls, 'active:scale-95')}>
                        {on ? '✓' : '·'}
                      </button>
                    ) : (
                      <div className={cls} aria-label={`${long} ${label.toLowerCase()} : ${on ? 'disponible' : 'pas disponible'}`} role="img">{on ? '✓' : '·'}</div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
