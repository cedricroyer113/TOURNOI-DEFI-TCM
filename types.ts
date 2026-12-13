// Modèle de données. Chaque élément est stocké dans une table Supabase (colonne « data »).

export type Tab = 'home' | 'ranking' | 'challenges' | 'matches' | 'profile';
export type Screen = Tab | 'admin' | 'session' | 'messages';
export type Sex = 'F' | 'M';

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  /** Catégorie d'âge (10 ans … Adultes). Le classement des filles/femmes en est déduit. */
  category: string;
  /** Genre (F / M). */
  sex: Sex;
  avatarColor: string;
  active: boolean;
  isAdmin?: boolean;
  /** Ordre de départ, utilisé par le mode « échelle ». */
  seed: number;
  /** Jeune autorisé par l'admin à figurer aussi au classement général adultes. */
  adultRanking?: boolean;
  /** Niveau de jeu (classement FFT : NC, 40, 30/5 … 15, 5/6 …), saisi par l'admin. */
  level?: string;
  /** Classements suivis par le joueur, le premier s'ouvre en premier. Absent = valeurs par défaut. */
  favRankings?: string[];
  /** Ancien champ de la maquette : le code n'est jamais stocké (c'est le mot de passe Supabase). */
  code?: string;
  /** Adresse du compte Google relié (facultatif) : permet de se connecter avec Google. */
  google?: string;
  /** Inscription faite par le joueur, pas encore validée par l'admin. */
  pending?: boolean;
  /** Disponibilités habituelles pour jouer. */
  availability?: Availability;
  /** Recherches de match publiées par le joueur. */
  lookingFor?: LookingFor[];
  /** Réponses aux animations flash programmées : { idAnimation: 'yes' | 'no' }. */
  rsvp?: Record<string, 'yes' | 'no'>;
}

/** Animation flash programmée à l'avance (date, heure, lieu) ; les joueurs confirment leur présence. */
export interface PlannedAnimation {
  id: string;
  date: string;
  place?: string;
  note?: string;
  createdAt: string;
  cancelled?: boolean;
  /** Séance démarrée à partir de cette animation. */
  sessionId?: string;
}

/** Disponibilités datées pour le tournoi : { "2026-11-29|soir": "précision" }, plus une précision générale. */
export interface Availability {
  dates?: Record<string, string>;
  /** Ancien format (v1.2) : créneaux de la semaine « mer-soir ». */
  slots?: string[];
  note?: string;
  updatedAt?: string;
}

/** « Je cherche un match » : un joueur annonce qu'il veut jouer tel jour. */
export interface LookingFor {
  id: string;
  date: string;
  /** matin / aprem / soir, ou absent = peu importe. */
  moment?: string;
  note?: string;
  createdAt: string;
}

/**
 * Message : direct (toId) ou dans un salon (channel) :
 * 'club' = tout le club, 'staff' = entre admins, 'admins:<joueur>' = un joueur avec les admins.
 */
export interface Message {
  id: string;
  fromId: string;
  toId: string | null;
  channel: string | null;
  body: string;
  createdAt: string;
  readAt: string | null;
}

/** timed = match en 1 h (score à la fin de l'heure) ; tb7 / tb10 = match flash en tie-break. */
export type MatchFormat = 'timed' | 'tb7' | 'tb10';

/** Défi de jeu (handicap) proposé par l'admin, ex. « Une seule balle de service ». */
export interface Handicap {
  id: string;
  label: string;
  short: string;
  /**
   * jeu = contrainte de jeu (balle de service, couloirs…) ; score = départ de chaque jeu avec du retard (match 1 h, avec bonus) ;
   * flash = défi pour les matchs flash, sans bonus fair-play.
   */
  kind: 'jeu' | 'score' | 'flash';
}

/** Un défi de jeu relevé par un joueur pendant un match. */
export interface HandicapPick {
  id: string;
  by: string;
}

/** Jeux (match 1 h) ou points (tie-break) des joueurs A et B. */
export interface Score {
  a: number;
  b: number;
}

export type ChallengeStatus = 'pending' | 'accepted' | 'refused' | 'scheduled' | 'done' | 'cancelled';

export interface Challenge {
  id: string;
  fromId: string;
  toId: string;
  createdAt: string;
  status: ChallengeStatus;
  format: MatchFormat;
  handicaps: HandicapPick[];
  matchId?: string;
  message?: string;
  proposedDate?: string;
}

export type MatchStatus = 'to_schedule' | 'scheduled' | 'result_pending' | 'disputed' | 'validated';

export interface DateProposal {
  by: string;
  date: string;
  place: string;
}

export interface Match {
  id: string;
  challengeId?: string;
  playerA: string;
  playerB: string;
  format: MatchFormat;
  handicaps: HandicapPick[];
  status: MatchStatus;
  date?: string;
  place?: string;
  proposal?: DateProposal;
  /** Réservation du terrain (sur Balle Jaune ou au club) : qui l'a faite. */
  court?: { reservedBy: string; at: string };
  score?: Score;
  winnerId?: string;
  enteredBy?: string;
  /** Date de saisie du score, pour le délai de confirmation. */
  enteredAt?: string;
  disputeNote?: string;
  disputedBy?: string;
  validatedAt?: string;
  validatedBy?: 'opponent' | 'admin';
  /** Match saisi pendant une animation flash. */
  sessionId?: string;
}

