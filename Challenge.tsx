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
import { challengeBlocker, strongerOf } from './rules';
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
  const [showWheel, setShowWheel] = useState(false);

  useEffect(() => {
    if (compose) {
      setFormat('timed');
      setPicks([]);
      setMsg('');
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
  const reason = blocker(opp.id);

  const kindOf = (id: string) => s.handicaps.find((x) => x.id === id)?.kind ?? 'jeu';
  // Défis de jeu et de score : toujours pour le plus fort des deux.
  const strong = strongerOf(state, me, opp.id);
  const strongName = strong ? (strong.id === me ? 'toi' : opp.firstName) : null;
  // Un seul défi de score par match (-15/15 et 0/30 ne se cumulent pas).
  const toggle = (id: string) =>
    setPicks((cur) => {
      const inFormat = cur.filter((x) => allowed.some((h) => h.id === x.id));
      if (inFormat.some((x) => x.id === id)) return inFormat.filter((x) => x.id !== id);
      const base = kindOf(id) === 'score' ? inFormat.filter((x) => kindOf(x.id) !== 'score') : inFormat;
      const k = kindOf(id);
      const by = (k === 'jeu' || k === 'score') && strong ? strong.id : me;
      return base.length >= s.maxHandicaps ? inFormat : [...base, { id, by }];
    });
  const setBy = (id: string, by: string) => setPicks((cur) => cur.map((x) => (x.id === id ? { ...x, by } : x)));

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

      {allowed.length > 0 && (
        <>
          <p className="mb-1 mt-5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
            <IconBolt size={14} /> {format === 'timed' ? 'Défis de jeu et de score' : 'Défis flash'} (facultatif, {s.maxHandicaps} max)
          </p>
          <p className="mb-2 text-sm text-ink-mute">
            {format === 'timed'
              ? `Les défis de jeu et de score sont toujours relevés par le joueur le plus fort${strongName ? ` : ici, ${strongName} (${strong!.why})` : ''}. Chaque défi rapporte ${s.fpHandicap} pt fair-play (plafond ${s.fpMaxPerMatch} pts par match).`
              : 'Pour pimenter le match flash. Ces défis ne rapportent pas de points fair-play.'}
          </p>

          <button
            type="button"
            onClick={() => setShowWheel(!showWheel)}
            className={cx('flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-3 font-semibold', showWheel ? 'border-court-600 bg-court-50 text-court-800' : 'border-court-300 text-court-700')}
          >
            🎡 {showWheel ? 'Masquer la roue' : 'Tirer un défi au sort'}
          </button>
          {showWheel && (
            <div className="mt-3 rounded-2xl bg-white p-4 shadow-card">
              <Wheel
                items={allowed.filter((h) => !handicaps.some((x) => x.id === h.id))}
                disabledReason={
                  handicaps.length >= s.maxHandicaps ? `${s.maxHandicaps} défis maximum : décoche un défi pour relancer` : null
                }
                onResult={(h) => toggle(h.id)}
              />
            </div>
          )}

          {(['jeu', 'score', 'flash'] as const).filter((k) => allowedKinds.includes(k)).map((kind) => {
            const list = allowed.filter((h) => h.kind === kind);
            if (!list.length) return null;
            return (
              <div key={kind} className="mt-3">
                <p className="mb-1.5 text-sm font-bold text-court-900">
                  {kind === 'jeu' ? 'Défis de jeu' : kind === 'score' ? 'Défis de score (un seul par match)' : 'Défis flash (sans bonus)'}
                </p>
                <div className="space-y-2">
                  {list.map((hc) => {
                    const pick = handicaps.find((x) => x.id === hc.id);
                    const swapScore = kind === 'score' && handicaps.some((x) => kindOf(x.id) === 'score');
                    const full = !pick && !swapScore && handicaps.length >= s.maxHandicaps;
                    return (
                      <div key={hc.id} className={cx('rounded-2xl bg-white p-3 shadow-card ring-2', pick ? 'ring-ball-dark' : 'ring-transparent', full && 'opacity-50')}>
                        <label className="flex items-center gap-3">
                          <input type="checkbox" id={`hc-${hc.id}`} className="h-5 w-5 accent-court-600" checked={!!pick} disabled={full} onChange={() => toggle(hc.id)} />
                          <span className="flex-1 text-sm font-semibold">{hc.label}</span>
                        </label>
                        {pick && strong && kind !== 'flash' && (
                          <p className="mt-2 pl-8 text-sm text-ink-mute">Relevé par <b className="text-ink">{strong.id === me ? 'toi' : opp.firstName}</b>, le plus fort ({strong.why})</p>
                        )}
                        {pick && !(strong && kind !== 'flash') && (
                          <div className="mt-2 flex items-center gap-2 pl-8 text-sm">
                            <span className="text-ink-mute">Relevé par</span>
                            {[me, opp.id].map((id) => (
                              <button key={id} onClick={() => setBy(hc.id, id)} className={cx('min-h-[36px] rounded-lg px-3 font-semibold', pick.by === id ? 'bg-court-700 text-white' : 'bg-court-50 text-court-800')}>
                                {id === me ? 'Moi' : opp.firstName}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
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

      <input id="challenge-msg" className={cx(inputCls, 'mt-4')} placeholder="Petit message (facultatif)" maxLength={80} value={msg} onChange={(e) => setMsg(e.target.value)} />
      <Button
        full
        variant="ball"
        className="mt-3"
        disabled={!!reason}
        onClick={() => {
          dispatch({ type: 'SEND_CHALLENGE', to: opp.id, format, handicaps, message: msg.trim() || undefined });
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
      {c.message && <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-sm italic text-ink-soft">« {c.message} »</p>}
      {c.status === 'pending' && received && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: true }); toast('Défi accepté ! Proposez une date.'); }}>Accepter</Button>
          <Button variant="danger" onClick={() => { dispatch({ type: 'ANSWER_CHALLENGE', id: c.id, accept: false }); toast('Défi refusé', 'info'); }}>Refuser</Button>
        </div>
      )}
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
