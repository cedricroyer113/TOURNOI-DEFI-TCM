import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { errMsg, supabase } from './supabase';
import { toDay } from './tournament';
import { allGroups, groupOf, inGroup, inTournament, isPlayable, ordinal, participantsLabel } from './categories';
import { computeRanking, weekAgo, type RankRow } from './rankingCalc';
import { winnerOf, assignHandicaps, dailyPairConflict, scheduleConflict } from './rules';
import type { AppState, HandicapPick, RankSnapshotRow, Match, MatchFormat, Notif, NotifType, Player, Score, Settings, Tab, Availability } from './types';

// Données partagées : base Supabase, mise à jour en temps réel sur tous les téléphones.
const PUSH_KEY = 'tcm-push';

export type Action =
  | { type: 'SEND_CHALLENGE'; to: string; format: MatchFormat; handicaps: HandicapPick[]; message?: string; proposedDate?: string }
  | { type: 'ANSWER_CHALLENGE'; id: string; accept: boolean; actor?: string; counterDate?: string }
  | { type: 'CANCEL_CHALLENGE'; id: string }
  | { type: 'PROPOSE_DATE'; matchId: string; date: string; place: string; actor?: string }
  | { type: 'ACCEPT_PROPOSAL'; matchId: string; actor?: string }
  | { type: 'ADMIN_CREATE_MATCH'; playerA: string; playerB: string; date: string; place: string; reserved: boolean; handicaps: HandicapPick[] }
  | { type: 'ADMIN_RESCHEDULE'; matchId: string; date: string; place: string }
  | { type: 'SET_COURT'; matchId: string; reserved: boolean }
  | { type: 'ENTER_RESULT'; matchId: string; score: Score; actor?: string }
  | { type: 'CONFIRM_RESULT'; matchId: string; actor?: string }
  | { type: 'DISPUTE_RESULT'; matchId: string; note: string; actor?: string }
  | { type: 'ADMIN_SET_RESULT'; matchId: string; score: Score }
  | { type: 'ADMIN_CANCEL_MATCH'; matchId: string }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | { type: 'UPSERT_PLAYER'; player: Player }
  | { type: 'TOGGLE_PLAYER'; id: string }
  | { type: 'LOGOUT' }
  | { type: 'LINK_GOOGLE'; email: string }
  | { type: 'UNLINK_GOOGLE' }
  | { type: 'SET_FAVS'; favs: string[] }
  | { type: 'SET_AVAILABILITY'; availability: Availability }
  | { type: 'ADD_LOOKING'; date: string; moment?: string; note?: string }
  | { type: 'REMOVE_LOOKING'; id: string }
  | { type: 'START_SESSION'; format: 'tb7' | 'tb10'; playerIds: string[]; animationId?: string }
  | { type: 'SESSION_PLAYERS'; playerIds: string[] }
  | { type: 'SESSION_FORMAT'; format: 'tb7' | 'tb10' }
  | { type: 'SESSION_ADD_MATCH'; playerA: string; playerB: string; score: Score; handicaps: HandicapPick[] }
  | { type: 'SESSION_UNDO'; matchId: string }
  | { type: 'END_SESSION' }
  | { type: 'PLAN_ANIMATION'; id?: string; date: string; place?: string; note?: string }
  | { type: 'CANCEL_ANIMATION'; id: string }
  | { type: 'SET_RSVP'; id: string; answer: 'yes' | 'no' }
  | { type: 'RESET_FLASH' }
  | { type: 'RESET_TOURNAMENT' }
  | { type: 'SET_CATEGORIES'; categories: string[] }
  | { type: 'ANNOUNCE'; title: string; body: string; important: boolean }
  | { type: 'NEW_TOURNAMENT'; name: string; start: string; end: string }
  | { type: 'READ_ALL_NOTIFS' }
  | { type: 'READ_NOTIF'; id: string }
  | { type: 'SET_PUSH'; on: boolean };

/** Identifiant unique, même si plusieurs téléphones créent quelque chose au même moment. */
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const now = () => new Date().toISOString();

const nameOf = (s: AppState, id: string) => {
  const p = s.players.find((x) => x.id === id);
  return p ? `${p.firstName} ${p.lastName}` : 'Un joueur';
};

function notify(s: AppState, userId: string, type: NotifType, title: string, body: string, target?: Tab): Notif[] {
  return [{ id: uid('n'), userId, type, title, body, date: now(), read: false, target }, ...s.notifications];
}

function notifyCourtAdmins(s: AppState, m: Match): AppState {
  let next = s;
  for (const p of s.players.filter(p => p.isAdmin)) next = { ...next, notifications: notify(next, p.id, 'match_confirmed', 'Terrain à réserver', `${nameOf(s, m.playerA)} / ${nameOf(s, m.playerB)} : ${m.date ? new Date(m.date).toLocaleString('fr-FR') : ''}`, 'matches') };
  return next;
}

const other = (m: Match, id: string) => (m.playerA === id ? m.playerB : m.playerA);

