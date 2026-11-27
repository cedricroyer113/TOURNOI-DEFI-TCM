import type { Player } from './types';

/** Jours et moments de la semaine pour les disponibilités. */
export const DAYS = [
  ['lun', 'Lun', 'lundi'],
  ['mar', 'Mar', 'mardi'],
  ['mer', 'Mer', 'mercredi'],
  ['jeu', 'Jeu', 'jeudi'],
  ['ven', 'Ven', 'vendredi'],
  ['sam', 'Sam', 'samedi'],
  ['dim', 'Dim', 'dimanche'],
] as const;
export const MOMENTS = [
  ['matin', 'Matin'],
  ['aprem', 'Après-midi'],
  ['soir', 'Soir'],
] as const;

export const slotKey = (day: string, moment: string) => `${day}-${moment}`;

/** Clé du jour actuel (« lun »… « dim »). */
export function todayKey(d = new Date()): string {
  return DAYS[(d.getDay() + 6) % 7][0];
}

/** Libellé court d'un créneau : « mer soir ». */
export function slotLabel(slot: string): string {
  const [d, m] = slot.split('-');
  const day = DAYS.find((x) => x[0] === d)?.[1] ?? d;
  const mo = MOMENTS.find((x) => x[0] === m)?.[1] ?? m;
  return `${day} ${mo.toLowerCase()}`;
}

const order = (slot: string) => {
  const [d, m] = slot.split('-');
  return DAYS.findIndex((x) => x[0] === d) * 3 + MOMENTS.findIndex((x) => x[0] === m);
};
export const sortSlots = (slots: string[]) => [...slots].sort((a, b) => order(a) - order(b));

export const slotsOf = (p?: Player) => p?.availability?.slots ?? [];

/** Moments où le joueur est disponible aujourd'hui (ex. ["Soir"]). */
export function todayMoments(p?: Player, d = new Date()): string[] {
  const t = todayKey(d);
  return MOMENTS.filter(([m]) => slotsOf(p).includes(slotKey(t, m))).map(([, l]) => l);
}

/** Créneaux communs à deux joueurs. */
export function commonSlots(a?: Player, b?: Player): string[] {
  const sb = new Set(slotsOf(b));
  return sortSlots(slotsOf(a).filter((s) => sb.has(s)));
}
