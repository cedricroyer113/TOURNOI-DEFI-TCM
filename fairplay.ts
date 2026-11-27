import type { HandicapPick, Player, Settings } from './types';
import { levelRank } from './levels';

interface MatchLike {
  playerA: string;
  playerB: string;
  handicaps: HandicapPick[];
}

/**
 * Points fair-play gagnés par `pid` dans un match (victoire ou défaite). Chaque bonus vaut pour les DEUX joueurs :
 * - écart d'au moins `ageGapMin` catégories d'âge, sauf si le plus jeune a un niveau de jeu égal ou supérieur ;
 * - écart d'au moins `levelGapMin` classements FFT (niveaux connus des deux côtés) ;
 * - genres différents ;
 * - plus, pour celui qui le relève, chaque défi de jeu ou de score.
 * Total plafonné à `fpMaxPerMatch` par match.
 */
export function fairPlay(m: MatchLike, pid: string, find: (id: string) => Player | undefined, cats: string[], s: Settings) {
  const me = find(pid);
  const opp = find(pid === m.playerA ? m.playerB : m.playerA);
  const reasons: string[] = [];
  /** Bonus annulés, pour l'expliquer au joueur. */
  const notes: string[] = [];
  let pts = 0;
  if (!me || !opp) return { pts, reasons, notes, capped: false };
  const mine = levelRank(me.level);
  const theirs = levelRank(opp.level);
  const levelsKnown = mine >= 0 && theirs >= 0;

  // Écart d'âge (pour les deux)
  const ageGap = cats.indexOf(me.category) - cats.indexOf(opp.category);
  if (s.fpYounger > 0 && Math.abs(ageGap) >= s.ageGapMin) {
    const [older, younger] = ageGap > 0 ? [me, opp] : [opp, me];
    const olderLvl = ageGap > 0 ? mine : theirs;
    const youngerLvl = ageGap > 0 ? theirs : mine;
    if (levelsKnown && youngerLvl >= olderLvl) {
      notes.push(`pas de bonus âge : ${younger.firstName} (${younger.level}) a un niveau égal ou supérieur à ${older.firstName} (${older.level})`);
    } else {
      pts += s.fpYounger;
      reasons.push(`${Math.abs(ageGap)} catégories d’âge d’écart`);
    }
  }

  // Écart de classement FFT (pour les deux)
  if (s.fpLevel > 0 && levelsKnown && Math.abs(mine - theirs) >= s.levelGapMin) {
    pts += s.fpLevel;
    reasons.push(`${Math.abs(mine - theirs)} classements d’écart (${me.level} / ${opp.level})`);
  }

  if (s.fpMixed > 0 && me.sex !== opp.sex) {
    pts += s.fpMixed;
    reasons.push('genres différents');
  }
  // Les défis flash ne rapportent pas de bonus.
  const h = m.handicaps.filter((x) => x.by === pid && s.handicaps.find((d) => d.id === x.id)?.kind !== 'flash').length;
  if (s.fpHandicap > 0 && h > 0) {
    pts += h * s.fpHandicap;
    reasons.push(h > 1 ? `${h} défis relevés` : 'défi relevé');
  }
  const capped = s.fpMaxPerMatch > 0 && pts > s.fpMaxPerMatch;
  return { pts: capped ? s.fpMaxPerMatch : pts, reasons, notes, capped };
}