/** Position de chaque joueur dans sa catégorie. */
function groupPositions(s: AppState) {
  const pos = new Map<string, number>();
  const byId = new Map(s.players.map((p) => [p.id, p]));
  for (const g of allGroups(s.categories)) {
    computeRanking(s.players, s.matches, s.settings, s.categories, undefined, g).forEach((r) => {
      const p = byId.get(r.playerId);
      if (p && groupOf(p) === g) pos.set(r.playerId, r.position);
    });
  }
  return pos;
}

/** Valide un match et prévient les joueurs dont la place change dans leur catégorie. */
function finalize(s: AppState, matchId: string, score: Score, by: 'opponent' | 'admin'): AppState {
  const before = groupPositions(s);
  const matches = s.matches.map((m) =>
    m.id === matchId
      ? { ...m, score, winnerId: winnerOf(m, score), status: 'validated' as const, validatedAt: now(), validatedBy: by, disputeNote: undefined, disputedBy: undefined }
      : m,
  );
  const m = matches.find((x) => x.id === matchId)!;
  let next: AppState = { ...s, matches, challenges: s.challenges.map((c) => (c.matchId === matchId ? { ...c, status: 'done' as const } : c)) };
  const after = groupPositions(next);
  for (const [pid, pos] of after) {
    const old = before.get(pid);
    if (old && old !== pos) {
      const p = next.players.find((x) => x.id === pid)!;
      const n = Math.abs(old - pos);
      next = {
        ...next,
        notifications: notify(next, pid, 'ranking_changed', 'Classement mis à jour',
          `Tu ${pos < old ? 'gagnes' : 'perds'} ${n} place${n > 1 ? 's' : ''} : tu es ${ordinal(pos)} en ${groupOf(p)}.`, 'ranking'),
      };
    }
  }
  for (const pid of [m.playerA, m.playerB]) {
    next = { ...next, notifications: notify(next, pid, 'match_confirmed', 'Résultat officiel', `Le score contre ${nameOf(next, other(m, pid))} est validé.`, 'matches') };
  }
  return next;
}

