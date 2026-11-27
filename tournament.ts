import type { Settings } from './types';

// Dates de tournoi au format AAAA-MM-JJ (sans heure). La fin est incluse jusqu'à minuit.
const DAY = 86400000;
export const toDay = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return toDay(d);
};
const startMs = (day: string) => new Date(`${day}T00:00:00`).getTime();
const endMs = (day: string) => new Date(`${day}T23:59:59`).getTime();

export type TournamentState = 'upcoming' | 'live' | 'ended';

export function tournamentStatus(s: Pick<Settings, 'tournamentStart' | 'tournamentEnd'>, now = Date.now()) {
  const total = Math.round((startMs(s.tournamentEnd) - startMs(s.tournamentStart)) / DAY) + 1;
  if (now < startMs(s.tournamentStart)) {
    const inDays = Math.ceil((startMs(s.tournamentStart) - now) / DAY);
    return { state: 'upcoming' as TournamentState, total, day: 0, label: `commence dans ${inDays} jour${inDays > 1 ? 's' : ''}` };
  }
  if (now > endMs(s.tournamentEnd)) return { state: 'ended' as TournamentState, total, day: total, label: 'terminé' };
  const day = Math.floor((now - startMs(s.tournamentStart)) / DAY) + 1;
  const left = total - day;
  return { state: 'live' as TournamentState, total, day, label: left === 0 ? 'dernier jour !' : `jour ${day}/${total} · encore ${left} jour${left > 1 ? 's' : ''}` };
}

export const fmtDayShort = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
export const fmtRange = (a: string, b: string) => `du ${fmtDayShort(a)} au ${fmtDayShort(b)}`;
