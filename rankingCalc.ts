import type { Match, Player, Settings } from './types';
import { groupOf, inGroup, inTournament, isPlayable } from './categories';
import { fairPlay } from './fairplay';
import { lossPoints } from './rules';

export interface RankRow {
  playerId: string;
  position: number;
  points: number;
  fairPlay: number;
  played: number;
  wins: number;
  losses: number;
  /** Jeux (match 1 h) ou points (tie-break) marqués / encaissés. */
  scoredFor: number;
  scoredAgainst: number;
}

const byValidation = (a: Match, b: Match) => (a.validatedAt ?? '').localeCompare(b.validatedAt ?? '');

/**
 * Classement à partir des matchs validés, général (group absent) ou par catégorie.
 * - points : victoire / défaite + points fair-play ;
 * - échelle : le vainqueur moins bien classé prend la place du perdant ;
 * - championnat : victoires, puis différence de jeux/points.
 */
export function computeRanking(players: Player[], matches: Match[], settings: Settings, cats: string[], until?: string, group?: string): RankRow[] {
  const pool = players.filter((p) => isPlayable(p) && inTournament(p, settings));
  const byId = new Map(players.map((p) => [p.id, p]));
  const find = (id: string) => byId.get(id);
  const stats = new Map<string, RankRow>();
  pool.forEach((p) => stats.set(p.id, { playerId: p.id, position: 0, points: 0, fairPlay: 0, played: 0, wins: 0, losses: 0, scoredFor: 0, scoredAgainst: 0 }));

  const valid = matches
    .filter((m) => m.status === 'validated' && m.winnerId && m.score && (!until || (m.validatedAt ?? '') <= until))
    .sort(byValidation);

  const ladder = [...pool].sort((a, b) => a.seed - b.seed).map((p) => p.id);

  for (const m of valid) {
    for (const pid of [m.playerA, m.playerB]) {
      const row = stats.get(pid);
      if (!row) continue;
      const isA = pid === m.playerA;
      const won = m.winnerId === pid;
      const fp = fairPlay(m, pid, find, cats, settings).pts;
      row.played++;
      row.wins += won ? 1 : 0;
      row.losses += won ? 0 : 1;
      row.fairPlay += fp;
      row.points += (won ? settings.pointsWin : lossPoints(m, settings)) + fp;
      row.scoredFor += isA ? m.score!.a : m.score!.b;
      row.scoredAgainst += isA ? m.score!.b : m.score!.a;
    }
    const loserId = m.winnerId === m.playerA ? m.playerB : m.playerA;
    const wi = ladder.indexOf(m.winnerId!);
    const li = ladder.indexOf(loserId);
    if (wi > -1 && li > -1 && wi > li) {
      ladder.splice(wi, 1);
      ladder.splice(li, 0, m.winnerId!);
    }
  }

  let rows = [...stats.values()];
  if (group) rows = rows.filter((r) => inGroup(byId.get(r.playerId)!, group));
  const name = (id: string) => `${byId.get(id)?.lastName} ${byId.get(id)?.firstName}`;
  const diff = (r: RankRow) => r.scoredFor - r.scoredAgainst;

  if (settings.rankingMode === 'ladder') {
    rows.sort((x, y) => ladder.indexOf(x.playerId) - ladder.indexOf(y.playerId));
  } else if (settings.rankingMode === 'championship') {
    rows.sort((x, y) => y.wins - x.wins || diff(y) - diff(x) || name(x.playerId).localeCompare(name(y.playerId)));
  } else {
    rows.sort((x, y) => y.points - x.points || y.wins - x.wins || diff(y) - diff(x) || name(x.playerId).localeCompare(name(y.playerId)));
  }
  rows.forEach((r, i) => (r.position = i + 1));
  return rows;
}

export const weekAgo = () => new Date(Date.now() - 7 * 86400000).toISOString();

/** Position d'un joueur dans sa catégorie après chacun de ses matchs validés. */
export function rankHistory(player: Player, players: Player[], matches: Match[], settings: Settings, cats: string[]) {
  const g = groupOf(player);
  return matches
    .filter((m) => m.status === 'validated' && (m.playerA === player.id || m.playerB === player.id))
    .sort(byValidation)
    .map((m) => ({
      date: m.validatedAt!,
      position: computeRanking(players, matches, settings, cats, m.validatedAt, g).find((r) => r.playerId === player.id)?.position ?? 0,
    }));
}
