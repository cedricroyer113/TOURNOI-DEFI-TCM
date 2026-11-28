import { useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { inTournament, isPlayable } from './categories';
import { MOMENTS, activeLooking, dayLabel, momentLabel, today, tournamentDays } from './dispo';
import { fullName } from './format';
import { IconRackets, IconSearch } from './Icons';
import { Avatar, Button, Sheet, cx, inputCls } from './ui';

/** Liste des « Je cherche un match » encore valables. */
export function LookingList({ compact = false }: { compact?: boolean }) {
  const { state, me, dispatch } = useStore();
  const { openCompose, openPlayer } = useUi();
  const items = state.players
    .filter((p) => (p.id === me.id || (isPlayable(p) && inTournament(p, state.settings))))
    .flatMap((p) => activeLooking(p).map((l) => ({ p, l })))
    .sort((x, y) => x.l.date.localeCompare(y.l.date) || y.l.createdAt.localeCompare(x.l.createdAt));
  if (!items.length) return null;
  return (
    <div className={cx('rounded-2xl bg-ball-soft p-3', compact ? '' : 'mt-3')}>
      <p className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-court-900"><IconSearch size={18} /> Ils cherchent un match</p>
      <ul className="space-y-2">
        {items.slice(0, compact ? 4 : 30).map(({ p, l }) => {
          const mine = p.id === me.id;
          return (
            <li key={l.id} className="flex items-center gap-3 rounded-xl bg-white p-2.5 shadow-card">
              <button onClick={() => openPlayer(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar player={p} size={38} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{mine ? 'Toi' : fullName(p)}</span>
                  <span className="block truncate text-xs font-semibold text-court-700">
                    {dayLabel(l.date)}{l.moment ? ` · ${momentLabel(l.moment).toLowerCase()}` : ''}
                  </span>
                  {l.note && <span className="block truncate text-xs text-ink-mute">« {l.note} »</span>}
                </span>
              </button>
              {mine ? (
                <button onClick={() => dispatch({ type: 'REMOVE_LOOKING', id: l.id })} className="h-10 shrink-0 rounded-xl bg-mist px-3 text-xs font-semibold text-ink-soft">Retirer</button>
              ) : (
                !me.isAdmin && (
                  <button onClick={() => openCompose(p.id)} aria-label={`Défier ${p.firstName}`} className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-ball px-3 text-sm font-bold text-court-950">
                    <IconRackets size={16} /> Défier
                  </button>
                )
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Bouton + formulaire « Je cherche un match ». */
export function LookingButton() {
  const { state, me, dispatch } = useStore();
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  const days = tournamentDays(state.settings);
  const [date, setDate] = useState(today());
  const [moment, setMoment] = useState<string>('');
  const [note, setNote] = useState('');
  if (me.isAdmin || !inTournament(me, state.settings) || !days.length) return null;
  return (
    <>
      <Button full variant="secondary" className="mt-3" onClick={() => { setDate(days[0]); setOpen(true); }}>
        <IconSearch size={18} /> Je cherche un match
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Je cherche un match">
        <p className="mb-3 text-sm text-ink-soft">Ton annonce apparaît en haut de la liste des défis. Les joueurs dispo ce jour-là sont prévenus.</p>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Quel jour ?</p>
        <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Jour">
          {days.slice(0, 21).map((d) => (
            <button key={d} type="button" aria-pressed={date === d} onClick={() => setDate(d)} className={cx('min-h-[44px] shrink-0 rounded-xl px-3 text-sm font-semibold capitalize ring-1', date === d ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
              {dayLabel(d)}
            </button>
          ))}
        </div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Quand ?</p>
        <div className="mb-3 grid grid-cols-4 gap-2" role="group" aria-label="Moment">
          {([['', 'Peu importe'], ...MOMENTS] as const).map(([m, l]) => (
            <button key={m || 'any'} type="button" aria-pressed={moment === m} onClick={() => setMoment(m)} className={cx('min-h-[44px] rounded-xl px-1 text-xs font-semibold ring-1', moment === m ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
              {l}
            </button>
          ))}
        </div>
        <label className="mb-4 block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-mute">Précision (facultatif)</span>
          <input id="looking-note" maxLength={60} className={inputCls} placeholder="Ex. : vers 18 h, court 3" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <Button
          full
          variant="ball"
          onClick={() => {
            dispatch({ type: 'ADD_LOOKING', date, moment: moment || undefined, note: note.trim() || undefined });
            toast('Annonce publiée : les joueurs dispo sont prévenus');
            setOpen(false);
            setNote('');
          }}
        >
          Publier mon annonce
        </Button>
      </Sheet>
    </>
  );
}
