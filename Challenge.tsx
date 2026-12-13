import { useEffect, useState } from 'react';
import { useStore } from './store';
import { commonSlots, datesOf, hasFutureDispo, slotLabel } from './dispo';
import { DispoList } from './Dispo';
import { canMessage } from './Messages';
import { useUi } from './uiStore';
import type { Challenge, HandicapPick, MatchFormat } from './types';
import { fmtAgo, fmtScore, fmtShort, fullName } from './format';
import { groupOf, ordinal } from './categories';
import { fairPlay } from './fairplay';
import { challengeBlocker, strongerOf, dailyPairConflict } from './rules';
import { IconBolt, IconClock, IconRackets, IconStar, IconChat } from './Icons';
import { Wheel } from './Wheel';
import { DemoButton, MatchMeta } from './Meta';
import { Avatar, Badge, Button, Card, Sheet, challengeLabel, cx, inputCls } from './ui';

export function useBlocker() {
  const { state, ranking } = useStore();
  return (toId: string) => challengeBlocker(state, ranking, state.currentUserId, toId);
}

export function PlayerSheet() {
  const { state, rankOf, player } = useStore();
  const { playerSheet, openPlayer, openCompose, openChat } = useUi();
  const blocker = useBlocker();
  const p = playerSheet ? player(playerSheet) : undefined;
  const group = p ? groupOf(p) : '';
  const row = rankOf(group).find((r) => r.playerId === playerSheet);
  const me = state.currentUserId;
  const h2h = state.matches.filter(
    (m) => m.status === 'validated' && ((m.playerA === me && m.playerB === playerSheet) || (m.playerB === me && m.playerA === playerSheet)),
  );
  const last = state.matches
    .filter((m) => m.status === 'validated' && (m.playerA === playerSheet || m.playerB === playerSheet))
    .sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''))
    .slice(0, 5);
  const reason = p ? blocker(p.id) : null;

  return (
    <Sheet open={!!p} onClose={() => openPlayer(null)} title="Joueur">
      {p && (
        <div>
          <div className="flex items-center gap-4">
            <Avatar player={p} size={64} />
            <div>
              <p className="font-display text-2xl font-bold leading-tight text-ink">{fullName(p)}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                <Badge tone="green">{group}</Badge>
                {group !== p.category && <Badge>{p.category}</Badge>}
                {p.level && <Badge tone="blue">Niveau {p.level}</Badge>}
                {row && <Badge tone="dark">{ordinal(row.position)} en {group}</Badge>}
                {p.adultRanking && <Badge tone="yellow">Classement adultes</Badge>}
              </div>
            </div>
          </div>
          {row && (
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[
                ['Pts', row.points],
                ['Fair-play', row.fairPlay],
                ['V-D', `${row.wins}-${row.losses}`],
                ['% V', row.played ? Math.round((row.wins / row.played) * 100) : 0],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white p-2 shadow-card">
                  <p className="font-display text-xl font-bold text-court-800">{v}</p>
                  <p className="text-[11px] font-semibold uppercase text-ink-mute">{k}</p>
                </div>
              ))}
            </div>
          )}
          {p.id !== me && (
            <p className="mt-3 text-sm text-ink-soft">
              Face-à-face : <b className="text-ink">{h2h.filter((m) => m.winnerId === me).length}</b> victoire(s) pour toi,{' '}
              <b className="text-ink">{h2h.filter((m) => m.winnerId === p.id).length}</b> pour {p.firstName}.
            </p>
          )}
          {last.length > 0 && (
            <div className="mt-4">
              <p className="mb-1 text-xs font-semibold uppercase text-ink-mute">Derniers matchs</p>
              <ul className="divide-y divide-court-50 rounded-xl bg-white shadow-card">
                {last.map((m) => {
                  const won = m.winnerId === p.id;
                  const o = player(m.playerA === p.id ? m.playerB : m.playerA);
                  return (
                    <li key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', won ? 'bg-court-600 text-white' : 'bg-red-100 text-red-700')}>{won ? 'V' : 'D'}</span>
                      <span className="min-w-0 flex-1 truncate">{fullName(o)}</span>
                      <span className="tabular-nums text-ink-soft">{fmtScore(m, p.id)}</span>
                      <span className="w-12 text-right text-xs text-ink-mute">{fmtShort(m.validatedAt!)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {!p.isAdmin && (
            <div className="mt-4">
              <p className="mb-1 text-xs font-semibold uppercase text-ink-mute">Disponibilités</p>
              {hasFutureDispo(p, state.settings) ? (
                <>
                  <DispoList dates={datesOf(p, state.settings)} highlight={p.id !== me ? commonSlots(p, player(me), state.settings) : []} />
                  {p.availability?.note && <p className="mt-1 text-sm italic text-ink-soft">« {p.availability.note} »</p>}
                  {p.id !== me && (
                    <p className="mt-1 text-sm text-ink-soft">
                      {commonSlots(p, player(me), state.settings).length
                        ? <>En commun avec toi (en jaune) : <b className="text-ink">{commonSlots(p, player(me), state.settings).slice(0, 4).map(slotLabel).join(', ')}{commonSlots(p, player(me), state.settings).length > 4 ? '…' : ''}</b></>
                        : 'Aucun créneau en commun avec toi pour l’instant.'}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink-mute">{p.firstName} n’a pas encore indiqué ses disponibilités.</p>
              )}
            </div>
          )}
          {p.id !== me && (
            <div className="mt-5 space-y-2">
              {!p.isAdmin && (
                <Button full variant="ball" disabled={!!reason} onClick={() => { openPlayer(null); openCompose(p.id); }}>
                  <IconRackets size={20} /> Lancer un défi
                </Button>
              )}
              {reason && !p.isAdmin && <p className="text-center text-sm font-semibold text-ink-mute">{reason}</p>}
              {canMessage(state, me, p.id) && (
                <Button full variant="secondary" onClick={() => { openPlayer(null); openChat(`dm:${p.id}`); }}>
                  <IconChat size={20} /> Envoyer un message
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Préparation d'un défi : format, défis de jeu, message. */
export function ChallengeComposer() {
  const { state, dispatch, player, rankOf } = useStore();
  const { compose, openCompose, toast } = useUi();
  const blocker = useBlocker();
  const me = state.currentUserId;
  const s = state.settings;
  const opp = compose ? player(compose) : undefined;
  const [format, setFormat] = useState<MatchFormat>('timed');
  const [picks, setPicks] = useState<HandicapPick[]>([]);
  const [msg, setMsg] = useState('');
  const [date, setDate] = useState('');
  const [draw, setDraw] = useState<string | null>(null);
  const [decision, setDecision] = useState(false);

  useEffect(() => {
    if (compose) {
      setFormat('timed');
      setPicks([]);
      setMsg('');
      setDate('');
      setDraw(null);
      setDecision(false);
    }
  }, [compose]);

  if (!opp) return <Sheet open={false} onClose={() => openCompose(null)}>{null}</Sheet>;

  const group = groupOf(opp);
  const pos = rankOf(group).find((r) => r.playerId === opp.id)?.position;
  // Les défis se jouent toujours en match d'1 h (les tie-breaks flash sont réservés aux animations).
  const allowedKinds: string[] = ['jeu', 'score'];
  const allowed = s.handicaps.filter((h) => allowedKinds.includes(h.kind));
  const handicaps = picks.filter((x) => allowed.some((h) => h.id === x.id));
  const sim = { playerA: me, playerB: opp.id, handicaps };
  const fpMe = fairPlay(sim, me, player, state.categories, s);
  const fpOpp = fairPlay(sim, opp.id, player, state.categories, s);
  const reason = blocker(opp.id) || (date ? dailyPairConflict(state, me, opp.id, date) : null);

  const strong = strongerOf(state, me, opp.id);
  const drawn = allowed.find(h => h.id === draw);

  return (
    <Sheet open={!!compose} onClose={() => openCompose(null)} title="Lancer un défi">
      <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card">
        <Avatar player={opp} size={44} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{fullName(opp)}</p>
          <p className="text-xs text-ink-mute">{group}{pos ? ` · ${ordinal(pos)}` : ''}{opp.level ? ` · niveau ${opp.level}` : ''}</p>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-3 rounded-2xl bg-white p-3 shadow-card">
        <IconClock size={20} className="mt-0.5 shrink-0 text-court-600" />
        <span>
          <span className="block font-semibold">Match d’1 h</span>
          <span className="block text-sm text-ink-mute">Le score à la fin de l’heure compte. En cas d’égalité, un point décisif.</span>
        </span>
      </div>

      {allowed.length > 0 && s.maxHandicaps > 0 && (
        <div className="mt-5 rounded-2xl bg-white p-4 shadow-card">
          <p className="mb-2 font-bold">🎡 Tirage obligatoire — un seul essai</p>
          <Wheel key={opp.id} items={allowed} disabledReason={draw ? 'Tirage terminé : aucune relance possible.' : null} onResult={h => setDraw(h.id)} />
          {drawn && !decision && <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={() => { setPicks([{ id: drawn.id, by: strong?.id ?? me }]); setDecision(true); }}>Accepter</Button>
            <Button variant="secondary" onClick={() => { setPicks([]); setDecision(true); }}>Refuser</Button>
          </div>}
          {decision && <p className="mt-2 text-sm font-semibold">{picks.length ? 'Défi accepté' : 'Match sans défi bonus'}</p>}
        </div>
      )}

      <div className="mt-5 rounded-2xl bg-court-800 p-4 text-white">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-court-200"><IconStar size={14} /> Points fair-play prévus</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {[['Toi', fpMe], [opp.firstName, fpOpp]].map(([who, fp]) => {
            const f = fp as ReturnType<typeof fairPlay>;
            return (
              <div key={who as string}>
                <p className="font-display text-3xl font-bold text-ball">+{f.pts}</p>
                <p className="text-sm font-semibold">{who as string}</p>
                <p className="text-xs text-court-200">{f.reasons.join(', ') || 'aucun bonus'}{f.capped ? ` (plafond ${s.fpMaxPerMatch} pts)` : ''}</p>
                {f.notes.map((n) => <p key={n} className="mt-1 text-xs font-semibold text-ball">{n}</p>)}
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-court-200">En plus de {s.pointsWin} pts pour une victoire ou {s.pointsLoss} pt pour une défaite{s.closeLoss ? ` (${s.closeLossPoints ?? 2} pts si tu perds avec ${s.closeLossGap ?? 2} jeux d’écart ou moins)` : ''}.</p>
      </div>

      <label className="mt-4 block font-semibold">Date et heure du match<input type="datetime-local" className={inputCls} value={date} onChange={e => setDate(e.target.value)} /></label>
      <input id="challenge-msg" className={cx(inputCls, 'mt-4')} placeholder="Petit message (facultatif)" maxLength={80} value={msg} onChange={(e) => setMsg(e.target.value)} />
      <Button
        full
        variant="ball"
        className="mt-3"
        disabled={!date || new Date(date).getTime() <= Date.now() || !!reason || (allowed.length > 0 && s.maxHandicaps > 0 && !decision)}
        onClick={() => {
          dispatch({ type: 'SEND_CHALLENGE', to: opp.id, format, handicaps, message: msg.trim() || undefined, proposedDate: new Date(date).toISOString() });
          toast(`Défi envoyé à ${opp.firstName} !`);
          openCompose(null);
        }}
      >
        <IconRackets size={20} /> Envoyer le défi
      </Button>
      {reason && <p className="mt-2 text-center text-sm font-semibold text-red-600">{reason}</p>}
    </Sheet>
  );
}

export function ChallengeCard({ c }: { c: Challenge }) {
  const { state, dispatch, player, rankOf } = useStore();
  const { toast, go, openPlayer } = useUi();
  const me = state.currentUserId;
  const received = c.toId === me;
  const [counter, setCounter] = useState('');
  const oppId = received ? c.fromId : c.toId;
  const opp = player(oppId);
  const group = opp ? groupOf(opp) : '';
  const pos = rankOf(group).find((r) => r.playerId === oppId)?.position;
  const [label, tone] = challengeLabel[c.status];

  return (
    <Card>
      <div className="flex items-center gap-3">
        <button onClick={() => openPlayer(oppId)} aria-label={`Voir ${fullName(opp)}`}><Avatar player={opp} size={44} /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{fullName(opp)}</p>
          <p className="text-xs text-ink-mute">
            {group}{pos ? ` · ${ordinal(pos)}` : ''} · {received ? 'reçu' : 'envoyé'} {fmtAgo(c.createdAt)}
          </p>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <MatchMeta format={c.format} handicaps={c.handicaps} className="mt-3" />
      {c.proposedDate && <p className="mt-2 font-semibold">📅 {new Date(c.proposedDate).toLocaleString('fr-FR')}</p>}
      {c.message && <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-sm italic text-ink-soft">« {c.message} »</p>}
      {c.status === 'pending' && received && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: true }); toast('Défi accepté ! Consulte ton agenda.'); }}>Accepter</Button>
          <Button variant="danger" onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: false }); toast('Défi refusé', 'info'); }}>Refuser</Button>
        </div>
      )}
      {c.status === 'pending' && received && <div className="mt-3"><label className="block text-sm font-semibold">Modifier le créneau<input type="datetime-local" className={inputCls} value={counter} onChange={e => setCounter(e.target.value)} /></label><Button full disabled={!counter || new Date(counter).getTime() <= Date.now() || !!dailyPairConflict(state, c.fromId, c.toId, counter, c.id)} onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: true, counterDate: new Date(counter).toISOString() }); toast('Nouveau créneau proposé'); }}>Proposer cette date</Button></div>}
      {c.status === 'pending' && !received && (
        <>
          <Button variant="ghost" full className="mt-2 text-sm" onClick={() => { dispatch({ type: 'CANCEL_CHALLENGE', id: c.id }); toast('Défi annulé', 'info'); }}>
            Annuler le défi
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <DemoButton onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: true, actor: oppId }); toast(`${opp?.firstName} a accepté !`); }}>il/elle accepte</DemoButton>
            <DemoButton onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: false, actor: oppId }); toast(`${opp?.firstName} a refusé`, 'info'); }}>il/elle refuse</DemoButton>
          </div>
        </>
      )}
      {(c.status === 'accepted' || c.status === 'scheduled') && (
        <Button variant="secondary" full className="mt-3" onClick={() => go('matches')}>Voir le match</Button>
      )}
    </Card>
  );
}
