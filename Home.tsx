import { useStore } from './store';
import { useUi } from './uiStore';
import { LookingList } from './Looking';
import { AnimationsHome } from './Animations';
import { AgendaList } from './Matches';
import { PushBanner } from './Chrome';
import { fmtAgo, fmtScore, fullName } from './format';
import { favsOf, generalsOf, groupOf, inTournament, ordinal, participantsLabel } from './categories';
import { IconAlert, IconCalendar, IconChevron, IconMegaphone, IconRackets, IconTrophy } from './Icons';
import { MatchCard } from './MatchCard';
import { fmtRange, tournamentStatus } from './tournament';
import { Avatar, Card, Empty, Evolution, SectionTitle, cx } from './ui';

export const MEDALS = ['🥇', '🥈', '🥉'];

/** Carte d'accueil de l'administrateur (il ne joue pas). */
function AdminHero() {
  const { me, state } = useStore();
  const { go } = useUi();
  const pending = state.players.filter((p) => p.pending).length;
  const disputes = state.matches.filter((m) => m.status === 'disputed').length;
  const toValidate = state.matches.filter((m) => m.status === 'result_pending').length;
  const stats: [string, number][] = [
    ['Joueurs', state.players.filter((p) => p.active && !p.isAdmin && !p.pending).length],
    ['Matchs joués', state.matches.filter((m) => m.status === 'validated').length],
    ['Scores en attente', toValidate],
    ['Litiges', disputes],
  ];
  return (
    <div className="court-pattern relative overflow-hidden rounded-3xl bg-gradient-to-br from-court-700 to-court-900 p-5 text-white shadow-lift">
      <p className="text-sm font-medium text-court-100">{state.settings.seasonName} · {tournamentStatus(state.settings).label}</p>
      <p className="font-display text-2xl font-bold">Salut {me.firstName} 👋</p>
      <p className="text-sm text-court-100">Administrateur du tournoi</p>
      <div className="mt-4 grid grid-cols-4 gap-2 border-t border-white/15 pt-3 text-center">
        {stats.map(([k, v]) => (
          <div key={k}>
            <p className="font-display text-2xl font-bold">{v}</p>
            <p className="text-[11px] uppercase leading-tight text-court-200">{k}</p>
          </div>
        ))}
      </div>
      {(pending > 0 || disputes > 0) && (
        <button onClick={() => go('admin')} className="mt-4 w-full rounded-xl bg-ball px-3 py-2.5 text-left text-sm font-bold text-court-950">
          {pending > 0 && <span className="block">👋 {pending} inscription{pending > 1 ? 's' : ''} à valider</span>}
          {disputes > 0 && <span className="block">⚠️ {disputes} litige{disputes > 1 ? 's' : ''} à trancher</span>}
        </button>
      )}
      <button onClick={() => go('admin')} className="mt-2 w-full rounded-xl bg-white/15 px-3 py-2.5 text-sm font-semibold">Espace administrateur</button>
    </div>
  );
}

