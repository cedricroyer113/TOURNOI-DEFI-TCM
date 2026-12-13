import { useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import type { Match, PlannedAnimation } from './types';
import { fmtDay } from './format';
import { IconBack, IconChevron } from './Icons';
import { ChallengeCard } from './Challenge';
import { MatchCard } from './MatchCard';
import { AnimationCard, answersOf, upcomingAnimations } from './Animations';
import { fullName } from './format';
import { MOMENTS, momentsOn } from './dispo';
import { Empty, Segmented, SectionTitle, cx } from './ui';

type View = 'calendar' | 'done';
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function Matches() {
  const { state } = useStore();
  const me = state.currentUserId;
  const mine = state.matches.filter((m) => m.playerA === me || m.playerB === me);
  const needsMe = (m: Match) =>
    (m.status === 'result_pending' && m.enteredBy !== me) || (m.status === 'to_schedule' && (!m.proposal || m.proposal.by !== me));
  const open = mine.filter((m) => m.status !== 'validated');
  const pending = state.challenges.filter(c => c.status === 'pending' && (c.fromId === me || c.toId === me));
  // L'admin ne joue pas : il arrive directement sur l'agenda du club.
  const [view, setView] = useState<View>('calendar');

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
            { value: 'calendar', label: 'Agenda', count: action.length + pending.filter(c => c.toId === me).length },
            { value: 'done', label: 'Terminés' },
          ]}
        />
      </div>

      {view === 'calendar' && (
        <>
          {pending.length > 0 && <><SectionTitle>Défis reçus et envoyés</SectionTitle><div className="space-y-3">{pending.map(c => <ChallengeCard key={c.id} c={c} />)}</div></>}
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
  const { state, me: currentPlayer } = useStore();
  const { openCompose } = useUi();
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
  const animsByDay = new Map<string, PlannedAnimation[]>();
  (state.settings.animations ?? []).filter((x) => !x.cancelled).forEach((x) => {
    const k = dayKey(new Date(x.date));
    animsByDay.set(k, [...(animsByDay.get(k) ?? []), x]);
  });
  const dayAnims = animsByDay.get(selected) ?? [];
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
                  {(animsByDay.get(k) ?? []).length > 0 && <span className={cx('h-1.5 w-1.5 rounded-full', selected === k ? 'bg-white' : 'bg-amber-500')} />}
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
      {dayAnims.length > 0 && <div className="mb-3 space-y-3">{dayAnims.map((x) => <AnimationCard key={x.id} a={x} />)}</div>}
      {dayMatches.length === 0 && dayAnims.length === 0 ? <Empty>Rien ce jour-là.</Empty> : <div className="space-y-3">{dayMatches.map((m) => <MatchCard key={m.id} match={m} />)}</div>}

      <SectionTitle>Joueurs disponibles ce jour</SectionTitle>
      <div className="space-y-2">
        {MOMENTS.map(([moment, label]) => {
          const day = [selDate.getFullYear(), String(selDate.getMonth() + 1).padStart(2, '0'), String(selDate.getDate()).padStart(2, '0')].join('-');
          const available = state.players.filter((p) => !p.isAdmin).flatMap((p) => momentsOn(p, day, state.settings).filter((slot) => slot.moment === moment).map((slot) => ({ p, slot })));
          return <div key={moment} className="rounded-xl bg-white p-3 shadow-card">
            <p className="font-bold text-court-900">{label} · {available.length}</p>
            {available.length === 0 ? <p className="text-sm text-ink-mute">Aucune disponibilité indiquée</p> : available.map(({ p, slot }) => <div key={p.id} className="mt-2 flex items-center justify-between gap-2"><p className="min-w-0 text-sm text-court-700">{fullName(p)}{slot.note ? ' — ' + slot.note : ''}</p>{p.id !== me && !currentPlayer?.isAdmin && selDate >= new Date(new Date().setHours(0, 0, 0, 0)) && <button type="button" className="min-h-[40px] shrink-0 rounded-lg bg-court-700 px-3 text-xs font-bold text-white" onClick={() => openCompose(p.id)}>Proposer un match</button>}</div>)}
          </div>;
        })}
      </div>

      <SectionTitle>Prochains matchs {onlyMine ? '(les miens)' : 'du club'}</SectionTitle>
      <AgendaList matches={list} />
    </div>
  );
}

/** Liste des prochains matchs programmés et animations flash : jour, heure, joueurs, terrain. */
export function AgendaList({ matches, max = 30 }: { matches: Match[]; max?: number }) {
  const { player, state } = useStore();
  const me = state.currentUserId;
  const now = Date.now() - 2 * 3600000;
  const anims = upcomingAnimations(state).filter((x) => !x.sessionId);
  const items = [
    ...matches.filter((m) => m.status === 'scheduled' && m.date && new Date(m.date).getTime() >= now).map((m) => ({ kind: 'match' as const, date: m.date!, m })),
    ...anims.map((an) => ({ kind: 'anim' as const, date: an.date, an })),
  ].sort((x, y) => x.date.localeCompare(y.date)).slice(0, max);
  const next = items;
  if (!next.length) return <Empty>Rien de programmé pour l’instant.</Empty>;
  return (
    <ul className="divide-y divide-court-50 overflow-hidden rounded-2xl bg-white shadow-card">
      {next.map((it) => {
        const d = new Date(it.date);
        if (it.kind === 'anim') {
          const yes = answersOf(state, it.an).yes.length;
          const my = state.players.find((p) => p.id === me)?.rsvp?.[it.an.id];
          return (
            <li key={it.an.id} className="flex items-center gap-3 bg-court-900 px-3 py-2.5 text-white">
              <span className="w-14 shrink-0 text-center">
                <span className="block text-[11px] font-semibold uppercase text-court-200">{d.toLocaleDateString('fr-FR', { weekday: 'short' })}</span>
                <span className="block font-display text-xl font-bold leading-none">{d.getDate()}</span>
                <span className="block text-[11px] text-court-200">{d.toLocaleDateString('fr-FR', { month: 'short' })}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">⚡ Animation flash</span>
                <span className="block truncate text-xs text-court-100">{d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}{it.an.place ? ` · ${it.an.place}` : ''}</span>
                <span className="block truncate text-xs font-semibold text-ball">✅ {yes} présent{yes > 1 ? 's' : ''}{my ? ` · toi : ${my === 'yes' ? 'je viens' : 'absent'}` : ''}</span>
              </span>
            </li>
          );
        }
        const m = it.m;
        const mineM = m.playerA === me || m.playerB === me;
        return (
          <li key={m.id} className={cx('flex items-center gap-3 px-3 py-2.5', mineM && 'bg-ball-soft/60')}>
            <span className="w-14 shrink-0 text-center">
              <span className="block text-[11px] font-semibold uppercase text-ink-mute">{d.toLocaleDateString('fr-FR', { weekday: 'short' })}</span>
              <span className="block font-display text-xl font-bold leading-none text-court-900">{d.getDate()}</span>
              <span className="block text-[11px] text-ink-mute">{d.toLocaleDateString('fr-FR', { month: 'short' })}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{fullName(player(m.playerA))} – {fullName(player(m.playerB))}</span>
              <span className="block truncate text-xs text-ink-soft">
                {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}{m.place ? ` · ${m.place}` : ''}
              </span>
              <span className={cx('block truncate text-xs font-semibold', m.court ? 'text-court-700' : 'text-amber-700')}>
                🎾 {m.court ? `Terrain réservé par ${fullName(player(m.court.reservedBy)) + (player(m.court.reservedBy)?.isAdmin ? ' (Admin)' : '')}` : 'Terrain non réservé'}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
