import { useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { inTournament, isPlayable } from './categories';
import { fullName, toLocalInput } from './format';
import { IconBolt, IconClock, IconPin } from './Icons';
import { Button, Card, ConfirmButton, Field, cx, inputCls } from './ui';
import type { AppState, PlannedAnimation, Player } from './types';

/** Animations flash à venir (pas annulées, pas encore passées de plus de 3 h). */
export function upcomingAnimations(state: AppState): PlannedAnimation[] {
  const limit = Date.now() - 3 * 3600000;
  return (state.settings.animations ?? [])
    .filter((a) => !a.cancelled && new Date(a.date).getTime() >= limit)
    .sort((x, y) => x.date.localeCompare(y.date));
}

const whenText = (iso: string) => {
  const t = new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(' à ', ' à ').replace(':', 'h');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Réponses des joueurs concernés. */
export function answersOf(state: AppState, a: PlannedAnimation) {
  const concerned = state.players.filter((p) => isPlayable(p) && inTournament(p, state.settings));
  const yes = concerned.filter((p) => p.rsvp?.[a.id] === 'yes');
  const no = concerned.filter((p) => p.rsvp?.[a.id] === 'no');
  const none = concerned.filter((p) => !p.rsvp?.[a.id]);
  return { yes, no, none };
}

const names = (list: Player[]) => list.map((p) => fullName(p)).join(', ');

/** Carte d'une animation : le joueur confirme sa présence ; l'admin voit les réponses. */
export function AnimationCard({ a, onStart }: { a: PlannedAnimation; onStart?: (a: PlannedAnimation) => void }) {
  const { state, me, dispatch } = useStore();
  const { toast, go } = useUi();
  const { yes, no, none } = answersOf(state, a);
  const mine = me.rsvp?.[a.id];
  const canAnswer = !me.isAdmin && isPlayable(me) && inTournament(me, state.settings);
  return (
    <div className="rounded-2xl bg-court-900 p-4 text-white shadow-lift">
      <p className="flex items-center gap-2 font-display text-xl font-bold"><IconBolt size={20} className="text-ball" /> Animation flash</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-court-100"><IconClock size={16} /> {whenText(a.date)}</p>
      {a.place && <p className="flex items-center gap-1.5 text-sm text-court-100"><IconPin size={16} /> {a.place}</p>}
      {a.note && <p className="mt-1 text-sm italic text-court-100">« {a.note} »</p>}
      <p className="mt-2 text-sm text-court-200">✅ {yes.length} présent{yes.length > 1 ? 's' : ''} · ❌ {no.length} absent{no.length > 1 ? 's' : ''}{me.isAdmin ? ` · ${none.length} sans réponse` : ''}</p>
      {canAnswer && (
        <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Ma présence">
          {([['yes', '✅ Je viens'], ['no', '❌ Je ne viens pas']] as const).map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={mine === v}
              onClick={() => { dispatch({ type: 'SET_RSVP', id: a.id, answer: v }); toast(v === 'yes' ? 'Présence confirmée, à bientôt !' : 'C’est noté, merci d’avoir prévenu', v === 'yes' ? 'ok' : 'info'); }}
              className={cx('min-h-[46px] rounded-xl text-sm font-bold', mine === v ? (v === 'yes' ? 'bg-ball text-court-950' : 'bg-white text-court-900') : 'bg-white/10 text-white ring-1 ring-white/30')}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {canAnswer && !mine && <p className="mt-2 text-xs text-ball">Confirme ta présence pour aider l’organisateur !</p>}
      {me.isAdmin && (
        <div className="mt-3 space-y-1 rounded-xl bg-white/10 p-3 text-xs text-court-100">
          <p><b className="text-white">Présents :</b> {yes.length ? names(yes) : '—'}</p>
          <p><b className="text-white">Absents :</b> {no.length ? names(no) : '—'}</p>
          <p><b className="text-white">Sans réponse :</b> {none.length ? names(none) : '—'}</p>
          {onStart ? (
            <Button full variant="ball" className="mt-2" onClick={() => onStart(a)}>⚡ Démarrer avec les {yes.length} présents</Button>
          ) : (
            <button onClick={() => go('session')} className="mt-2 min-h-[40px] w-full rounded-xl bg-ball text-sm font-bold text-court-950">Gérer l’animation</button>
          )}
        </div>
      )}
    </div>
  );
}

/** Accueil : animations à venir. */
export function AnimationsHome() {
  const { state } = useStore();
  const list = upcomingAnimations(state).filter((a) => !a.sessionId);
  if (!list.length) return null;
  return <div className="mt-4 space-y-3">{list.map((a) => <AnimationCard key={a.id} a={a} />)}</div>;
}

/** Admin : programmer (ou modifier) une animation flash. */
export function PlanAnimation({ initial, onDone }: { initial?: PlannedAnimation; onDone?: () => void }) {
  const { dispatch } = useStore();
  const { toast } = useUi();
  const def = (() => {
    const d = new Date(Date.now() + 2 * 86400000);
    d.setHours(14, 0, 0, 0);
    return d.toISOString();
  })();
  const [date, setDate] = useState(toLocalInput(initial?.date ?? def));
  const [place, setPlace] = useState(initial?.place ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const t = new Date(date);
  const ok = date && !Number.isNaN(t.getTime()) && t.getTime() > Date.now() - 3600000;
  return (
    <Card>
      <Field label="Date et heure">
        <input id="anim-date" type="datetime-local" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Lieu (facultatif)">
        <input id="anim-place" className={inputCls} maxLength={60} placeholder="Ex. : courts couverts" value={place} onChange={(e) => setPlace(e.target.value)} />
      </Field>
      <Field label="Message aux joueurs (facultatif)">
        <input id="anim-note" className={inputCls} maxLength={100} placeholder="Ex. : prévoir 1 h 30, raquette et eau" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Button
        full
        variant="ball"
        disabled={!ok}
        onClick={() => {
          dispatch({ type: 'PLAN_ANIMATION', id: initial?.id, date: t.toISOString(), place: place.trim() || undefined, note: note.trim() || undefined });
          toast(initial ? 'Animation modifiée' : 'Animation programmée : les joueurs sont prévenus');
          onDone?.();
        }}
      >
        {initial ? 'Enregistrer' : 'Programmer et prévenir les joueurs'}
      </Button>
      {!ok && date && <p className="mt-2 text-sm font-semibold text-red-600">Choisis une date à venir.</p>}
    </Card>
  );
}

/** Admin : liste des animations programmées (modifier, annuler, démarrer). */
export function PlannedList({ onStart }: { onStart: (a: PlannedAnimation) => void }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const [edit, setEdit] = useState<string | null>(null);
  const list = upcomingAnimations(state).filter((a) => !a.sessionId);
  if (!list.length) return <p className="text-sm text-ink-mute">Aucune animation programmée.</p>;
  return (
    <div className="space-y-3">
      {list.map((a) => (
        <div key={a.id}>
          <AnimationCard a={a} onStart={onStart} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setEdit(edit === a.id ? null : a.id)}>{edit === a.id ? 'Fermer' : 'Modifier'}</Button>
            <ConfirmButton variant="danger" confirmLabel="Confirmer l’annulation" onConfirm={() => { dispatch({ type: 'CANCEL_ANIMATION', id: a.id }); toast('Animation annulée : les inscrits sont prévenus', 'info'); }}>
              Annuler
            </ConfirmButton>
          </div>
          {edit === a.id && <div className="mt-2"><PlanAnimation initial={a} onDone={() => setEdit(null)} /></div>}
        </div>
      ))}
    </div>
  );
}
