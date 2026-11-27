import type { Player, Settings } from './types';

export const ADULT = 'Adultes';
export const GIRLS = 'Filles';
export const WOMEN = 'Femmes';
/** Classement des hommes adultes (catégorie d'âge « Adultes », genre masculin). */
export const MEN = 'Hommes';
export const YOUTH_ALL = 'Général jeunes';
export const ADULT_ALL = 'Général adultes';
export const GENERALS = [YOUTH_ALL, ADULT_ALL];

/**
 * Catégorie de classement d'un joueur :
 * garçons → leur catégorie d'âge ; hommes adultes → « Hommes » ; filles (jusqu'à 18 ans) → « Filles » ; femmes adultes → « Femmes ».
 */
export function groupOf(p: Player): string {
  if (p.sex === 'F') return p.category === ADULT ? WOMEN : GIRLS;
  return p.category === ADULT ? MEN : p.category;
}

/**
 * Un joueur apparaît dans :
 * - sa catégorie ;
 * - « Général jeunes » s'il n'est pas adulte ;
 * - « Général adultes » s'il est adulte, ou si l'admin l'a autorisé à jouer avec les adultes.
 */
export function inGroup(p: Player, g: string): boolean {
  if (g === YOUTH_ALL) return p.category !== ADULT;
  if (g === ADULT_ALL) return p.category === ADULT || !!p.adultRanking;
  return groupOf(p) === g;
}

/** Classements généraux d'un joueur. */
export const generalsOf = (p: Player) => (p.category === ADULT ? [ADULT_ALL] : p.adultRanking ? [YOUTH_ALL, ADULT_ALL] : [YOUTH_ALL]);

/** Tous les classements, dans l'ordre d'affichage. */
export const allGroups = (cats: string[]) => [...cats.filter((c) => c !== ADULT), GIRLS, YOUTH_ALL, MEN, WOMEN, ADULT_ALL];

/** Classements suivis par défaut : sa catégorie puis son ou ses classements généraux. */
export const defaultFavs = (p: Player) => [groupOf(p), ...generalsOf(p)];

/** Classements suivis par le joueur (dans son ordre), limités à ceux qui existent. */
export const favsOf = (p: Player, groups: string[]) => {
  const favs = (p.favRankings ?? defaultFavs(p)).filter((g) => groups.includes(g));
  return favs.length ? favs : groups.slice(0, 1);
};

/**
 * Le joueur fait-il partie des participants du tournoi en cours ?
 * (l'admin peut réserver un tournoi à certaines catégories et/ou à un genre).
 * Un jeune autorisé au classement adultes participe aussi à un tournoi ouvert aux adultes.
 */
export function inTournament(p: Player, s: Pick<Settings, 'openCategories' | 'openSex'>): boolean {
  const cats = s.openCategories ?? [];
  const catOk = cats.length === 0 || cats.includes(p.category) || (!!p.adultRanking && cats.includes(ADULT));
  const sexOk = !s.openSex || s.openSex === 'all' || p.sex === s.openSex;
  return catOk && sexOk;
}

/** Texte des participants, ex. « 12 ans, 14 ans · filles » ou « tout le monde ». */
export function participantsLabel(s: Pick<Settings, 'openCategories' | 'openSex'>, all: string[] = []): string {
  const cats = s.openCategories ?? [];
  const c = cats.length === 0 || (all.length > 0 && all.every((x) => cats.includes(x))) ? '' : all.filter((x) => cats.includes(x)).concat(cats.filter((x) => !all.includes(x))).join(', ');
  const g = s.openSex === 'F' ? 'filles / femmes' : s.openSex === 'M' ? 'garçons / hommes' : '';
  if (!c && !g) return 'tout le monde';
  return [c, g].filter(Boolean).join(' · ');
}

/** Compte actif : peut jouer et apparaît au classement. */
/** Joueur qui participe au tournoi : actif, inscription validée, et pas administrateur (l'admin ne joue pas). */
export const isPlayable = (p?: Player) => !!p && p.active && !p.isAdmin && !p.pending;

export const ordinal = (n: number) => `${n}${n === 1 ? 'er' : 'e'}`;
