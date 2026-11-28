import { useMemo, useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import type { FlashSession, HandicapPick, Match, Player } from './types';
import { fmtShort, fmtTime, fullName } from './format';
import { groupOf, inTournament, isPlayable } from './categories';
import { tbTarget } from './rules';
import { PlanAnimation, PlannedList, answersOf } from './Animations';
import { IconBack, IconBolt, IconClose, IconSearch } from './Icons';
import { Avatar, Button, Card, ConfirmButton, Empty, SectionTitle, Sheet, cx, inputCls } from './ui';

type Fmt = 'tb7' | 'tb10';

/** Animation flash : saisie rapide de matchs flash par l'animateur, validés tout de suite. */
export function Session() {
  const { state, me } = useStore();
  const { go } = useUi();
  const active = state.sessions.find((x) => !x.endedAt);
  const [summary, setSummary] = useState<string | null>(null);
  const shown = summary ? state.sessions.find((x) => x.id === summary) : undefined;

  if (!me.isAdmin) {
    return (
      <div className="pt-10 text-center">
        <p className="font-semibold">L’animation flash est réservée aux administrateurs.</p>
        <Button className="mt-4" onClick={() => go('home')}>Retour</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <button onClick={() => go('admin')} aria-label="Retour" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-court-100"><IconBack /></button>
        <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Animation flash</h1>
      </div>
      {shown ? (
        <SessionSummary session={shown} onClose={() => setSummary(null)} />
      ) : active ? (
        <LiveSession session={active} onEnd={(id) => setSummary(id)} />
      ) : (
        <Setup onOpenPast={setSummary} />
      )}
    </div>
  );
}

/* ---------- Sélection des joueurs présents ---------- */

function PlayerPicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const { state, groups } = useStore();
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('all');
  const list = state.players
    .filter((p) => isPlayable(p) && inTournament(p, state.settings))
    .filter((p) => grp === 'all' || groupOf(p) === grp)
    .filter((p) => !q || `${p.firstName} ${p.lastName}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.firstName.localeCompare(b.firstName));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const allIn = list.length > 0 && list.every((p) => selected.includes(p.id));
  const catGroups = groups.filter((g) => !g.startsWith('Général'));
  return (
    <div>
      <div className="relative">
        <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
        <input id="session-search" className={cx(inputCls, 'pl-10')} placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
        {['all', ...catGroups].map((c) => (
          <button key={c} onClick={() => setGrp(c)} className={cx('min-h-[34px] shrink-0 rounded-full px-3 text-xs font-semibold ring-1', grp === c ? 'bg-court-800 text-white ring-court-800' : 'bg-white text-ink-soft ring-court-200')}>
            {c === 'all' ? 'Tous' : c}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-sm">
        <span className="font-semibold text-court-800">{selected.length} présent(s)</span>
        <button
          className="font-semibold text-court-700"
          onClick={() => onChange(allIn ? selected.filter((id) => !list.some((p) => p.id === id)) : [...new Set([...selected, ...list.map((p) => p.id)])])}
        >
          {allIn ? 'Tout décocher' : 'Tout cocher'}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {list.map((p) => {
          const on = selected.includes(p.id);
          return (
            <button
              key={p.id}
              onClick={() => toggle(p.id)}
              aria-pressed={on}
              className={cx('flex min-h-[52px] items-center gap-2 rounded-xl p-2 text-left ring-2', on ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink ring-court-100')}
            >
              <Avatar player={p} size={30} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{p.firstName} {p.lastName[0]}.</span>
                <span className={cx('block truncate text-[11px]', on ? 'text-court-100' : 'text-ink-mute')}>{groupOf(p)}{p.level ? ` · ${p.level}` : ''}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FormatToggle({ value, onChange }: { value: Fmt; onChange: (f: Fmt) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['tb7', 'tb10'] as Fmt[]).map((f) => (
        <button key={f} onClick={() => onChange(f)} className={cx('min-h-[44px] rounded-xl font-bold ring-2', value === f ? 'bg-court-800 text-white ring-court-800' : 'bg-white text-court-800 ring-court-200')}>
          Tie-break {tbTarget(f)}
        </button>
      ))}
    </div>
  );
}

function Setup({ onOpenPast }: { onOpenPast: (id: string) => void }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const [ids, setIds] = useState<string[]>([]);
  const [format, setFormat] = useState<Fmt>('tb10');
  const past = state.sessions.filter((x) => x.endedAt);
  return (
    <div>
      <p className="mt-2 text-sm text-ink-soft">
        Séance avec une partie des joueurs. Tu saisis toi-même les matchs flash à la chaîne : ils sont officiels tout de suite et comptent dans les classements.
      </p>
      <SectionTitle>Animations programmées</SectionTitle>
      <PlannedList
        onStart={(an) => {
          const yes = answersOf(state, an).yes.map((p) => p.id);
          if (yes.length < 2) return toast('Il faut au moins 2 joueurs présents : coche-les ci-dessous', 'warn');
          dispatch({ type: 'START_SESSION', format, playerIds: yes, animationId: an.id });
          toast(`Animation démarrée avec ${yes.length} joueurs`);
        }}
      />
      <details className="mt-3 rounded-2xl bg-white p-3 shadow-card">
        <summary className="cursor-pointer font-semibold text-court-800">📅 Programmer une nouvelle animation</summary>
        <p className="mb-2 mt-2 text-sm text-ink-soft">Les joueurs du tournoi reçoivent une notification et confirment leur présence. L’animation apparaît dans l’agenda.</p>
        <PlanAnimation />
      </details>

      <SectionTitle>Démarrer maintenant</SectionTitle>
      <SectionTitle>1. Format</SectionTitle>
      <FormatToggle value={format} onChange={setFormat} />
      <SectionTitle>2. Joueurs présents</SectionTitle>
      <PlayerPicker selected={ids} onChange={setIds} />
      <div className={cx(ids.length >= 2 && 'sticky bottom-[calc(env(safe-area-inset-bottom)+72px)] z-10', 'mt-4')}>
        <Button full variant="ball" className="shadow-lift" disabled={ids.length < 2} onClick={() => { dispatch({ type: 'START_SESSION', format, playerIds: ids }); toast('Animation démarrée'); }}>
          <IconBolt size={18} /> Démarrer avec {ids.length} joueur{ids.length > 1 ? 's' : ''}
        </Button>
      </div>
      {past.length > 0 && (
        <>
          <SectionTitle>Animations précédentes</SectionTitle>
          <div className="space-y-2">
            {past.map((x) => (
              <Card key={x.id} onClick={() => onOpenPast(x.id)}>
                <p className="font-semibold">{x.name}</p>
                <p className="text-xs text-ink-mute">{state.matches.filter((m) => m.sessionId === x.id).length} matchs · {x.playerIds.length} joueurs</p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Séance en cours ---------- */

function LiveSession({ session, onEnd }: { session: FlashSession; onEnd: (id: string) => void }) {
  const { state, dispatch, player } = useStore();
  const { toast } = useUi();
  const target = tbTarget(session.format);
  const present = session.playerIds.map((id) => player(id)).filter((p): p is Player => !!p);
  const matches = state.matches.filter((m) => m.sessionId === session.id).sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''));
  const count = useMemo(() => {
    const c = new Map<string, number>();
    matches.forEach((m) => [m.playerA, m.playerB].forEach((id) => c.set(id, (c.get(id) ?? 0) + 1)));
    return c;
  }, [matches]);

  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [loserPts, setLoserPts] = useState<number | null>(null);
  /** Un défi par joueur (facultatif). */
  const [defis, setDefis] = useState<Record<string, string>>({});
  const [editPlayers, setEditPlayers] = useState(false);
  const [ids, setIds] = useState(session.playerIds);

  const flashDefis = state.settings.handicaps.filter((h) => h.kind === 'flash');
  const reset = () => { setA(null); setB(null); setWinner(null); setLoserPts(null); setDefis({}); };

  const pick = (id: string) => {
    if (id === a) { setA(null); setWinner(null); setDefis({}); return; }
    if (id === b) { setB(null); setWinner(null); setDefis({}); return; }
    if (!a) setA(id);
    else if (!b) setB(id);
    else { setB(id); setWinner(null); setDefis({}); }
  };

  // Paire auto : ceux qui ont le moins joué, en évitant de rejouer le même adversaire.
  const autoPair = () => {
    if (present.length < 2) return;
    const shuffled = [...present].sort(() => Math.random() - 0.5).sort((x, y) => (count.get(x.id) ?? 0) - (count.get(y.id) ?? 0));
    const first = shuffled[0];
    const met = new Set(matches.filter((m) => m.playerA === first.id || m.playerB === first.id).map((m) => (m.playerA === first.id ? m.playerB : m.playerA)));
    const second = shuffled.slice(1).find((p) => !met.has(p.id)) ?? shuffled[1];
    setA(first.id); setB(second.id); setWinner(null); setLoserPts(null); setDefis({});
  };

  // Tire un défi au hasard pour un joueur, différent de celui de l'autre joueur si possible.
  const randomFor = (pid: string, current: Record<string, string>) => {
    const other = Object.entries(current).find(([k]) => k !== pid)?.[1];
    const pool = flashDefis.filter((h) => h.id !== other && h.id !== current[pid]);
    const list = pool.length ? pool : flashDefis;
    return list[Math.floor(Math.random() * list.length)].id;
  };
  const drawBoth = () => {
    if (!a || !b || !flashDefis.length) return;
    const first = randomFor(a, {});
    setDefis({ [a]: first, [b]: randomFor(b, { [a]: first }) });
  };
  const redraw = (pid: string) => setDefis((cur) => ({ ...cur, [pid]: randomFor(pid, cur) }));
  const removeDefi = (pid: string) => setDefis((cur) => {
    const next = { ...cur };
    delete next[pid];
    return next;
  });

  const loser = winner ? (winner === a ? b : a) : null;
  const winPts = loserPts === null ? null : Math.max(target, loserPts + 2);
  const ready = a && b && winner && loserPts !== null;

  const save = () => {
    if (!ready || !a || !b) return;
    const score = winner === a ? { a: winPts!, b: loserPts! } : { a: loserPts!, b: winPts! };
    const handicaps: HandicapPick[] = Object.entries(defis).map(([by, id]) => ({ id, by }));
    dispatch({ type: 'SESSION_ADD_MATCH', playerA: a, playerB: b, score, handicaps });
    toast(`${player(winner!)?.firstName} bat ${player(loser!)?.firstName} ${winPts}-${loserPts}`);
    reset();
  };

  return (
    <div>
      {/* Bandeau séance */}
      <div className="court-pattern mt-2 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-court-700 to-court-900 p-4 text-white">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-court-100">{session.name}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            <button className="rounded-full bg-white/15 px-3 py-1 font-semibold" onClick={() => dispatch({ type: 'SESSION_FORMAT', format: session.format === 'tb7' ? 'tb10' : 'tb7' })}>
              TB {target} · passer en TB {session.format === 'tb7' ? 10 : 7}
            </button>
            <button className="rounded-full bg-white/15 px-3 py-1 font-semibold" onClick={() => { setIds(session.playerIds); setEditPlayers(true); }}>
              Joueurs ({present.length})
            </button>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-4xl font-extrabold leading-none text-ball">{matches.length}</p>
          <p className="text-xs font-semibold uppercase text-court-200">matchs</p>
        </div>
      </div>

      {/* 1. Joueurs du match */}
      <SectionTitle action={<button onClick={autoPair} className="rounded-full bg-ball px-3 py-1.5 text-sm font-bold text-court-950">🔀 Paire auto</button>}>
        Nouveau match
      </SectionTitle>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {[a, b].map((id, i) => {
          const p = id ? player(id) : undefined;
          const slot = (
            <button
              key={i}
              onClick={() => id && pick(id)}
              className={cx('flex min-h-[64px] flex-col items-center justify-center rounded-2xl p-2 text-center', p ? 'bg-white shadow-card' : 'border-2 border-dashed border-court-300 text-sm text-ink-mute')}
            >
              {p ? (
                <>
                  <span className="truncate font-display text-lg font-bold leading-tight">{p.firstName}</span>
                  <span className="text-[11px] text-ink-mute">{p.level ?? groupOf(p)} · touche pour retirer</span>
                </>
              ) : (
                `Joueur ${i + 1}`
              )}
            </button>
          );
          return i === 0 ? [slot, <span key="vs" className="font-display text-xl font-extrabold text-court-700">VS</span>] : slot;
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {present.map((p) => {
          const sel = p.id === a || p.id === b;
          return (
            <button
              key={p.id}
              onClick={() => pick(p.id)}
              aria-pressed={sel}
              className={cx('flex min-h-[44px] items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-semibold ring-2', sel ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink ring-court-100')}
            >
              <Avatar player={p} size={30} />
              {p.firstName}
              <span className={cx('rounded-full px-1.5 text-[11px] tabular-nums', sel ? 'bg-white/20' : 'bg-mist text-ink-mute')}>{count.get(p.id) ?? 0}</span>
            </button>
          );
        })}
      </div>

      {a && b && (
        <>
          {/* 2. Défis (facultatif) : un pour chaque joueur */}
          <div className="mt-4 rounded-2xl bg-white p-3 shadow-card">
            {Object.keys(defis).length === 0 ? (
              <button onClick={drawBoth} disabled={!flashDefis.length} className="flex w-full items-center justify-center gap-2 py-1 font-semibold text-court-700 disabled:text-ink-mute">
                🎲 {flashDefis.length ? 'Défis au hasard pour les deux joueurs (facultatif)' : 'Aucun défi flash (Admin → Règles)'}
              </button>
            ) : (
              <ul className="space-y-2">
                {[a, b].map((pid) => {
                  const id = defis[pid];
                  return (
                    <li key={pid} className="flex items-center gap-2">
                      <IconBolt size={16} className="shrink-0 text-court-700" />
                      <span className="min-w-0 flex-1 text-sm">
                        <b>{player(pid)?.firstName}</b> : {id ? flashDefis.find((h) => h.id === id)?.label : <span className="text-ink-mute">pas de défi</span>}
                      </span>
                      <button onClick={() => redraw(pid)} aria-label={`Autre défi pour ${player(pid)?.firstName}`} className="h-10 w-10 shrink-0 rounded-xl bg-ball-soft text-lg">🎲</button>
                      {id && (
                        <button onClick={() => removeDefi(pid)} aria-label={`Retirer le défi de ${player(pid)?.firstName}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mist text-ink-mute">
                          <IconClose size={16} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 3. Score */}
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-mute">Qui a gagné ?</p>
          <div className="grid grid-cols-2 gap-2">
            {[a, b].map((id) => (
              <button
                key={id}
                onClick={() => setWinner(id)}
                className={cx('min-h-[56px] rounded-2xl font-display text-xl font-bold ring-2', winner === id ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-court-900 ring-court-200')}
              >
                {player(id)?.firstName}
              </button>
            ))}
          </div>
          {winner && (
            <>
              <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-mute">Points de {player(loser!)?.firstName}</p>
              <div className="grid grid-cols-6 gap-2">
                {Array.from({ length: target + 6 }, (_, n) => n).map((n) => (
                  <button
                    key={n}
                    onClick={() => setLoserPts(n)}
                    className={cx('h-12 rounded-xl font-display text-xl font-bold tabular-nums', loserPts === n ? 'bg-court-700 text-white' : 'bg-white text-court-900 shadow-card')}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+72px)] z-10 mt-4">
            <Button full variant="ball" className="min-h-[56px] text-lg shadow-lift" disabled={!ready} onClick={save}>
              {ready ? `Valider : ${player(winner!)?.firstName} ${winPts}-${loserPts}` : 'Valider le match'}
            </Button>
          </div>
        </>
      )}

      {/* Matchs de la séance */}
      <SectionTitle>Matchs de la séance ({matches.length})</SectionTitle>
      {matches.length === 0 ? (
        <Empty>Aucun match pour l’instant.</Empty>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-court-50">
            {matches.map((m) => <SessionMatchRow key={m.id} m={m} />)}
          </ul>
        </Card>
      )}

      <div className="mt-6">
        <ConfirmButton full variant="danger" confirmLabel="Confirmer : terminer l’animation" onConfirm={() => { dispatch({ type: 'END_SESSION' }); onEnd(session.id); toast('Animation terminée'); }}>
          Terminer l’animation
        </ConfirmButton>
      </div>

      <Sheet open={editPlayers} onClose={() => setEditPlayers(false)} title="Joueurs présents">
        <PlayerPicker selected={ids} onChange={setIds} />
        <Button full className="mt-4" disabled={ids.length < 2} onClick={() => { dispatch({ type: 'SESSION_PLAYERS', playerIds: ids }); setEditPlayers(false); }}>
          Enregistrer ({ids.length})
        </Button>
      </Sheet>
    </div>
  );
}

function SessionMatchRow({ m }: { m: Match }) {
  const { dispatch, player, state } = useStore();
  const { toast } = useUi();
  const w = player(m.winnerId!);
  const l = player(m.winnerId === m.playerA ? m.playerB : m.playerA);
  const hi = Math.max(m.score!.a, m.score!.b);
  const lo = Math.min(m.score!.a, m.score!.b);
  return (
    <li className="flex items-center gap-2 px-3 py-2.5 text-sm">
      <span className="w-11 shrink-0 text-xs tabular-nums text-ink-mute">{m.validatedAt ? fmtTime(m.validatedAt) : ''}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate"><b>{w?.firstName}</b> bat {l?.firstName} <b className="tabular-nums">{hi}-{lo}</b></span>
        {m.handicaps.map((d) => (
          <span key={d.id + d.by} className="block truncate text-xs text-ink-mute">⚡ {player(d.by)?.firstName} : {state.settings.handicaps.find((h) => h.id === d.id)?.short}</span>
        ))}
      </span>
      <ConfirmButton variant="ghost" className="!min-h-[36px] shrink-0 px-2 text-xs" confirmLabel="Supprimer ?" onConfirm={() => { dispatch({ type: 'SESSION_UNDO', matchId: m.id }); toast('Match supprimé', 'info'); }}>
        Annuler
      </ConfirmButton>
    </li>
  );
}

/* ---------- Bilan ---------- */

function SessionSummary({ session, onClose }: { session: FlashSession; onClose: () => void }) {
  const { state, player } = useStore();
  const matches = state.matches.filter((m) => m.sessionId === session.id);
  const rows = session.playerIds
    .map((id) => {
      const mine = matches.filter((m) => m.playerA === id || m.playerB === id);
      const w = mine.filter((m) => m.winnerId === id).length;
      return { id, played: mine.length, w, l: mine.length - w };
    })
    .filter((r) => r.played > 0)
    .sort((x, y) => y.w - x.w || x.l - y.l);
  return (
    <div>
      <Card className="mt-2">
        <p className="font-display text-xl font-bold text-court-900">{session.name}</p>
        <p className="text-sm text-ink-mute">
          {fmtShort(session.startedAt)} · {fmtTime(session.startedAt)}–{session.endedAt ? fmtTime(session.endedAt) : '…'} · {matches.length} matchs · TB {tbTarget(session.format)}
        </p>
      </Card>
      <SectionTitle>Bilan des joueurs</SectionTitle>
      {rows.length === 0 ? (
        <Empty>Aucun match joué.</Empty>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-court-50">
            {rows.map((r, i) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-6 font-display text-lg font-bold text-court-700">{i + 1}</span>
                <Avatar player={player(r.id)} size={32} />
                <span className="min-w-0 flex-1 truncate font-semibold">{fullName(player(r.id))}</span>
                <span className="text-sm tabular-nums text-ink-soft">{r.played} m. · <b className="text-court-800">{r.w} V</b> · {r.l} D</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="mt-3 text-xs text-ink-mute">Ces matchs sont déjà comptés dans les classements (victoire, défaite et bonus fair-play habituels).</p>
      <Button full variant="secondary" className="mt-4" onClick={onClose}>Retour</Button>
    </div>
  );
}