function reducer(s: AppState, a: Action): AppState {
  const me = s.currentUserId;
  switch (a.type) {
    case 'SEND_CHALLENGE': {
      if (a.proposedDate && dailyPairConflict(s, me, a.to, a.proposedDate)) return s;
      // Les défis de jeu et de score sont toujours relevés par le plus fort des deux joueurs.
      const c = { id: uid('c'), fromId: me, toId: a.to, createdAt: now(), status: 'pending' as const, format: a.format, handicaps: assignHandicaps(s, me, a.to, a.handicaps), message: a.message, proposedDate: a.proposedDate };
      return { ...s, challenges: [c, ...s.challenges], notifications: notify(s, a.to, 'challenge_received', 'Nouveau défi', `${nameOf(s, me)} te défie !`, 'challenges') };
    }
    case 'ANSWER_CHALLENGE': {
      const c = s.challenges.find((x) => x.id === a.id);
      if (!c || c.status !== 'pending') return s;
      const actor = a.actor ?? me;
      if (!a.accept) {
        return {
          ...s,
          challenges: s.challenges.map((x) => (x.id === a.id ? { ...x, status: 'refused' } : x)),
          notifications: notify(s, c.fromId, 'challenge_answered', 'Défi refusé', `${nameOf(s, actor)} a refusé ton défi.`, 'challenges'),
        };
      }
      if ((a.counterDate || c.proposedDate) && dailyPairConflict(s, c.fromId, c.toId, (a.counterDate || c.proposedDate)!, c.id)) return s;
      const m: Match = { id: uid('m'), challengeId: c.id, playerA: c.fromId, playerB: c.toId, format: c.format, handicaps: c.handicaps, status: c.proposedDate && !a.counterDate ? 'scheduled' : 'to_schedule', date: c.proposedDate && !a.counterDate ? c.proposedDate : undefined, place: 'TCM', proposal: a.counterDate ? { by: actor, date: a.counterDate, place: 'TCM' } : undefined };
      const next: AppState = {
        ...s,
        matches: [...s.matches, m],
        challenges: s.challenges.map((x) => (x.id === a.id ? { ...x, status: m.status === 'scheduled' ? 'scheduled' : 'accepted', matchId: m.id } : x)),
        notifications: notify(s, c.fromId, 'challenge_answered', 'Défi accepté 🎾', `${nameOf(s, actor)} a répondu à ton défi. Consulte ton agenda !`, 'matches'),
      };
      return m.status === 'scheduled' ? notifyCourtAdmins(next, m) : next;
    }
    case 'CANCEL_CHALLENGE':
      return { ...s, challenges: s.challenges.map((x) => (x.id === a.id && x.status === 'pending' ? { ...x, status: 'cancelled' } : x)) };
    case 'PROPOSE_DATE': {
      const actor = a.actor ?? me;
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m) return s;
      return {
        ...s,
        matches: s.matches.map((x) => (x.id === a.matchId ? { ...x, status: 'to_schedule', proposal: { by: actor, date: a.date, place: a.place } } : x)),
        notifications: notify(s, other(m, actor), 'date_proposed', 'Proposition de date', `${nameOf(s, actor)} propose un créneau.`, 'matches'),
      };
    }
    case 'ADMIN_CREATE_MATCH': {
      if (!s.players.find(p => p.id === me)?.isAdmin || a.playerA === a.playerB) return s;
      if (![a.playerA,a.playerB].every(id => s.players.some(p => p.id === id && !p.isAdmin && isPlayable(p) && inTournament(p,s.settings)))) return s;
      const m: Match = { id: uid('m'), playerA: a.playerA, playerB: a.playerB, format: 'timed', handicaps: a.handicaps, status: 'scheduled', date: a.date, place: a.place, court: a.reserved ? { reservedBy: me, at: new Date().toISOString() } : undefined };
      if (scheduleConflict(s,m,a.date)) return s;
      let next: AppState = { ...s, matches: [...s.matches,m] };
      for (const id of [m.playerA,m.playerB]) next = { ...next, notifications: notify(next,id,'match_confirmed','Match créé par un administrateur',new Date(a.date).toLocaleString('fr-FR') + ' · ' + a.place + (a.reserved ? ' · terrain réservé' : ' · terrain à réserver'),'matches') };
      return a.reserved ? next : notifyCourtAdmins(next,m);
    }
    case 'ADMIN_RESCHEDULE': {
      const m = s.matches.find(x => x.id === a.matchId);
      if (!s.players.find(p => p.id === me)?.isAdmin || !m || !['scheduled','to_schedule'].includes(m.status) || scheduleConflict(s,m,a.date)) return s;
      const changed = m.date !== a.date || m.place !== a.place;
      let next: AppState = { ...s, matches: s.matches.map(x => x.id === m.id ? { ...x, date: a.date, place: a.place, status: 'scheduled', proposal: undefined, court: changed ? undefined : x.court } : x), challenges: s.challenges.map(x => x.matchId === m.id ? { ...x, status: 'scheduled' } : x) };
      for (const id of [m.playerA,m.playerB]) next = { ...next, notifications: notify(next,id,'match_confirmed','Match modifié par un administrateur', new Date(a.date).toLocaleString('fr-FR') + ' · ' + a.place + (changed ? ' · terrain à réserver' : ''),'matches') };
      return changed ? notifyCourtAdmins(next, { ...m, date: a.date, place: a.place }) : next;
    }
    case 'SET_COURT': {
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m || m.status === 'validated' || (!s.players.find(p => p.id === me)?.isAdmin && m.playerA !== me && m.playerB !== me)) return s;
      const next: AppState = {
        ...s,
        matches: s.matches.map((x) => (x.id === a.matchId ? { ...x, court: a.reserved ? { reservedBy: me, at: now() } : undefined } : x)),
      };
      let result = next;
      const recipients = new Set([m.playerA, m.playerB, ...s.players.filter(p => p.isAdmin).map(p => p.id)]);
      recipients.delete(me);
      for (const id of recipients) result = { ...result, notifications: notify(result, id, 'match_confirmed', a.reserved ? '🎾 Terrain réservé' : 'Terrain à réserver', `${nameOf(s, me)} a ${a.reserved ? 'réservé' : 'retiré la réservation du'} terrain pour ${nameOf(s, m.playerA)} / ${nameOf(s, m.playerB)}.`, 'matches') };
      return result;
    }
    case 'ACCEPT_PROPOSAL': {
      const actor = a.actor ?? me;
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m?.proposal || dailyPairConflict(s, m.playerA, m.playerB, m.proposal.date, m.challengeId, m.id)) return s;
      const next: AppState = {
        ...s,
        matches: s.matches.map((x) => (x.id === a.matchId ? { ...x, status: 'scheduled', date: m.proposal!.date, place: m.proposal!.place, proposal: undefined } : x)),
        challenges: s.challenges.map((c) => (c.matchId === a.matchId ? { ...c, status: 'scheduled' } : c)),
      };
      return notifyCourtAdmins({ ...next, notifications: notify(next, other(m, actor), 'match_confirmed', 'Match confirmé ✅', `${nameOf(s, actor)} a accepté la date.`, 'matches') }, { ...m, date: m.proposal.date });
    }
    case 'ENTER_RESULT': {
      const actor = a.actor ?? me;
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m) return s;
      return {
        ...s,
        matches: s.matches.map((x) =>
          x.id === a.matchId ? { ...x, status: 'result_pending', score: a.score, winnerId: winnerOf(x, a.score), enteredBy: actor, enteredAt: now(), disputeNote: undefined, disputedBy: undefined } : x,
        ),
        notifications: notify(s, other(m, actor), 'result_to_validate', 'Résultat à valider', `${nameOf(s, actor)} a saisi le score. Confirme-le !`, 'matches'),
      };
    }
    case 'CONFIRM_RESULT': {
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m?.score || m.status !== 'result_pending') return s;
      return finalize(s, a.matchId, m.score, 'opponent');
    }
    case 'DISPUTE_RESULT': {
      const actor = a.actor ?? me;
      const m = s.matches.find((x) => x.id === a.matchId);
      if (!m) return s;
      let next: AppState = { ...s, matches: s.matches.map((x) => (x.id === a.matchId ? { ...x, status: 'disputed', disputeNote: a.note, disputedBy: actor } : x)) };
      next = { ...next, notifications: notify(next, other(m, actor), 'dispute', 'Score contesté', `${nameOf(s, actor)} conteste le score. Un admin va trancher.`, 'matches') };
      for (const admin of s.players.filter((p) => p.isAdmin)) {
        next = { ...next, notifications: notify(next, admin.id, 'dispute', 'Nouveau litige', `${nameOf(s, m.playerA)} – ${nameOf(s, m.playerB)}`, 'profile') };
      }
      return next;
    }
    case 'ADMIN_SET_RESULT':
      return finalize(s, a.matchId, a.score, 'admin');
    case 'ADMIN_CANCEL_MATCH':
      return {
        ...s,
        matches: s.matches.filter((m) => m.id !== a.matchId),
        challenges: s.challenges.map((c) => (c.matchId === a.matchId ? { ...c, status: 'cancelled', matchId: undefined } : c)),
      };
    case 'UPDATE_SETTINGS':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'UPSERT_PLAYER': {
      const exists = s.players.some((p) => p.id === a.player.id);
      return { ...s, players: exists ? s.players.map((p) => (p.id === a.player.id ? a.player : p)) : [...s.players, a.player] };
    }
    case 'TOGGLE_PLAYER':
      return { ...s, players: s.players.map((p) => (p.id === a.id ? { ...p, active: !p.active } : p)) };
    case 'LINK_GOOGLE':
      return { ...s, players: s.players.map((p) => (p.id === me ? { ...p, google: a.email } : p)) };
    case 'UNLINK_GOOGLE':
      return { ...s, players: s.players.map((p) => (p.id === me ? { ...p, google: undefined } : p)) };
    case 'START_SESSION': {
      const d = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
      const sess = { id: uid('ses'), name: `Animation flash du ${d}`, startedAt: now(), durationMin: 90, format: a.format, playerIds: a.playerIds };
      const animations = a.animationId ? (s.settings.animations ?? []).map((x) => (x.id === a.animationId ? { ...x, sessionId: sess.id } : x)) : s.settings.animations;
      return { ...s, settings: { ...s.settings, animations }, sessions: [sess, ...s.sessions.map((x) => (x.endedAt ? x : { ...x, endedAt: now() }))] };
    }
    case 'SESSION_PLAYERS':
      return { ...s, sessions: s.sessions.map((x) => (x.endedAt ? x : { ...x, playerIds: a.playerIds })) };
    case 'SESSION_FORMAT':
      return { ...s, sessions: s.sessions.map((x) => (x.endedAt ? x : { ...x, format: a.format })) };
    case 'SESSION_ADD_MATCH': {
      const sess = s.sessions.find((x) => !x.endedAt);
      if (!sess) return s;
      const m: Match = {
        id: uid('m'), playerA: a.playerA, playerB: a.playerB, format: sess.format, handicaps: a.handicaps,
        status: 'result_pending', date: now(), place: 'Animation flash', score: a.score, winnerId: winnerOf({ playerA: a.playerA, playerB: a.playerB }, a.score),
        enteredBy: me, enteredAt: now(), sessionId: sess.id,
      };
      return finalize({ ...s, matches: [...s.matches, m] }, m.id, a.score, 'admin');
    }
    case 'SESSION_UNDO':
      return { ...s, matches: s.matches.filter((m) => !(m.id === a.matchId && m.sessionId)) };
    case 'PLAN_ANIMATION': {
      const list = s.settings.animations ?? [];
      const old = a.id ? list.find((x) => x.id === a.id) : undefined;
      const item = { ...(old ?? { id: uid('an'), createdAt: now() }), date: a.date, place: a.place, note: a.note, cancelled: false };
      const animations = old ? list.map((x) => (x.id === old.id ? item : x)) : [...list, item];
      let st: AppState = { ...s, settings: { ...s.settings, animations } };
      // On prévient les joueurs du tournoi (avec demande de confirmation de présence).
      const when = new Date(a.date).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      const changed = old && old.date !== a.date;
      if (!old || changed) {
        for (const p of s.players) {
          if (!isPlayable(p) || !inTournament(p, s.settings)) continue;
          st = { ...st, notifications: notify(st, p.id, 'animation', changed ? '⚡ Animation flash déplacée' : '⚡ Animation flash', `${when}${a.place ? ` · ${a.place}` : ''}. Confirme ta présence sur l’accueil !`, 'home') };
        }
      }
      return st;
    }
    case 'CANCEL_ANIMATION': {
      const an = (s.settings.animations ?? []).find((x) => x.id === a.id);
      if (!an) return s;
      let st: AppState = { ...s, settings: { ...s.settings, animations: (s.settings.animations ?? []).map((x) => (x.id === a.id ? { ...x, cancelled: true } : x)) } };
      const when = new Date(an.date).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      for (const p of s.players) {
        if (p.rsvp?.[a.id] === 'yes') st = { ...st, notifications: notify(st, p.id, 'animation', '⚡ Animation flash annulée', `L’animation du ${when} est annulée.`, 'home') };
      }
      return st;
    }
    case 'SET_RSVP':
      return { ...s, players: s.players.map((p) => (p.id === me ? { ...p, rsvp: { ...(p.rsvp ?? {}), [a.id]: a.answer } } : p)) };
    case 'RESET_TOURNAMENT':
      // Remise à zéro du tournoi en cours, SANS sauvegarde : tous les matchs, défis et séances sont supprimés,
      // les classements repartent de 0. Joueurs, réglages et tournois sauvegardés sont conservés.
      return {
        ...s,
        matches: [],
        challenges: [],
        sessions: [],
        players: s.players.map((p) => (p.lookingFor?.length ? { ...p, lookingFor: [] } : p)),
      };
    case 'RESET_FLASH':
      // Remise à zéro : on supprime tous les matchs saisis en animation flash (et leurs points) et l'historique des séances.
      return { ...s, matches: s.matches.filter((m) => !m.sessionId), sessions: [] };
    case 'END_SESSION':
      return { ...s, sessions: s.sessions.map((x) => (x.endedAt ? x : { ...x, endedAt: now() })) };
    case 'SET_AVAILABILITY':
      return { ...s, players: s.players.map((p) => (p.id === me ? { ...p, availability: { ...a.availability, updatedAt: now() } } : p)) };
    case 'ADD_LOOKING': {
      const meP = s.players.find((p) => p.id === me);
      if (!meP) return s;
      const today = toDay(new Date());
      const item = { id: uid('l'), date: a.date, moment: a.moment, note: a.note, createdAt: now() };
      const list = [...(meP.lookingFor ?? []).filter((l) => l.date >= today), item].slice(-3);
      let st: AppState = { ...s, players: s.players.map((p) => (p.id === me ? { ...p, lookingFor: list } : p)) };
      // On prévient les joueurs du tournoi qui sont dispo ce jour-là (ou à ce moment-là).
      const when = `${a.date === today ? 'aujourd’hui' : new Date(`${a.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${a.moment ? ` (${({ matin: 'matin', aprem: 'après-midi', soir: 'soir' } as Record<string, string>)[a.moment] ?? a.moment})` : ''}`;
      for (const p of s.players) {
        if (p.id === me || !isPlayable(p) || !inTournament(p, s.settings)) continue;
        const dates = p.availability?.dates ?? {};
        const free = Object.keys(dates).some((k) => k.startsWith(`${a.date}|`) && (!a.moment || k === `${a.date}|${a.moment}`));
        if (free) st = { ...st, notifications: notify(st, p.id, 'looking', `🔎 ${meP.firstName} cherche un match`, `${meP.firstName} ${meP.lastName} veut jouer ${when}, et tu es dispo !${a.note ? ` « ${a.note} »` : ''}`, 'challenges') };
      }
      return st;
    }
    case 'REMOVE_LOOKING':
      return { ...s, players: s.players.map((p) => (p.id === me ? { ...p, lookingFor: (p.lookingFor ?? []).filter((l) => l.id !== a.id) } : p)) };
    case 'SET_FAVS':
      return { ...s, players: s.players.map((p) => (p.id === me ? { ...p, favRankings: a.favs } : p)) };
    case 'LOGOUT':
      return { ...s, loggedIn: false };
    case 'SET_CATEGORIES':
      return { ...s, categories: a.categories };
    case 'ANNOUNCE': {
      let next: AppState = { ...s, announcements: [{ id: uid('a'), title: a.title, body: a.body, date: now(), important: a.important }, ...s.announcements] };
      for (const p of s.players.filter(isPlayable)) {
        next = { ...next, notifications: notify(next, p.id, 'announcement', a.important ? '📢 ' + a.title : a.title, a.body, 'home') };
      }
      return next;
    }
    case 'NEW_TOURNAMENT': {
      // Sauvegarde de tous les classements du tournoi qui se termine, puis remise à zéro des défis et matchs.
      const rankings: Record<string, RankSnapshotRow[]> = {};
      for (const g of allGroups(s.categories)) {
        const rows = computeRanking(s.players, s.matches, s.settings, s.categories, undefined, g);
        if (rows.length) {
          rankings[g] = rows.map((r) => ({
            playerId: r.playerId, name: nameOf(s, r.playerId), position: r.position, points: r.points,
            fairPlay: r.fairPlay, played: r.played, wins: r.wins, losses: r.losses,
          }));
        }
      }
      const ranking = computeRanking(s.players, s.matches, s.settings, s.categories);
      const order = new Map(ranking.map((r) => [r.playerId, r.position]));
      const podium = (rankings['Général jeunes'] ?? rankings['Général adultes'] ?? []).slice(0, 3).map((r) => r.name);
      return {
        ...s,
        archives: [
          {
            id: uid('s'), name: s.settings.seasonName, start: s.settings.tournamentStart, end: s.settings.tournamentEnd, endedAt: now(),
            participants: participantsLabel(s.settings, s.categories),
            podium, matchCount: s.matches.filter((m) => m.status === 'validated').length, rankings,
          },
          ...s.archives,
        ],
        settings: { ...s.settings, seasonName: a.name, tournamentStart: a.start, tournamentEnd: a.end },
        matches: [],
        challenges: [],
        sessions: [],
        players: s.players.map((p) => ({ ...p, seed: order.get(p.id) ?? 999 })),
      };
    }
    case 'READ_ALL_NOTIFS':
      return { ...s, notifications: s.notifications.map((n) => (n.userId === me ? { ...n, read: true } : n)) };
    case 'READ_NOTIF':
      return { ...s, notifications: s.notifications.map((n) => (n.id === a.id ? { ...n, read: true } : n)) };
    case 'SET_PUSH':
      return { ...s, pushEnabled: a.on };
  }
}

// ---------------------------------------------------------------------------
// Synchronisation avec Supabase
// ---------------------------------------------------------------------------

/** Collections stockées dans une table chacune (une ligne = { id, data }). */
const COLLECTIONS = [
  ['challenges', 'challenges'],
  ['matches', 'matches'],
  ['notifications', 'notifications'],
  ['announcements', 'announcements'],
  ['archives', 'archives'],
  ['sessions', 'flash_sessions'],
] as const;
type CollKey = (typeof COLLECTIONS)[number][0];
/** Ces listes sont rangées de la plus récente à la plus ancienne (les matchs dans l'ordre de création). */
const NEWEST_FIRST: CollKey[] = ['challenges', 'notifications', 'announcements', 'archives', 'sessions'];

const EMPTY: AppState = {
  version: 13, currentUserId: '', loggedIn: false, players: [], categories: [], challenges: [], matches: [], notifications: [],
  announcements: [], settings: { handicaps: [] } as unknown as Settings, archives: [], sessions: [], messages: [], channelReads: {}, pushEnabled: false,
};

type Row = { id: string; data: Record<string, unknown> };
type PlayerRow = Row & { auth_user_id: string | null; is_admin: boolean; approved: boolean };

const readPush = () => {
  try { return localStorage.getItem(PUSH_KEY) === '1'; } catch { return false; }
};
const playerData = (p: Player) => {
  const { id: _id, isAdmin: _a, code: _c, pending: _p, ...rest } = p;
  return rest;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Charge toutes les données visibles par le joueur connecté.
 * null = aucun joueur relié à ce compte ; 'pending' = inscription pas encore validée par l'admin.
 */
async function fetchAll(authId: string): Promise<AppState | null | 'pending'> {
  const q = (t: string) => supabase.from(t).select('*').order('created_at', { ascending: true });
  const pl = await q('players');
  if (pl.error) throw pl.error;
  const rows = pl.data as PlayerRow[];
  const mine = rows.find((r) => r.auth_user_id === authId);
  if (!mine) return null;
  if (!mine.approved) return 'pending';
  const [cf, msg, cr, ...rest] = await Promise.all([
    supabase.from('config').select('*').eq('id', 1).single(),
    supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(2000),
    supabase.from('channel_reads').select('*'),
    ...COLLECTIONS.map(([, t]) => q(t)),
  ]);
  for (const r of [cf, msg, cr, ...rest]) if (r.error) throw r.error;
  const st: AppState = {
    ...EMPTY,
    loggedIn: true,
    currentUserId: mine.id,
    players: rows.map((r) => ({ ...(r.data as unknown as Player), id: r.id, isAdmin: r.is_admin, pending: !r.approved })),
    settings: cf.data!.settings as Settings,
    categories: cf.data!.categories as string[],
    pushEnabled: readPush(),
    messages: (msg.data as { id: string; from_id: string; to_id: string | null; channel: string | null; body: string; created_at: string; read_at: string | null }[])
      .map((m) => ({ id: m.id, fromId: m.from_id, toId: m.to_id, channel: m.channel ?? null, body: m.body, createdAt: m.created_at, readAt: m.read_at }))
      .reverse(),
    channelReads: Object.fromEntries(
      (cr.data as { channel: string; read_at: string | null; muted: boolean }[]).map((x) => [x.channel, { readAt: x.read_at, muted: x.muted }]),
    ),
  };
  COLLECTIONS.forEach(([k], i) => {
    const list = (rest[i].data as Row[]).map((r) => ({ ...r.data, id: r.id }));
    (st as unknown as Record<string, unknown[]>)[k] = NEWEST_FIRST.includes(k) ? list.reverse() : list;
  });
  return st;
}

/** Envoie à la base uniquement ce qui a changé entre deux états. */
async function push(prev: AppState, next: AppState) {
  const ops: PromiseLike<{ error: unknown }>[] = [];
  const before = new Map(prev.players.map((p) => [p.id, p]));
  for (const p of next.players) {
    const o = before.get(p.id);
    if (o && !same(o, p)) ops.push(supabase.from('players').update({ data: playerData(p), is_admin: !!p.isAdmin }).eq('id', p.id));
  }
  if (!same(prev.settings, next.settings) || !same(prev.categories, next.categories)) {
    ops.push(supabase.from('config').update({ settings: next.settings, categories: next.categories }).eq('id', 1));
  }
  for (const [k, table] of COLLECTIONS) {
    const a = prev[k] as unknown as { id: string }[];
    const b = next[k] as unknown as { id: string }[];
    const old = new Map(a.map((x) => [x.id, x]));
    const keep = new Set(b.map((x) => x.id));
    // On insère dans l'ordre de création pour garder le bon classement chronologique.
    const added = b.filter((x) => !old.has(x.id));
    if (added.length) {
      const ordered = NEWEST_FIRST.includes(k) ? [...added].reverse() : added;
      ops.push(supabase.from(table).insert(ordered.map((x) => ({ id: x.id, data: x }))));
    }
    for (const x of b) {
      const o = old.get(x.id);
      if (o && !same(o, x)) ops.push(supabase.from(table).update({ data: x }).eq('id', x.id));
    }
    const removed = a.filter((x) => !keep.has(x.id)).map((x) => x.id);
    if (removed.length) ops.push(supabase.from(table).delete().in('id', removed));
  }
  const res = await Promise.all(ops);
  const bad = res.find((r) => r.error);
  if (bad) throw bad.error;
}

export type Status = 'loading' | 'signedOut' | 'pending' | 'ready';

interface Ctx {
  state: AppState;
  dispatch: (a: Action) => void;
  me: Player;
  /** Classement général. */
  ranking: RankRow[];
  /** Catégories de classement qui ont au moins un joueur. */
  groups: string[];
  /** Classement d'une catégorie (ou général si absent), actuel ou d'il y a 7 jours. */
  rankOf: (group?: string) => RankRow[];
  prevOf: (group?: string) => RankRow[];
  player: (id: string) => Player | undefined;
  /** État de la connexion. */
  status: Status;
  /** Message à afficher sur l'écran de connexion (ex. compte Google non relié). */
  authMessage: string | null;
  setAuthMessage: (m: string | null) => void;
  /** Dernière erreur d'enregistrement. */
  syncError: string | null;
  clearSyncError: () => void;
  /** Recharge tout depuis la base. */
  refresh: () => void;
  /** Messagerie. */
  /** Envoie un message direct ({ toId }) ou dans un salon ({ channel }). */
  sendMessage: (to: { toId: string } | { channel: string }, body: string) => Promise<string | null>;
  /** Marque lue une conversation directe (autre joueur) ou un salon. */
  markRead: (to: { toId: string } | { channel: string }) => void;
  setMuted: (channel: string, muted: boolean) => void;
  deleteMessage: (id: string) => Promise<void>;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY);
  const [status, setStatus] = useState<Status>('loading');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const stateRef = useRef(EMPTY);
  /** Dernier état connu de la base (pour calculer les différences). */
  const syncedRef = useRef(EMPTY);
  /** undefined = pas encore vérifié, null = personne de connecté. */
  const authIdRef = useRef<string | null | undefined>(undefined);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);
  const dirtyRef = useRef(false);
  const editsRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);

  const apply = (s: AppState) => {
    stateRef.current = s;
    setState(s);
  };

  const refetch = useCallback(async () => {
    const authId = authIdRef.current;
    if (!authId) return;
    if (pendingRef.current > 0) {
      dirtyRef.current = true;
      return;
    }
    dirtyRef.current = false;
    const edits = editsRef.current;
    try {
      const s = await fetchAll(authId);
      if (authIdRef.current !== authId) return;
      if (!s) {
        setAuthMessage('Ce compte n’est relié à aucun joueur du tournoi. Connecte-toi avec ton prénom et ton code de 6 chiffres, puis relie Google dans ton profil.');
        await supabase.auth.signOut();
        return;
      }
      if (s === 'pending') {
        setStatus('pending');
        return;
      }
      // Une modification a été faite pendant le chargement : on recharge un peu plus tard.
      if (editsRef.current !== edits || pendingRef.current > 0) {
        dirtyRef.current = true;
        return;
      }
      s.pushEnabled = stateRef.current.pushEnabled || s.pushEnabled;
      syncedRef.current = s;
      apply(s);
      setStatus('ready');
    } catch (e) {
      setSyncError(errMsg(e));
      if (stateRef.current === EMPTY) setStatus('signedOut');
    }
  }, []);

  const scheduleRefetch = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => void refetch(), 350);
  }, [refetch]);

  // Connexion / déconnexion
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? null;
      if (id === authIdRef.current) return;
      authIdRef.current = id;
      if (id) {
        setStatus('loading');
        window.setTimeout(() => void refetch(), 0);
      } else {
        syncedRef.current = EMPTY;
        apply(EMPTY);
        setStatus('signedOut');
      }
    });
    return () => data.subscription.unsubscribe();
  }, [refetch]);

  // Temps réel : dès qu'un autre téléphone modifie quelque chose, on recharge.
  useEffect(() => {
    if (status !== 'ready' && status !== 'pending') return;
    const channel = supabase
      .channel('tcm-live')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => scheduleRefetch())
      .subscribe();
    const onVisible = () => document.visibilityState === 'visible' && scheduleRefetch();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', scheduleRefetch);
    return () => {
      void supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', scheduleRefetch);
    };
  }, [status, scheduleRefetch]);

  const dispatch = useCallback((a: Action) => {
    if (a.type === 'LOGOUT') {
      void supabase.auth.signOut();
      return;
    }
    const prev = stateRef.current;
    const next = reducer(prev, a);
    if (next === prev) return;
    apply(next);
    if (a.type === 'SET_PUSH') {
      try { localStorage.setItem(PUSH_KEY, a.on ? '1' : '0'); } catch { /* ignore */ }
      syncedRef.current = { ...syncedRef.current, pushEnabled: a.on };
      return;
    }
    editsRef.current++;
    const base = syncedRef.current;
    syncedRef.current = next;
    pendingRef.current++;
    queueRef.current = queueRef.current
      .then(() => push(base, next))
      .catch((e) => {
        setSyncError(`Pas enregistré : ${errMsg(e)}`);
        dirtyRef.current = true;
      })
      .finally(() => {
        pendingRef.current--;
        if (pendingRef.current === 0 && dirtyRef.current) scheduleRefetch();
      });
  }, [scheduleRefetch]);

  // --- Messagerie (envoyée directement à la base, en dehors du reducer) ---
  const sendMessage = useCallback(async (to: { toId: string } | { channel: string }, body: string) => {
    const me = stateRef.current.currentUserId;
    const text = body.trim();
    if (!text) return 'Message vide';
    const row: Record<string, string> = 'toId' in to ? { from_id: me, to_id: to.toId, body: text } : { from_id: me, channel: to.channel, body: text };
    const { error } = await supabase.from('messages').insert(row);
    if (error) return /row-level|policy/i.test(error.message) ? 'Tu ne peux pas écrire ici.' : errMsg(error);
    const msg = { id: `tmp${Date.now()}`, fromId: me, toId: 'toId' in to ? to.toId : null, channel: 'channel' in to ? to.channel : null, body: text, createdAt: new Date().toISOString(), readAt: null };
    const next = { ...stateRef.current, messages: [...stateRef.current.messages, msg] };
    apply(next);
    syncedRef.current = { ...syncedRef.current, messages: next.messages };
    scheduleRefetch();
    return null;
  }, [scheduleRefetch]);

  const saveRead = (channel: string, patch: { readAt?: string | null; muted?: boolean }) => {
    const me = stateRef.current.currentUserId;
    const cur = stateRef.current.channelReads[channel] ?? { readAt: null, muted: false };
    const nextRead = { ...cur, ...patch };
    const channelReads = { ...stateRef.current.channelReads, [channel]: nextRead };
    apply({ ...stateRef.current, channelReads });
    syncedRef.current = { ...syncedRef.current, channelReads };
    // Une requête Supabase ne part que quand on attend sa réponse (then).
    supabase
      .from('channel_reads')
      .upsert({ player_id: me, channel, read_at: nextRead.readAt, muted: nextRead.muted }, { onConflict: 'player_id,channel' })
      .then(({ error }) => { if (error) setSyncError(errMsg(error)); });
  };

  const markRead = useCallback((to: { toId: string } | { channel: string }) => {
    const st = stateRef.current;
    const me = st.currentUserId;
    if ('channel' in to) {
      const inCh = st.messages.filter((m) => m.channel === to.channel);
      const last = inCh[inCh.length - 1]?.createdAt;
      const cur = st.channelReads[to.channel]?.readAt;
      if (last && (!cur || cur < last)) saveRead(to.channel, { readAt: new Date().toISOString() });
      return;
    }
    if (!st.messages.some((m) => m.toId === me && m.fromId === to.toId && !m.readAt)) return;
    const at = new Date().toISOString();
    const messages = st.messages.map((m) => (m.toId === me && m.fromId === to.toId && !m.readAt ? { ...m, readAt: at } : m));
    apply({ ...st, messages });
    syncedRef.current = { ...syncedRef.current, messages };
    supabase.from('messages').update({ read_at: at }).eq('to_id', me).eq('from_id', to.toId).then(({ error }) => { if (error) scheduleRefetch(); });
  }, [scheduleRefetch]);

  const setMuted = useCallback((channel: string, muted: boolean) => saveRead(channel, { muted }), []);

  const deleteMessage = useCallback(async (id: string) => {
    const { error } = await supabase.from('messages').delete().eq('id', id);
    if (error) { setSyncError(errMsg(error)); return; }
    const messages = stateRef.current.messages.filter((m) => m.id !== id);
    apply({ ...stateRef.current, messages });
    syncedRef.current = { ...syncedRef.current, messages };
  }, []);

  const value = useMemo<Ctx>(() => {
    const { players, matches, settings, categories } = state;
    const ready = status === 'ready';
    const past = weekAgo();
    const groups = ready ? allGroups(categories).filter((g) => players.some((p) => isPlayable(p) && inTournament(p, settings) && inGroup(p, g))) : [];
    const cur = new Map<string, RankRow[]>([['', ready ? computeRanking(players, matches, settings, categories) : []]]);
    const prev = new Map<string, RankRow[]>([['', ready ? computeRanking(players, matches, settings, categories, past) : []]]);
    for (const g of groups) {
      cur.set(g, computeRanking(players, matches, settings, categories, undefined, g));
      prev.set(g, computeRanking(players, matches, settings, categories, past, g));
    }
    return {
      state,
      dispatch,
      me: (players.find((p) => p.id === state.currentUserId) ?? players[0]) as Player,
      ranking: cur.get('')!,
      groups,
      rankOf: (g) => cur.get(g ?? '') ?? [],
      prevOf: (g) => prev.get(g ?? '') ?? [],
      player: (id) => players.find((p) => p.id === id),
      status,
      authMessage,
      setAuthMessage,
      syncError,
      clearSyncError: () => setSyncError(null),
      refresh: () => void refetch(),
      sendMessage,
      markRead,
      setMuted,
      deleteMessage,
    };
  }, [state, status, authMessage, syncError, dispatch, refetch, sendMessage, markRead, setMuted, deleteMessage]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore hors StoreProvider');
  return c;
}
