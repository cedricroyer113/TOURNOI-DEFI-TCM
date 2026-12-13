import { useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import type { Match, Score } from './types';
import { calendarInfo } from './Agenda';
import { fmtDateTime, fmtRelativeDay, fmtTime, fullName, toLocalInput } from './format';
import { confirmDeadline, isOverdue, scheduleConflict, scoreError, tbTarget, isCloseLoss } from './rules';
import { fairPlay } from './fairplay';
import { IconAlert, IconClock, IconPin, IconStar } from './Icons';
import { DemoButton, MatchMeta } from './Meta';
import { Avatar, Badge, Button, Card, Field, Sheet, cx, inputCls, matchLabel } from './ui';

const COURTS = ['Court 1', 'Court 2', 'Court 3', 'Court couvert'];

export function MatchCard({ match: m, compact }: { match: Match; compact?: boolean }) {
  const { state, dispatch, player } = useStore();
  const { toast } = useUi();
  const me = state.currentUserId;
  const admin = !!player(me)?.isAdmin;
  const mine = m.playerA === me || m.playerB === me;
  const oppId = m.playerA === me ? m.playerB : m.playerA;
  const opp = player(oppId);
  const [sheet, setSheet] = useState<null | 'date' | 'score' | 'dispute'>(null);
  const [label, tone] = matchLabel[m.status];
  const iWon = m.winnerId === me;
  const showScore = m.score && m.status !== 'to_schedule' && m.status !== 'scheduled';
  const myFp = mine ? fairPlay(m, me, player, state.categories, state.settings) : null;

  return (
    <Card className={cx(m.status === 'disputed' && 'ring-1 ring-red-200')}>
      <div className="flex items-center justify-between gap-2">
        <Badge tone={tone}>{label}</Badge>
        {m.status === 'validated' && mine && <Badge tone={iWon ? 'green' : 'red'}>{iWon ? 'Victoire' : 'Défaite'}</Badge>}
      </div>
      <MatchMeta format={m.format} handicaps={m.handicaps} className="mt-2" />

      <div className="mt-3 space-y-2">
        {[m.playerA, m.playerB].map((id, i) => {
          const p = player(id);
          const won = showScore && m.winnerId === id;
          return (
            <div key={id} className="flex items-center gap-3">
              <Avatar player={p} size={34} />
              <span className={cx('min-w-0 flex-1 truncate', won ? 'font-bold text-ink' : 'text-ink-soft', id === me && 'underline decoration-ball decoration-[3px] underline-offset-4')}>
                {fullName(p)}
              </span>
              {showScore && (
                <span className={cx('w-8 text-right font-display text-2xl tabular-nums', won ? 'font-bold text-court-800' : 'text-ink-mute')}>
                  {i === 0 ? m.score!.a : m.score!.b}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {(m.date || m.proposal) && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-court-50 pt-3 text-sm text-ink-soft">
          {m.date && (
            <span className="flex items-center gap-1.5">
              <IconClock size={16} className="text-court-600" /> {fmtRelativeDay(m.date)} · {fmtTime(m.date)}
            </span>
          )}
          {m.place && (
            <span className="flex items-center gap-1.5">
              <IconPin size={16} className="text-court-600" /> {m.place}
            </span>
          )}
        </div>
      )}

      {m.status !== 'validated' && (m.status === 'scheduled' || m.date || m.proposal) && (
        <CourtLine match={m} canEdit={mine || admin} />
      )}

      {!compact && mine && m.status === 'scheduled' && m.date && new Date(m.date).getTime() > Date.now() - 3600000 && (
        <AddToCalendar match={m} />
      )}

      {!compact && mine && m.status === 'validated' && m.winnerId !== me && isCloseLoss(m, state.settings) && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-court-700">
          <IconStar size={14} /> Défaite serrée : {state.settings.closeLossPoints ?? 2} pts au lieu de {state.settings.pointsLoss}
        </p>
      )}
      {!compact && myFp && myFp.pts > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-court-700">
          <IconStar size={14} /> +{myFp.pts} pt{myFp.pts > 1 ? 's' : ''} fair-play pour toi ({myFp.reasons.join(', ')})
        </p>
      )}

      {!compact && m.status === 'result_pending' && m.enteredAt && (
        isOverdue(m, state.settings.confirmHours) ? (
          <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            <IconAlert size={14} /> Pas confirmé depuis plus de {state.settings.confirmHours} h : l’administrateur va valider le score.
          </p>
        ) : (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-ink-mute">
            <IconClock size={14} /> À confirmer avant {fmtDateTime(confirmDeadline(m, state.settings.confirmHours))}
          </p>
        )
      )}

      {!compact && mine && (
        <div className="mt-3">
          {m.status === 'to_schedule' &&
            (m.proposal ? (
              <div className="rounded-xl bg-ball-soft p-3 text-sm">
                <p className="font-semibold text-court-900">
                  {m.proposal.by === me ? 'Ta proposition' : `${opp?.firstName} propose`} : {fmtDateTime(m.proposal.date)}
                </p>
                <p className="text-ink-soft">{m.proposal.place}</p>
                {m.proposal.by !== me ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button
                      onClick={() => {
                        const err = scheduleConflict(state, m, m.proposal!.date);
                        if (err) return toast(err, 'warn');
                        dispatch({ type: 'ACCEPT_PROPOSAL', matchId: m.id });
                        toast('Match programmé !');
                      }}
                    >
                      Accepter
                    </Button>
                    <Button variant="secondary" onClick={() => setSheet('date')}>Autre date</Button>
                  </div>
                ) : (
                  <DemoButton onClick={() => { dispatch({ type: 'ACCEPT_PROPOSAL', matchId: m.id, actor: oppId }); toast(`${opp?.firstName} a accepté la date`); }}>
                    {opp?.firstName} accepte la date
                  </DemoButton>
                )}
              </div>
            ) : (
              <Button full onClick={() => setSheet('date')}>Proposer une date</Button>
            ))}
          {m.status === 'scheduled' && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="ball" onClick={() => setSheet('score')}>Saisir le score</Button>
              <Button variant="secondary" onClick={() => setSheet('date')}>Changer la date</Button>
            </div>
          )}
          {m.status === 'result_pending' &&
            (m.enteredBy !== me ? (
              <div className="rounded-xl bg-ball-soft p-3">
                <p className="text-sm font-semibold text-court-900">{opp?.firstName} a saisi ce score. Il est correct ?</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button onClick={() => { dispatch({ type: 'CONFIRM_RESULT', matchId: m.id }); toast('Résultat validé, classement mis à jour !'); }}>Confirmer</Button>
                  <Button variant="danger" onClick={() => setSheet('dispute')}>Contester</Button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm text-ink-soft">En attente de la confirmation de {opp?.firstName}.</p>
                <DemoButton onClick={() => { dispatch({ type: 'CONFIRM_RESULT', matchId: m.id, actor: oppId }); toast('Résultat validé, classement mis à jour !'); }}>
                  {opp?.firstName} confirme le score
                </DemoButton>
                <DemoButton onClick={() => { dispatch({ type: 'DISPUTE_RESULT', matchId: m.id, note: 'Je ne suis pas d’accord avec ce score.', actor: oppId }); toast(`${opp?.firstName} conteste le score`, 'info'); }}>
                  {opp?.firstName} conteste le score
                </DemoButton>
              </>
            ))}
          {m.status === 'disputed' && <DisputeNote m={m} />}
        </div>
      )}
      {admin && !compact && (m.status === 'scheduled' || m.status === 'to_schedule') && <Button full variant="secondary" className="mt-3" onClick={() => setSheet('date')}>Gérer le match · date et terrain</Button>}
      {!mine && m.status === 'disputed' && !compact && <DisputeNote m={m} />}

      <Sheet open={sheet === 'date'} onClose={() => setSheet(null)} title={admin ? "Modifier le match" : "Proposer une date"}>
        <DateForm m={m} onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === 'score'} onClose={() => setSheet(null)} title="Saisir le score">
        <ScoreForm
          m={m}
          viewerId={me}
          submitLabel="Envoyer pour confirmation"
          onSubmit={(score) => {
            dispatch({ type: 'ENTER_RESULT', matchId: m.id, score });
            toast(`Score envoyé à ${opp?.firstName} pour confirmation`);
            setSheet(null);
          }}
        />
      </Sheet>
      <Sheet open={sheet === 'dispute'} onClose={() => setSheet(null)} title="Contester le score">
        <DisputeForm
          onSubmit={(note) => {
            dispatch({ type: 'DISPUTE_RESULT', matchId: m.id, note });
            toast('Litige transmis à l’administrateur', 'info');
            setSheet(null);
          }}
        />
      </Sheet>
    </Card>
  );
}

function DisputeNote({ m }: { m: Match }) {
  const { player } = useStore();
  return (
    <div className="mt-3 flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
      <IconAlert size={18} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">Contesté par {player(m.disputedBy ?? '')?.firstName}</p>
        {m.disputeNote && <p className="italic">« {m.disputeNote} »</p>}
        <p className="mt-1 text-red-700/80">Un administrateur va trancher.</p>
      </div>
    </div>
  );
}

function DateForm({ m, onDone }: { m: Match; onDone: () => void }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const admin = !!state.players.find(p => p.id === state.currentUserId)?.isAdmin;
  const [date, setDate] = useState(toLocalInput(m.proposal?.date ?? m.date));
  const [place, setPlace] = useState(m.place ?? m.proposal?.place ?? COURTS[0]);
  const t = new Date(date);
  const err = date && !Number.isNaN(t.getTime()) ? scheduleConflict(state, m, t.toISOString()) : 'Choisis une date';
  return (
    <div>
      <Field label="Date et heure">
        <input id="match-date" type="datetime-local" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Court">
        <div className="grid grid-cols-2 gap-2">
          {COURTS.map((c) => (
            <button key={c} onClick={() => setPlace(c)} className={cx('min-h-[44px] rounded-xl text-sm font-semibold ring-1', place === c ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
              {c}
            </button>
          ))}
        </div>
      </Field>
      {m.format === 'timed' && <p className="mb-3 text-sm text-ink-mute">Prévois un créneau d’1 heure de jeu.</p>}
      {err && <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-red-600"><IconAlert size={16} /> {err}</p>}
      <Button
        full
        disabled={!!err}
        onClick={() => {
          dispatch({ type: admin ? 'ADMIN_RESCHEDULE' : 'PROPOSE_DATE', matchId: m.id, date: new Date(date).toISOString(), place });
          toast(admin ? 'Match modifié, joueurs prévenus' : 'Proposition envoyée');
          onDone();
        }}
      >
        {admin ? 'Enregistrer la modification' : 'Envoyer la proposition'}
      </Button>
    </div>
  );
}

function Stepper({ value, onChange, max, label }: { value: number; onChange: (n: number) => void; max: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <button aria-label={`${label} : moins`} className="h-12 w-12 rounded-xl bg-court-50 text-2xl font-bold text-court-800 active:scale-95" onClick={() => onChange(Math.max(0, value - 1))}>−</button>
      <span className="w-12 text-center font-display text-4xl font-bold tabular-nums" aria-live="polite">{value}</span>
      <button aria-label={`${label} : plus`} className="h-12 w-12 rounded-xl bg-court-50 text-2xl font-bold text-court-800 active:scale-95" onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

/** Saisie du score, du point de vue de `viewerId` (ses jeux/points en premier). */
export function ScoreForm({ m, viewerId, onSubmit, submitLabel }: { m: Match; viewerId?: string; onSubmit: (s: Score) => void; submitLabel: string }) {
  const { player } = useStore();
  const flip = viewerId === m.playerB;
  const top = player(flip ? m.playerB : m.playerA);
  const bottom = player(flip ? m.playerA : m.playerB);
  const defaults: Record<Match['format'], Score> = { timed: { a: 6, b: 4 }, tb7: { a: 7, b: 5 }, tb10: { a: 10, b: 8 } };
  const [sc, setSc] = useState<Score>(m.score ? (flip ? { a: m.score.b, b: m.score.a } : { ...m.score }) : defaults[m.format]);
  const err = scoreError(m.format, sc);
  const unit = m.format === 'timed' ? 'Jeux' : 'Points';
  const topWins = sc.a > sc.b;

  return (
    <div>
      <div className="rounded-xl bg-court-50 p-3 text-sm text-court-900">
        {m.format === 'timed'
          ? 'Indique les jeux gagnés par chacun à la fin de l’heure, quel que soit le score. En cas d’égalité, jouez un point décisif.'
          : `Tie-break en ${tbTarget(m.format)} points, 2 points d’écart.`}
      </div>
      <div className="mt-3 space-y-3 rounded-2xl bg-white p-3 shadow-card">
        <p className="text-right text-xs font-semibold uppercase text-ink-mute">{unit}</p>
        {(['a', 'b'] as const).map((k) => {
          const p = k === 'a' ? top : bottom;
          return (
            <div key={k} className="flex items-center gap-2">
              <Avatar player={p} size={32} />
              <span className="min-w-0 flex-1 truncate font-semibold">{k === 'a' && viewerId ? 'Moi' : p?.firstName}</span>
              <Stepper label={p?.firstName ?? ''} value={sc[k]} max={40} onChange={(n) => setSc({ ...sc, [k]: n })} />
            </div>
          );
        })}
      </div>
      {m.format === 'timed' && sc.a === sc.b && sc.a + sc.b > 0 && (
        <div className="mt-3 rounded-2xl bg-ball-soft p-3">
          <p className="text-sm font-semibold text-court-900">Égalité {sc.a}-{sc.b} : qui a gagné le point décisif ?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(['a', 'b'] as const).map((k) => {
              const p = k === 'a' ? top : bottom;
              return (
                <button key={k} type="button" onClick={() => setSc({ ...sc, [k]: sc[k] + 1 })} className="min-h-[44px] rounded-xl bg-white text-sm font-bold text-court-800 ring-1 ring-court-200">
                  {k === 'a' && viewerId ? 'Moi' : p?.firstName}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-ink-mute">Le point décisif compte comme un jeu de plus pour le gagnant (ex. 5-5 → 6-5).</p>
        </div>
      )}
      <div className={cx('mt-4 rounded-xl p-3 text-sm font-semibold', err ? 'bg-red-50 text-red-700' : 'bg-court-50 text-court-800')}>
        {err ?? `${viewerId ? (topWins ? 'Victoire' : 'Défaite') : `Vainqueur : ${(topWins ? top : bottom)?.firstName}`} · ${sc.a}-${sc.b}`}
      </div>
      <Button full className="mt-3" disabled={!!err} onClick={() => onSubmit(flip ? { a: sc.b, b: sc.a } : sc)}>
        {submitLabel}
      </Button>
      {viewerId && <p className="mt-2 text-center text-xs text-ink-mute">Le résultat devient officiel après confirmation de ton adversaire.</p>}
    </div>
  );
}

function DisputeForm({ onSubmit }: { onSubmit: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">Explique ce qui ne va pas. Le match est bloqué jusqu’à la décision d’un administrateur.</p>
      <textarea id="dispute-note" className={cx(inputCls, 'min-h-[110px] py-2')} placeholder="Ex. : à la fin de l’heure c’était 5-5…" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button full variant="danger" className="mt-3" disabled={note.trim().length < 5} onClick={() => onSubmit(note.trim())}>
        Envoyer le litige
      </Button>
    </div>
  );
}

/** Terrain : « non réservé » ou « réservé par … » ; un des deux joueurs coche la case quand il l'a réservé. */
function CourtLine({ match: m, canEdit }: { match: Match; canEdit: boolean }) {
  const { state, dispatch, player } = useStore();
  const { toast } = useUi();
  const me = state.currentUserId;
  const by = m.court ? player(m.court.reservedBy) : undefined;
  const reserved = !!m.court;
  return (
    <div className={cx('mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm', reserved ? 'bg-court-50 text-court-900' : 'bg-amber-50 text-amber-900')}>
      <span className="min-w-0 flex-1">
        🎾 Terrain : <b>{reserved ? `réservé par ${fullName(by) + (by?.isAdmin ? ' (Admin)' : '')}` : 'non réservé'}</b>
      </span>
      {canEdit && (!reserved || m.court!.reservedBy === me || player(me)?.isAdmin) && (
        <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold">
          <input
            type="checkbox"
            aria-label="J’ai réservé le terrain"
            className="h-5 w-5 accent-court-600"
            checked={reserved}
            onChange={(e) => {
              dispatch({ type: 'SET_COURT', matchId: m.id, reserved: e.target.checked });
              toast(e.target.checked ? 'Terrain marqué « réservé » : les personnes concernées sont prévenues' : 'Réservation retirée', e.target.checked ? 'ok' : 'info');
            }}
          />
          {reserved ? 'Retirer' : 'Marquer réservé'}
        </label>
      )}
    </div>
  );
}

/** Ajouter le match à l'agenda du téléphone. */
function AddToCalendar({ match: m }: { match: Match }) {
  const { player } = useStore();
  const { google, icsUrl } = calendarInfo(m, player(m.playerA), player(m.playerB));
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <a href={google} target="_blank" rel="noreferrer" className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-white text-xs font-semibold text-court-800 ring-1 ring-court-200">
        📅 Google Agenda
      </a>
      <a href={icsUrl} download={`match-${m.id}.ics`} className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-white text-xs font-semibold text-court-800 ring-1 ring-court-200">
        📅 iPhone / autre agenda
      </a>
    </div>
  );
}
