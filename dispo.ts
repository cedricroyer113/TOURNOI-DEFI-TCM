import type { Player, Settings } from './types';
import { addDays, toDay } from './tournament';

/**
 * Disponibilités datées : pour chaque jour du tournoi, matin / après-midi / soir,
 * avec une précision possible par créneau (ex. « après 17 h »), plus une précision générale.
 * Clé d'un créneau : « 2026-11-29|soir ».
 */
export const MOMENTS = [
  ['matin', 'Matin'],
  ['aprem', 'Après-midi'],
  ['soir', 'Soir'],
] as const;
export type Moment = (typeof MOMENTS)[number][0];

const WEEK = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

export const slotKey = (day: string, moment: string) => `${day}|${moment}`;
export const momentLabel = (m: string) => MOMENTS.find((x) => x[0] === m)?.[1] ?? m;

/** Aujourd'hui au format AAAA-MM-JJ. */
export const today = () => toDay(new Date());

/** « sam. 29 nov. », ou « aujourd'hui » / « demain ». */
export function dayLabel(day: string, relative = true): string {
  if (relative && day === today()) return 'aujourd’hui';
  if (relative && day === addDays(today(), 1)) return 'demain';
  return new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Jours encore à venir du tournoi (à partir d'aujourd'hui). */
export function tournamentDays(s: Pick<Settings, 'tournamentStart' | 'tournamentEnd'>): string[] {
  const out: string[] = [];
  let d = s.tournamentStart > today() ? s.tournamentStart : today();
  for (let i = 0; d <= s.tournamentEnd && i < 60; i++, d = addDays(d, 1)) out.push(d);
  return out;
}

/** Créneaux datés du joueur ({ clé: précision }). Les anciennes dispos « par semaine » sont converties. */
export function datesOf(p: Player | undefined, s?: Pick<Settings, 'tournamentStart' | 'tournamentEnd'>): Record<string, string> {
  const a = p?.availability;
  if (!a) return {};
  if (a.dates) return a.dates;
  const out: Record<string, string> = {};
  if (a.slots?.length && s) {
    for (const d of tournamentDays(s)) {
      const wd = WEEK[new Date(`${d}T12:00:00`).getDay()];
      for (const [m] of MOMENTS) if (a.slots.includes(`${wd}-${m}`)) out[slotKey(d, m)] = '';
    }
  }
  return out;
}

/** Moments où le joueur est dispo tel jour : [{ moment, label, note }]. */
export function momentsOn(p: Player | undefined, day: string, s?: Pick<Settings, 'tournamentStart' | 'tournamentEnd'>) {
  const dates = datesOf(p, s);
  return MOMENTS.filter(([m]) => slotKey(day, m) in dates).map(([m, label]) => ({ moment: m, label, note: dates[slotKey(day, m)] }));
}

/** Texte court : « soir (après 18 h), matin ». */
export function momentsText(list: { label: string; note: string }[]): string {
  return list.map((x) => x.label.toLowerCase() + (x.note ? ` (${x.note})` : '')).join(', ');
}

/** Créneaux à venir communs à deux joueurs, triés. */
export function commonSlots(a: Player | undefined, b: Player | undefined, s: Pick<Settings, 'tournamentStart' | 'tournamentEnd'>): string[] {
  const da = datesOf(a, s);
  const db = datesOf(b, s);
  const t = today();
  return Object.keys(da).filter((k) => k in db && k.split('|')[0] >= t).sort(sortKey);
}

const momentIdx = (m: string) => MOMENTS.findIndex((x) => x[0] === m);
export const sortKey = (x: string, y: string) => {
  const [dx, mx] = x.split('|');
  const [dy, my] = y.split('|');
  return dx === dy ? momentIdx(mx) - momentIdx(my) : dx.localeCompare(dy);
};

/** « sam. 29 nov. soir ». */
export const slotLabel = (k: string) => {
  const [d, m] = k.split('|');
  return `${dayLabel(d)} ${momentLabel(m).toLowerCase()}`;
};

/** Le joueur a-t-il indiqué au moins une dispo à venir ? */
export const hasFutureDispo = (p: Player | undefined, s: Pick<Settings, 'tournamentStart' | 'tournamentEnd'>) =>
  Object.keys(datesOf(p, s)).some((k) => k.split('|')[0] >= today());

/** Recherches de match encore valables (aujourd'hui ou plus tard). */
export const activeLooking = (p?: Player) => (p?.lookingFor ?? []).filter((l) => l.date >= today());
