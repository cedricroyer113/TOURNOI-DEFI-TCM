import type { AppState, Match, MatchFormat, Score, Settings } from './types';
import { inTournament, isPlayable, participantsLabel } from './categories';
import { fmtDayShort, tournamentStatus } from './tournament';
import { computeRanking, type RankRow } from './rankingCalc';
import { levelRank } from './levels';

const OPEN_MATCH = ['to_schedule', 'scheduled', 'result_pending', 'disputed'];

export function activeCount(state: AppState, playerId: string) {
  const pending = state.challenges.filter((c) => c.status === 'pending' && (c.fromId === playerId || c.toId === playerId)).length;
  const matches = state.matches.filter((m) => OPEN_MATCH.includes(m.status) && (m.playerA === playerId || m.playerB === playerId)).length;
  return pending + matches;
}

/** null si le défi est possible, sinon la raison du blocage. */
export function challengeBlocker(state: AppState, ranking: RankRow[], fromId: string, toId: string, date?: string): string | null {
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
  const { maxRankGap } = state.settings;
  if (date) {
    const conflict = dailyPairConflict(state, fromId, toId, date);
    if (conflict) return conflict;
  }
  if (maxRankGap !== null) {
    const pf = ranking.find((r) => r.playerId === fromId)?.position ?? 0;
    const pt = ranking.find((r) => r.playerId === toId)?.position ?? 0;
    if (Math.abs(pf - pt) > maxRankGap) return `Écart de plus de ${maxRankGap} places`;
  }
  return null;
}

export function dailyPairConflict(state: AppState, a: string, b: string, date: string, excludeChallenge?: string, excludeMatch?: string): string | null {
  const day = (v: string) => new Date(v).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
  const pair = (x: string, y: string) => (x === a && y === b) || (x === b && y === a);
  const same = (v?: string) => !!v && day(v) === day(date);
  if (state.challenges.some(c => c.id !== excludeChallenge && c.status === 'pending' && pair(c.fromId,c.toId) && same(c.proposedDate)) ||
      state.matches.some(m => m.id !== excludeMatch && pair(m.playerA,m.playerB) && (same(m.date) || same(m.proposal?.date)))) return 'Un match est déjà prévu avec ce joueur ce jour-là';
  return null;
}

/** Refuse une date passée ou un autre match d'un des joueurs à moins de 2 h. */
export function scheduleConflict(state: AppState, match: Match, isoDate: string): string | null {
  const t = new Date(isoDate).getTime();
  if (Number.isNaN(t)) return 'Date invalide';
  if (t < Date.now() - 3600000) return 'La date est déjà passée';
  const daily = dailyPairConflict(state, match.playerA, match.playerB, isoDate, match.challengeId, match.id);
  if (daily) return daily;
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
    if (s.a === s.b) return 'Égalité : jouez un point décisif, puis indique qui l’a gagné';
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

/**
 * Qui est le plus fort des deux joueurs ? (v1.5 : les défis de jeu et de score sont pour lui seul)
 * 1) niveau FFT, s'il est renseigné pour les deux et différent ;
 * 2) sinon, le plus de points au classement général du tournoi ;
 * 3) sinon, la catégorie d'âge la plus âgée.
 * Renvoie null si on ne peut pas les départager (les joueurs choisissent alors eux-mêmes).
 */
export function strongerOf(state: AppState, a: string, b: string): { id: string; why: string } | null {
  const pa = state.players.find((p) => p.id === a);
  const pb = state.players.find((p) => p.id === b);
  if (!pa || !pb) return null;
  const la = levelRank(pa.level);
  const lb = levelRank(pb.level);
  if (la >= 0 && lb >= 0 && la !== lb) {
    const w = la > lb ? pa : pb;
    return { id: w.id, why: `niveau ${w.level} contre ${(w === pa ? pb : pa).level}` };
  }
  const rk = computeRanking(state.players, state.matches, state.settings, state.categories);
  const pts = (id: string) => rk.find((r) => r.playerId === id)?.points ?? 0;
  if (pts(a) !== pts(b)) {
    const w = pts(a) > pts(b) ? pa : pb;
    return { id: w.id, why: `mieux classé (${pts(w.id)} pts contre ${pts(w === pa ? b : a)})` };
  }
  const ca = state.categories.indexOf(pa.category);
  const cb = state.categories.indexOf(pb.category);
  if (ca >= 0 && cb >= 0 && ca !== cb) {
    const w = ca > cb ? pa : pb;
    return { id: w.id, why: `catégorie ${w.category}` };
  }
  return null;
}

/** Applique la règle : chaque défi de jeu ou de score est relevé par le plus fort. */
export function assignHandicaps<T extends { id: string; by: string }>(state: AppState, a: string, b: string, picks: T[]): T[] {
  const s = strongerOf(state, a, b);
  if (!s) return picks;
  return picks.map((x) => {
    const kind = state.settings.handicaps.find((h) => h.id === x.id)?.kind;
    return kind === 'jeu' || kind === 'score' ? { ...x, by: s.id } : x;
  });
}

/** Défaite serrée (option du tournoi) : le perdant d'un match d'1 h avec peu d'écart marque plus de points. */
export function isCloseLoss(m: Pick<Match, 'format' | 'score'>, s: Pick<Settings, 'closeLoss' | 'closeLossGap'>): boolean {
  if (!s.closeLoss || m.format !== 'timed' || !m.score) return false;
  return Math.abs(m.score.a - m.score.b) <= (s.closeLossGap ?? 2);
}
export const lossPoints = (m: Pick<Match, 'format' | 'score'>, s: Settings) => (isCloseLoss(m, s) ? s.closeLossPoints ?? 2 : s.pointsLoss);
