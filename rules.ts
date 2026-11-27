import type { AppState, Match, MatchFormat, Score } from './types';
import { inTournament, isPlayable, participantsLabel } from './categories';
import { fmtDayShort, tournamentStatus } from './tournament';
import type { RankRow } from './rankingCalc';

const OPEN_CHALLENGE = ['pending', 'accepted', 'scheduled'];
const OPEN_MATCH = ['to_schedule', 'scheduled', 'result_pending', 'disputed'];

export function activeCount(state: AppState, playerId: string) {
  const pending = state.challenges.filter((c) => c.status === 'pending' && (c.fromId === playerId || c.toId === playerId)).length;
  const matches = state.matches.filter((m) => OPEN_MATCH.includes(m.status) && (m.playerA === playerId || m.playerB === playerId)).length;
  return pending + matches;
}

/** null si le défi est possible, sinon la raison du blocage. */
export function challengeBlocker(state: AppState, ranking: RankRow[], fromId: string, toId: string): string | null {
  if (fromId === toId) return 'C’est toi !';
  if (state.players.find((p) => p.id === fromId)?.isAdmin) return 'L’administrateur ne participe pas au tournoi';
  const t = tournamentStatus(state.settings);
  if (t.state === 'upcoming') return `Le tournoi commence le ${fmtDayShort(state.settings.tournamentStart)}`;
  if (t.state === 'ended') return 'Le tournoi est terminé';
  const from = state.players.find((p) => p.id === fromId);
  const to = state.players.find((p) => p.id === toId);
  if (from && !inTournament(from, state.settings)) return `Ce tournoi est réservé : ${participantsLabel(state.settings, state.categories)}`;
  if (!isPlayable(to)) return 'Joueur indisponible';
  if (to && !inTournament(to, state.settings)) return 'Ce joueur ne participe pas à ce tournoi';
  const open = state.challenges.find(
    (c) => OPEN_CHALLENGE.includes(c.status) && ((c.fromId === fromId && c.toId === toId) || (c.fromId === toId && c.toId === fromId)),
  );
  if (open) return 'Défi déjà en cours avec ce joueur';
  const { maxActive, maxRankGap, rematchDelayDays } = state.settings;
  if (activeCount(state, fromId) >= maxActive) return `Tu as déjà ${maxActive} défis/matchs en cours`;
  if (activeCount(state, toId) >= maxActive) return 'Ce joueur a trop de défis en cours';
  if (maxRankGap !== null) {
    const pf = ranking.find((r) => r.playerId === fromId)?.position ?? 0;
    const pt = ranking.find((r) => r.playerId === toId)?.position ?? 0;
    if (Math.abs(pf - pt) > maxRankGap) return `Écart de plus de ${maxRankGap} places`;
  }
  if (rematchDelayDays > 0) {
    const limit = Date.now() - rematchDelayDays * 86400000;
    const recent = state.matches.find(
      (m) =>
        m.status === 'validated' &&
        ((m.playerA === fromId && m.playerB === toId) || (m.playerA === toId && m.playerB === fromId)) &&
        new Date(m.validatedAt ?? 0).getTime() > limit,
    );
    if (recent) return `Déjà joué il y a moins de ${rematchDelayDays} jours`;
  }
  return null;
}

/** Refuse une date passée ou un autre match d'un des joueurs à moins de 2 h. */
export function scheduleConflict(state: AppState, match: Match, isoDate: string): string | null {
  const t = new Date(isoDate).getTime();
  if (Number.isNaN(t)) return 'Date invalide';
  if (t < Date.now() - 3600000) return 'La date est déjà passée';
  for (const pid of [match.playerA, match.playerB]) {
    const clash = state.matches.find(
      (m) =>
        m.id !== match.id && m.status === 'scheduled' && m.date && (m.playerA === pid || m.playerB === pid) && Math.abs(new Date(m.date).getTime() - t) < 2 * 3600000,
    );
    if (clash) return `${state.players.find((x) => x.id === pid)?.firstName ?? 'Un joueur'} a déjà un match à ce moment-là`;
  }
  return null;
}

export const tbTarget = (f: MatchFormat) => (f === 'tb7' ? 7 : 10);

/** null si le score est possible pour ce format. */
export function scoreError(format: MatchFormat, s: Score): string | null {
  if (format === 'timed') {
    if (s.a + s.b === 0) return 'Saisis le nombre de jeux gagnés';
    if (s.a === s.b) return 'Égalité : jouez un point décisif et ajoute ce jeu au gagnant';
    return null;
  }
  const n = tbTarget(format);
  const hi = Math.max(s.a, s.b);
  const lo = Math.min(s.a, s.b);
  if (hi < n) return `Le tie-break se gagne en ${n} points`;
  if (hi - lo < 2) return 'Il faut 2 points d’écart';
  if (hi > n && hi - lo !== 2) return `Au-delà de ${n} points, l’écart doit être de 2 exactement`;
  return null;
}

export const winnerOf = (m: Pick<Match, 'playerA' | 'playerB'>, s: Score) => (s.a > s.b ? m.playerA : m.playerB);

/** Score saisi et toujours pas confirmé après le délai : l'admin doit intervenir. */
export const isOverdue = (m: Match, hours: number) =>
  m.status === 'result_pending' && !!m.enteredAt && Date.now() - new Date(m.enteredAt).getTime() > hours * 3600000;

export const confirmDeadline = (m: Match, hours: number) => new Date(new Date(m.enteredAt ?? Date.now()).getTime() + hours * 3600000).toISOString();