export type RankingMode = 'points' | 'ladder' | 'championship';

export interface Settings {
  /** Nom du tournoi en cours (ex. « Tournoi Défi 2026 »). */
  seasonName: string;
  /** Début et fin du tournoi (AAAA-MM-JJ), en général 2 à 3 semaines. */
  tournamentStart: string;
  tournamentEnd: string;
  rankingMode: RankingMode;
  pointsWin: number;
  pointsLoss: number;
  /** Bonus fair-play : écart d'au moins `ageGapMin` catégories d'âge. */
  fpYounger: number;
  ageGapMin: number;
  /** Bonus fair-play : écart d'au moins `levelGapMin` classements FFT. */
  fpLevel: number;
  levelGapMin: number;
  /** Bonus fair-play : adversaire de genre différent. */
  fpMixed: number;
  /** Bonus fair-play : par défi de jeu relevé. */
  fpHandicap: number;
  /** Plafond de points fair-play par joueur et par match. */
  fpMaxPerMatch: number;
  /** Heures laissées à l'adversaire pour confirmer un score avant intervention de l'admin. */
  confirmHours: number;
  /** Nombre max de défis de jeu dans un match. */
  maxHandicaps: number;
  handicaps: Handicap[];
  /** Nombre max de défis/matchs en cours par joueur. */
  maxActive: number;
  /** Écart de places max entre deux joueurs (null = n'importe quel joueur). */
  maxRankGap: number | null;
  /** Délai minimum (jours) avant de redéfier le même joueur (0 = aucun). */
  rematchDelayDays: number;
  /** Catégories d'âge qui participent au tournoi en cours (absent ou vide = toutes). */
  openCategories?: string[];
  /** Genre des participants : tous, filles/femmes seulement, garçons/hommes seulement. */
  openSex?: 'all' | 'F' | 'M';
  /** Option du tournoi : défaite serrée (écart ≤ closeLossGap jeux) → closeLossPoints pts pour le perdant. */
  closeLoss?: boolean;
  /** Animations flash programmées. */
  animations?: PlannedAnimation[];
  closeLossGap?: number;
  closeLossPoints?: number;
}

export type NotifType =
  | 'challenge_received'
  | 'challenge_answered'
  | 'date_proposed'
  | 'match_confirmed'
  | 'result_to_validate'
  | 'ranking_changed'
  | 'announcement'
  | 'dispute'
  | 'account'
  | 'looking'
  | 'admin_match'
  | 'animation';

export interface Notif {
  id: string;
  userId: string;
  type: NotifType;
  title: string;
  body: string;
  date: string;
  read: boolean;
  target?: Screen;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  date: string;
  important: boolean;
}

/** Ligne de classement figée à la fin d'un tournoi. */
export interface RankSnapshotRow {
  playerId: string;
  name: string;
  position: number;
  points: number;
  fairPlay: number;
  played: number;
  wins: number;
  losses: number;
}

/** Tournoi terminé, avec la sauvegarde de tous ses classements. */
export interface ArchivedSeason {
  id: string;
  name: string;
  start?: string;
  end?: string;
  endedAt: string;
  podium: string[];
  matchCount: number;
  /** Classements sauvegardés, par nom de classement (14 ans, Filles, Général jeunes…). */
  rankings?: Record<string, RankSnapshotRow[]>;
  /** Qui participait (ex. « 12 ans, 14 ans · filles »). */
  participants?: string;
}

export interface AppState {
  version: number;
  currentUserId: string;
  /** false = écran de connexion affiché. */
  loggedIn: boolean;
  players: Player[];
  /** Catégories d'âge, de la plus jeune à la plus âgée ; « Adultes » toujours en dernier. */
  categories: string[];
  challenges: Challenge[];
  matches: Match[];
  notifications: Notif[];
  announcements: Announcement[];
  settings: Settings;
  archives: ArchivedSeason[];
  /** Animations flash (séances d'1h30 avec une partie des joueurs). */
  sessions: FlashSession[];
  /** Messages privés visibles par le joueur connecté (tous pour l'admin). */
  messages: Message[];
  /** Salons : dernier passage et sourdine, pour le joueur connecté. */
  channelReads: Record<string, { readAt: string | null; muted: boolean }>;
  pushEnabled: boolean;
}

/** Animation flash : l'animateur saisit lui-même des matchs flash à la chaîne ; ils sont officiels tout de suite. */
export interface FlashSession {
  id: string;
  name: string;
  startedAt: string;
  endedAt?: string;
  /** Durée prévue en minutes (90 par défaut). */
  durationMin: number;
  format: 'tb7' | 'tb10';
  playerIds: string[];
}