export function HeroCard() {
  const { me, rankOf, prevOf, state } = useStore();
  if (me.isAdmin) return <AdminHero />;
  const group = groupOf(me);
  const row = rankOf(group).find((r) => r.playerId === me.id);
  const prev = prevOf(group).find((r) => r.playerId === me.id);
  const generals = generalsOf(me).map((g) => ({ g, pos: rankOf(g).find((r) => r.playerId === me.id)?.position }));
  const delta = row && prev ? prev.position - row.position : null;
  const pct = row?.played ? Math.round((row.wins / row.played) * 100) : 0;
  return (
    <div className="court-pattern relative overflow-hidden rounded-3xl bg-gradient-to-br from-court-700 to-court-900 p-5 text-white shadow-lift">
      <p className="text-sm font-medium text-court-100">{state.settings.seasonName} · {tournamentStatus(state.settings).label}</p>
      <p className="font-display text-2xl font-bold">Salut {me.firstName} 👋</p>
      <div className="mt-4 flex items-end gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-court-200">Classement {group}</p>
          <p className="font-display text-6xl font-extrabold leading-none">
            {row?.position ?? '–'}
            <span className="text-2xl text-ball">{row?.position === 1 ? 'er' : 'e'}</span>
          </p>
        </div>
        <div className="mb-1 flex flex-col gap-1">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-sm [&_*]:!text-white">
            <Evolution delta={delta} /> <span className="text-xs text-court-100">sur 7 j</span>
          </span>
          {generals.map(({ g, pos }) => pos && <span key={g} className="text-xs text-court-100">{ordinal(pos)} {g.replace('Général', 'général')}</span>)}
        </div>
        <div className="mb-1 ml-auto text-right">
          <p className="font-display text-3xl font-bold leading-none text-ball">{row?.points ?? 0}</p>
          <p className="text-xs font-semibold uppercase text-court-200">points</p>
          {!!row?.fairPlay && <p className="text-[11px] text-court-100">dont {row.fairPlay} fair-play</p>}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2 border-t border-white/15 pt-3 text-center">
        {[
          ['Matchs', row?.played ?? 0],
          ['Victoires', row?.wins ?? 0],
          ['Défaites', row?.losses ?? 0],
          ['% V', `${pct}%`],
        ].map(([k, v]) => (
          <div key={k}>
            <p className="font-display text-xl font-bold">{v}</p>
            <p className="text-[11px] uppercase text-court-200">{k}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Home() {
  const { state, rankOf, player, me } = useStore();
  const { go, openPlayer } = useUi();
  const id = me.id;
  const { groups } = useStore();
  // L'admin ne joue pas : on lui montre le podium général des jeunes.
  const group = me.isAdmin ? (groups.includes('Général jeunes') ? 'Général jeunes' : groups[0] ?? '') : favsOf(me, groups)[0];

  const todo = [
    ...state.challenges
      .filter((c) => c.toId === id && c.status === 'pending')
      .map((c) => ({ key: c.id, icon: IconRackets, text: `${fullName(player(c.fromId))} te défie`, go: 'challenges' as const })),
    ...state.matches
      .filter((m) => (m.playerA === id || m.playerB === id) && m.status === 'result_pending' && m.enteredBy !== id)
      .map((m) => ({ key: m.id, icon: IconAlert, text: `Score à confirmer contre ${player(m.playerA === id ? m.playerB : m.playerA)?.firstName}`, go: 'matches' as const })),
    ...state.matches
      .filter((m) => (m.playerA === id || m.playerB === id) && m.status === 'to_schedule' && (!m.proposal || m.proposal.by !== id))
      .map((m) => ({
        key: m.id + 'd',
        icon: IconCalendar,
        text: m.proposal ? `${player(m.proposal.by)?.firstName} propose une date` : `Fixe une date avec ${player(m.playerA === id ? m.playerB : m.playerA)?.firstName}`,
        go: 'matches' as const,
      })),
  ];

  const next = state.matches
    .filter((m) => (m.playerA === id || m.playerB === id) && m.status === 'scheduled' && m.date)
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];

  const latest = state.matches
    .filter((m) => m.status === 'validated')
    .sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''))
    .slice(0, 4);

  return (
    <div>
      {me.isAdmin && state.sessions.some((x) => !x.endedAt) && (
        <button onClick={() => go('session')} className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-ball p-3 text-left font-semibold text-court-950 shadow-card">
          <span className="text-xl">⚡</span>
          <span className="flex-1">Animation flash en cours : reprendre la saisie</span>
        </button>
      )}
      <HeroCard />
      <PushBanner />
      <AnimationsHome />
      {!me.isAdmin && !inTournament(me, state.settings) && (
        <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          <b>Ce tournoi est réservé : {participantsLabel(state.settings, state.categories)}.</b> Tu ne joues pas celui-ci, mais tu peux suivre les classements. Rendez-vous au prochain tournoi !
        </p>
      )}
      {tournamentStatus(state.settings).state !== 'live' && (
        <div className="mt-3 rounded-2xl bg-court-900 p-4 text-white">
          <p className="font-semibold">
            {tournamentStatus(state.settings).state === 'upcoming' ? `${state.settings.seasonName} ${tournamentStatus(state.settings).label}` : `${state.settings.seasonName} est terminé`}
          </p>
          <p className="text-sm text-court-100">{fmtRange(state.settings.tournamentStart, state.settings.tournamentEnd)} · les défis sont fermés en dehors de ces dates.</p>
        </div>
      )}

      {todo.length > 0 && (
        <>
          <SectionTitle>À faire</SectionTitle>
          <div className="space-y-2">
            {todo.map((t) => (
              <button key={t.key} onClick={() => go(t.go)} className="flex w-full items-center gap-3 rounded-2xl bg-ball-soft p-3 text-left ring-1 ring-ball/60 active:scale-[0.99]">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ball text-court-950"><t.icon size={18} /></span>
                <span className="flex-1 font-semibold text-court-950">{t.text}</span>
                <IconChevron size={18} className="text-court-700" />
              </button>
            ))}
          </div>
        </>
      )}

      {state.announcements.filter((a) => a.important).slice(0, 1).map((a) => (
        <div key={a.id} className="mt-4 flex gap-3 rounded-2xl bg-court-900 p-4 text-white">
          <IconMegaphone className="mt-0.5 shrink-0 text-ball" />
          <div>
            <p className="font-semibold">{a.title}</p>
            <p className="text-sm text-court-100">{a.body}</p>
          </div>
        </div>
      ))}

      <SectionTitle action={<button onClick={() => go('matches')} className="text-sm font-semibold text-court-700">Agenda complet</button>}>📅 Agenda du club</SectionTitle>
      <AgendaList matches={state.matches} max={4} />

      <div className="mt-4"><LookingList compact /></div>

      {!me.isAdmin && (
        <>
          <SectionTitle action={<button onClick={() => go('matches')} className="text-sm font-semibold text-court-700">Tous mes matchs</button>}>Prochain match</SectionTitle>
          {next ? <MatchCard match={next} compact /> : <Empty>Aucun match programmé. Lance un défi !</Empty>}
        </>
      )}

      <SectionTitle action={<button onClick={() => go('ranking')} className="text-sm font-semibold text-court-700">Classements</button>}>Podium {group}</SectionTitle>
      {rankOf(group).length === 0 ? <Empty>Pas encore de joueurs dans ce classement.</Empty> : <Card className="!p-2">
        {rankOf(group).slice(0, 3).map((r, i) => {
          const p = player(r.playerId);
          return (
            <button key={r.playerId} onClick={() => openPlayer(r.playerId)} className={cx('flex w-full items-center gap-3 rounded-xl p-2 text-left', r.playerId === id && 'bg-ball-soft')}>
              <span className="w-7 text-center text-2xl">{MEDALS[i]}</span>
              <Avatar player={p} size={36} />
              <span className="min-w-0 flex-1 truncate font-semibold">{fullName(p)}</span>
              <span className="font-display text-lg font-bold text-court-800">{r.points} pts</span>
            </button>
          );
        })}
      </Card>}

      <SectionTitle>Derniers résultats</SectionTitle>
      {latest.length === 0 ? <Empty>Pas encore de match terminé.</Empty> : <Card className="!p-0">
        <ul className="divide-y divide-court-50">
          {latest.map((m) => {
            const w = player(m.winnerId!);
            const l = player(m.winnerId === m.playerA ? m.playerB : m.playerA);
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <IconTrophy size={18} className="shrink-0 text-court-500" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate"><b>{fullName(w)}</b> bat {fullName(l)}</p>
                  <p className="text-xs text-ink-mute">{fmtScore(m, 'winner')} · {m.format === 'timed' ? 'match 1 h' : `flash TB ${m.format === 'tb7' ? 7 : 10}`}{m.handicaps.length ? ' · défi de jeu' : ''} · {fmtAgo(m.validatedAt!)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>}

      {state.announcements.filter((a) => !a.important).length > 0 && (
        <>
          <SectionTitle>Annonces</SectionTitle>
          <div className="space-y-2">
            {state.announcements.filter((a) => !a.important).map((a) => (
              <Card key={a.id}>
                <p className="font-semibold">{a.title}</p>
                <p className="text-sm text-ink-soft">{a.body}</p>
                <p className="mt-1 text-xs text-ink-mute">{fmtAgo(a.date)}</p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
