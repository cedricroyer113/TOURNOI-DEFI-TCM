import type { Match, MatchFormat, Player } from './types';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const FORMAT_LABEL: Record<MatchFormat, string> = { timed: 'Match 1 h', tb7: 'Flash TB 7', tb10: 'Flash TB 10' };
export const FORMAT_DESC: Record<MatchFormat, string> = {
  timed: 'On joue 1 heure. Le score à la fin de l’heure compte, quel qu’il soit.',
  tb7: 'Un seul tie-break en 7 points, 2 points d’écart.',
  tb10: 'Un seul super tie-break en 10 points, 2 points d’écart.',
};

export const fmtDay = (iso: string) => capital(new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
export const fmtShort = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
export const fmtDateTime = (iso: string) => `${fmtDay(iso)} · ${fmtTime(iso)}`;

export function fmtAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'à l’instant';
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  const d = Math.floor(diff / 86400);
  if (d === 1) return 'hier';
  if (d < 7) return `il y a ${d} jours`;
  return fmtShort(iso);
}

export function fmtRelativeDay(iso: string) {
  const day = new Date(iso);
  day.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const n = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (n === 0) return 'Aujourd’hui';
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  return fmtDay(iso);
}

export const fullName = (p?: Player) => (p ? `${p.firstName} ${p.lastName}` : 'Joueur inconnu');
export const initials = (p?: Player) => (p ? `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}` : '?');

/** Score vu depuis `viewerId` (ses jeux/points en premier), ou vainqueur en premier si viewerId = 'winner'. */
export function fmtScore(m: Pick<Match, 'score' | 'playerA' | 'playerB' | 'winnerId'>, viewerId?: string) {
  if (!m.score) return '';
  const pov = viewerId === 'winner' ? m.winnerId : viewerId;
  return pov === m.playerB ? `${m.score.b}-${m.score.a}` : `${m.score.a}-${m.score.b}`;
}

export function toLocalInput(iso?: string) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 2 * 86400000);
  if (!iso) d.setHours(17, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
