import { useState } from 'react';
import { MOMENTS, dayLabel, slotKey, today, tournamentDays } from './dispo';
import { addDays } from './tournament';
import type { Settings } from './types';
import { cx } from './ui';

type Dates = Record<string, string>;

/** Éditeur des disponibilités : chaque jour du tournoi × matin / après-midi / soir, avec une précision par créneau. */
export function DispoEditor({ dates, onChange, settings }: { dates: Dates; onChange: (d: Dates) => void; settings: Pick<Settings, 'tournamentStart' | 'tournamentEnd'> }) {
  const days = tournamentDays(settings);
  const [open, setOpen] = useState<string | null>(null);
  if (!days.length) return <p className="text-sm text-ink-mute">Le tournoi est terminé : pas de disponibilités à indiquer.</p>;

  const toggle = (k: string) => {
    const next = { ...dates };
    if (k in next) delete next[k];
    else next[k] = '';
    onChange(next);
  };
  const setNote = (k: string, v: string) => onChange({ ...dates, [k]: v.slice(0, 40) });
  // Recopie les créneaux de la 1re semaine sur les semaines suivantes du tournoi.
  const repeatWeek = () => {
    const next = { ...dates };
    const first = days.slice(0, 7);
    for (const d of days.slice(7)) {
      const src = first.find((f) => new Date(`${f}T12:00:00`).getDay() === new Date(`${d}T12:00:00`).getDay());
      if (!src) continue;
      for (const [m] of MOMENTS) {
        const k = slotKey(src, m);
        if (k in dates) next[slotKey(d, m)] = dates[k];
        else delete next[slotKey(d, m)];
      }
    }
    onChange(next);
  };

  return (
    <div>
      {days.length > 7 && (
        <button type="button" onClick={repeatWeek} className="mb-2 min-h-[40px] w-full rounded-xl bg-court-50 text-sm font-semibold text-court-800">
          ↻ Répéter ma 1re semaine ({dayLabel(days[0], false)} → {dayLabel(addDays(days[0], 6), false)}) sur tout le tournoi
        </button>
      )}
      <ul className="divide-y divide-court-50">
        {days.map((d) => {
          const chosen = MOMENTS.filter(([m]) => slotKey(d, m) in dates);
          const weekend = [0, 6].includes(new Date(`${d}T12:00:00`).getDay());
          return (
            <li key={d} className="py-2">
              <div className="flex items-center gap-2">
                <span className={cx('w-[84px] shrink-0 text-sm font-semibold capitalize', d === today() ? 'text-court-700' : weekend ? 'text-ink' : 'text-ink-soft')}>
                  {dayLabel(d)}
                </span>
                <div className="grid flex-1 grid-cols-3 gap-1.5">
                  {MOMENTS.map(([m, label]) => {
                    const k = slotKey(d, m);
                    const on = k in dates;
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${dayLabel(d, false)} ${label.toLowerCase()}`}
                        onClick={() => toggle(k)}
                        className={cx('min-h-[40px] rounded-lg px-1 text-xs font-semibold leading-tight', on ? 'bg-court-600 text-white' : 'bg-mist text-ink-mute')}
                      >
                        {label}
                        {on && dates[k] && <span className="block truncate text-[10px] font-normal text-court-100">{dates[k]}</span>}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-label={`Ajouter une précision pour ${dayLabel(d, false)}`}
                  disabled={!chosen.length}
                  onClick={() => setOpen(open === d ? null : d)}
                  className={cx('h-10 w-9 shrink-0 rounded-lg text-sm', chosen.length ? 'bg-court-50 text-court-800' : 'text-transparent')}
                >
                  ✎
                </button>
              </div>
              {open === d && chosen.length > 0 && (
                <div className="mt-2 space-y-1.5 rounded-xl bg-mist p-2">
                  {chosen.map(([m, label]) => (
                    <label key={m} className="flex items-center gap-2 text-sm">
                      <span className="w-20 shrink-0 font-semibold text-ink-soft">{label}</span>
                      <input
                        className="min-h-[40px] w-full rounded-lg border border-court-200 bg-white px-2 text-base outline-none focus:border-court-500"
                        maxLength={40}
                        placeholder="Ex. : après 17 h"
                        value={dates[slotKey(d, m)]}
                        onChange={(e) => setNote(slotKey(d, m), e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Affichage des disponibilités à venir d'un joueur ; les créneaux communs sont surlignés. */
export function DispoList({ dates, highlight = [], max = 21 }: { dates: Dates; highlight?: string[]; max?: number }) {
  const t = today();
  const days = [...new Set(Object.keys(dates).map((k) => k.split('|')[0]))].filter((d) => d >= t).sort().slice(0, max);
  if (!days.length) return null;
  return (
    <ul className="space-y-1">
      {days.map((d) => (
        <li key={d} className="flex items-start gap-2 text-sm">
          <span className="w-[84px] shrink-0 pt-1 font-semibold capitalize text-ink-soft">{dayLabel(d)}</span>
          <span className="flex flex-wrap gap-1">
            {MOMENTS.filter(([m]) => slotKey(d, m) in dates).map(([m, label]) => {
              const k = slotKey(d, m);
              return (
                <span key={m} className={cx('rounded-full px-2 py-1 text-xs font-semibold', highlight.includes(k) ? 'bg-ball text-court-950 ring-1 ring-court-600' : 'bg-court-50 text-court-800')}>
                  {label}{dates[k] ? ` · ${dates[k]}` : ''}
                </span>
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}
