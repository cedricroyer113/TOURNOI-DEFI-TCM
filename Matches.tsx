import { useState } from 'react';
import { useStore } from './store';
import type { Match } from './types';
import { fmtDay } from './format';
import { IconBack, IconChevron } from './Icons';
import { MatchCard } from './MatchCard';
import { Empty, Segmented, SectionTitle, cx } from './ui';

type View = 'upcoming' | 'calendar' | 'done';
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function Matches() {
  const { state } = useStore();
  const me = state.currentUserId;
  const mine = state.matches.filter((m) => m.playerA === me || m.playerB === me);
  const needsMe = (m: Match) =>
    (m.status === 'result_pending' && m.enteredBy !== me) || (m.status === 'to_schedule' && (!m.proposal || m.proposal.by !== me));
  const open = mine.filter((m) => m.status !== 'validated');
  const [view, setView] = useState<View>('upcoming');

  const action = open.filter(needsMe);
  const waiting = open.filter((m) => !needsMe(m) && m.status !== 'scheduled');
  const scheduled = open.filter((m) => m.status === 'scheduled').sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const done = mine.filter((m) => m.status === 'validated').sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''));

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Matchs</h1>
      <div className="mt-3">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'upcoming', label: 'À venir', count: action.length },
            { value: 'calendar', label: 'Calendrier' },
            { value: 'done', label: 'Terminés' },
          ]}
        />
      </div>

      {view === 'upcoming' && (
        <>
          {open.length === 0 && <div className="mt-4"><Empty>Aucun match en cours. Va dans « Défis » pour défier quelqu’un !</Empty></div>}
          {action.length > 0 && (
            <>
              <SectionTitle>Action requise</SectionTitle>
              <div className="space-y-3">{action.map((m) => <MatchCard key={m.id} match={m} />)}</div>
            </>
          )}
          {scheduled.length > 0 && (
            <>
              <SectionTitle>Programmés</SectionTitle>
              <div className="space-y-3">{scheduled.map((m) => <MatchCard key={m.id} match={m} />)}</div>
            </>
          )}
          {waiting.length > 0 && (
            <>
              <SectionTitle>En attente</SectionTitle>
              <div className="space-y-3">{waiting.map((m) => <MatchCard key={m.id} match={m} />)}</div>
            </>
          )}
        </>
      )}

      {view === 'calendar' && <CalendarView />}

      {view === 'done' && (
        <div className="mt-4 space-y-3">
          {done.length === 0 && <Empty>Pas encore de match terminé.</Empty>}
          {done.map((m) => <MatchCard key={m.id} match={m} />)}
        </div>
      )}
    </div>
  );
}

function CalendarView() {
  const { state } = useStore();
  const me = state.currentUserId;
  const [onlyMine, setOnlyMine] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d;
  });
  const [selected, setSelected] = useState(() => dayKey(new Date()));

  const list = state.matches.filter((m) => m.date && (m.status === 'scheduled' || m.status === 'validated') && (!onlyMine || m.playerA === me || m.playerB === me));
  const byDay = new Map<string, Match[]>();
  list.forEach((m) => {
    const k = dayKey(new Date(m.date!));
    byDay.set(k, [...(byDay.get(k) ?? []), m]);
  });

  const y = cursor.getFullYear();
  const mo = cursor.getMonth();
  const first = (new Date(y, mo, 1).getDay() + 6) % 7; // lundi = 0
  const days = new Date(y, mo + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(y, mo, i + 1))];
  const today = dayKey(new Date());
  const dayMatches = (byDay.get(selected) ?? []).sort((a, b) => a.date!.localeCompare(b.date!));
  const selDate = (() => {
    const [yy, mm, dd] = selected.split('-').map(Number);
    return new Date(yy, mm, dd);
  })();

  return (
    <div className="mt-4">
      <div className="rounded-2xl bg-white p-3 shadow-card">
        <div className="flex items-center justify-between">
          <button aria-label="Mois précédent" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-court-50" onClick={() => setCursor(new Date(y, mo - 1, 1))}>
            <IconBack size={20} />
          </button>
          <p className="font-display text-lg font-bold capitalize">{cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</p>
          <button aria-label="Mois suivant" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-court-50" onClick={() => setCursor(new Date(y, mo + 1, 1))}>
            <IconChevron size={20} />
          </button>
        </div>
        <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-ink-mute">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const k = dayKey(d);
            const ms = byDay.get(k) ?? [];
            const mineDay = ms.some((m) => m.playerA === me || m.playerB === me);
            return (
              <button
                key={i}
                onClick={() => setSelected(k)}
                className={cx(
                  'flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-semibold',
                  selected === k ? 'bg-court-700 text-white' : k === today ? 'bg-ball-soft text-court-900' : 'text-ink-soft hover:bg-court-50',
                )}
              >
                {d.getDate()}
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {ms.slice(0, 3).map((m) => (
                    <span key={m.id} className={cx('h-1.5 w-1.5 rounded-full', selected === k ? 'bg-ball' : mineDay && (m.playerA === me || m.playerB === me) ? 'bg-court-600' : 'bg-gray-300')} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <label className="mt-3 flex items-center justify-end gap-2 text-sm font-semibold text-ink-soft">
          <input type="checkbox" className="h-5 w-5 accent-court-600" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
          Seulement mes matchs
        </label>
      </div>

      <SectionTitle>{fmtDay(selDate.toISOString())}</SectionTitle>
      {dayMatches.length === 0 ? <Empty>Aucun match ce jour-là.</Empty> : <div className="space-y-3">{dayMatches.map((m) => <MatchCard key={m.id} match={m} />)}</div>}
    </div>
  );
}
