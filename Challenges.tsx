import { useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { groupOf, inGroup } from './categories';
import { MOMENTS, commonSlots, dayLabel, momentsOn, momentsText, slotLabel, today, tournamentDays } from './dispo';
import { LookingButton, LookingList } from './Looking';
import { ChallengeCard, useBlocker } from './Challenge';
import { IconRackets, IconSearch } from './Icons';
import { Avatar, Empty, Segmented, SectionTitle, cx, inputCls } from './ui';

type View = 'new' | 'received' | 'sent';

export function Challenges() {
  const { state, ranking, player, groups, me } = useStore();
  const { openPlayer, openCompose } = useUi();
  const blocker = useBlocker();
  const id = me.id;
  const [view, setView] = useState<View>(() => (state.challenges.some((c) => c.toId === id && c.status === 'pending') ? 'received' : 'new'));
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('all');
  /** Filtre « dispo ce jour-là » (null = pas de filtre) et moment de la journée. */
  const [day, setDay] = useState<string | null>(null);
  const [moment, setMoment] = useState('');
  const days = tournamentDays(state.settings);

  const received = state.challenges.filter((c) => c.toId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sent = state.challenges.filter((c) => c.fromId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pendingIn = received.filter((c) => c.status === 'pending').length;
  const s = state.settings;

  const candidates = ranking.filter((r) => {
    if (r.playerId === id) return false;
    const p = player(r.playerId);
    // L'administrateur ne joue pas : il n'apparaît jamais dans la liste.
    if (!p || p.isAdmin) return false;
    if (grp !== 'all' && !inGroup(p, grp)) return false;
    if (day && !momentsOn(p, day, s).some((x) => !moment || x.moment === moment)) return false;
    return !q || `${p.firstName} ${p.lastName}`.toLowerCase().includes(q.toLowerCase());
  });

  const groupsOf = (list: typeof received) => {
    const isOpen = (st: string) => ['pending', 'accepted', 'scheduled'].includes(st);
    const open = list.filter((c) => isOpen(c.status));
    const closed = list.filter((c) => !isOpen(c.status));
    return (
      <>
        {open.length === 0 && <Empty>Aucun défi en cours.</Empty>}
        <div className="space-y-3">{open.map((c) => <ChallengeCard key={c.id} c={c} />)}</div>
        {closed.length > 0 && (
          <>
            <SectionTitle>Historique</SectionTitle>
            <div className="space-y-3 opacity-80">{closed.map((c) => <ChallengeCard key={c.id} c={c} />)}</div>
          </>
        )}
      </>
    );
  };

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Défis</h1>
      <div className="mt-3">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'new', label: 'Lancer' },
            { value: 'received', label: 'Reçus', count: pendingIn },
            { value: 'sent', label: 'Envoyés' },
          ]}
        />
      </div>

      <div className="mt-4">
        {view === 'new' && (
          <>
            <div className="relative">
              <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
              <input id="search-player" className={cx(inputCls, 'pl-10')} placeholder="Rechercher un joueur" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
              {['all', ...groups].map((c) => (
                <button key={c} onClick={() => setGrp(c)} className={cx('min-h-[34px] shrink-0 rounded-full px-3 text-xs font-semibold ring-1', grp === c ? 'bg-court-800 text-white ring-court-800' : 'bg-white text-ink-soft ring-court-200')}>
                  {c === 'all' ? 'Tous' : c}
                </button>
              ))}
            </div>
            <LookingButton />
            <LookingList />
            <div className="mt-3 rounded-2xl bg-white p-3 shadow-card">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute">🟢 Qui est dispo ?</p>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Jour de disponibilité">
                <button type="button" aria-pressed={day === null} onClick={() => setDay(null)} className={cx('min-h-[40px] shrink-0 rounded-full px-3 text-sm font-semibold ring-1', day === null ? 'bg-court-800 text-white ring-court-800' : 'bg-white text-ink-soft ring-court-200')}>
                  Tous les joueurs
                </button>
                {days.slice(0, 21).map((d) => (
                  <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)} className={cx('min-h-[40px] shrink-0 rounded-full px-3 text-sm font-semibold capitalize ring-1', day === d ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
                    {dayLabel(d)}
                  </button>
                ))}
              </div>
              {day && (
                <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Moment de la journée">
                  {([['', 'Toute la journée'], ...MOMENTS] as const).map(([m, l]) => (
                    <button key={m || 'all'} type="button" aria-pressed={moment === m} onClick={() => setMoment(m)} className={cx('min-h-[38px] rounded-lg px-1 text-xs font-semibold ring-1', moment === m ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-2 text-xs text-ink-mute">
              Tu peux défier n’importe quel joueur{s.maxRankGap !== null ? ` à ${s.maxRankGap} places max` : ''} · {s.maxActive} défis/matchs en cours max
              {s.rematchDelayDays ? ` · ${s.rematchDelayDays} j avant une revanche` : ''}
            </p>
            <ul className="mt-3 space-y-2">
              {candidates.map((r) => {
                const p = player(r.playerId)!;
                const reason = blocker(r.playerId);
                return (
                  <li key={r.playerId} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card">
                    <button onClick={() => openPlayer(r.playerId)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <Avatar player={p} size={40} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{p.firstName} {p.lastName}</span>
                        <span className="block truncate text-xs text-ink-mute">{reason ?? `${groupOf(p)} · ${r.points} pts · ${r.wins}V ${r.losses}D`}</span>
                        {momentsOn(p, day ?? today(), s).length > 0 && (
                          <span className="block truncate text-xs font-semibold text-court-700">🟢 Dispo {dayLabel(day ?? today())} : {momentsText(momentsOn(p, day ?? today(), s))}</span>
                        )}
                        {!momentsOn(p, day ?? today(), s).length && commonSlots(p, me, s).length > 0 && (
                          <span className="block truncate text-xs text-ink-soft">En commun : {commonSlots(p, me, s).slice(0, 3).map(slotLabel).join(', ')}</span>
                        )}
                      </span>
                    </button>
                    <button
                      disabled={!!reason}
                      onClick={() => openCompose(r.playerId)}
                      aria-label={`Lancer un défi à ${p.firstName}`}
                      className={cx('flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-bold', reason ? 'bg-gray-100 text-gray-400' : 'bg-ball text-court-950 active:scale-95')}
                    >
                      <IconRackets size={18} /> Défier
                    </button>
                  </li>
                );
              })}
            </ul>
            {candidates.length === 0 && <Empty>{day ? `Personne n’a indiqué être dispo ${dayLabel(day)}${moment ? ` (${MOMENTS.find((x) => x[0] === moment)?.[1].toLowerCase()})` : ''}.` : 'Aucun joueur trouvé.'}</Empty>}
          </>
        )}
        {view === 'received' && groupsOf(received)}
        {view === 'sent' && (
          <>
            {groupsOf(sent)}
          </>
        )}
      </div>
    </div>
  );
}
