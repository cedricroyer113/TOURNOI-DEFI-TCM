import { useEffect, useState } from 'react';
import { GOOGLE_ENABLED } from './config';
import { disablePush, enablePush, isIos, isStandalone, pushStatus } from './push';
import { emailOf, errMsg, supabase } from './supabase';
import { useStore } from './store';
import { useUi } from './uiStore';
import { FORMAT_LABEL, fmtScore, fmtShort, fullName } from './format';
import { favsOf, generalsOf, groupOf, ordinal } from './categories';
import { rankHistory } from './rankingCalc';
import { GoogleG, IconBell, IconChevron, IconShield } from './Icons';
import { CODE_LENGTH, codeError } from './code';
import { datesOf, sortKey, today } from './dispo';
import { DispoEditor } from './Dispo';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, SectionTitle, Sheet, cx, inputCls } from './ui';

function RankChart({ points, total }: { points: { date: string; position: number }[]; total: number }) {
  if (points.length < 2) return <Empty>Joue au moins 2 matchs pour voir ta courbe.</Empty>;
  const W = 320;
  const H = 130;
  const px = 24;
  const py = 14;
  const x = (i: number) => px + (i * (W - 2 * px)) / (points.length - 1);
  const y = (pos: number) => py + ((pos - 1) * (H - 2 * py)) / Math.max(1, total - 1);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.position)}`).join(' ');
  const ticks = [...new Set([1, Math.ceil(total / 2), total])];
  return (
    <Card>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label="Évolution du classement dans ta catégorie">
        {ticks.map((r) => (
          <g key={r}>
            <line x1={px} x2={W - px} y1={y(r)} y2={y(r)} stroke="#e3efe6" strokeDasharray="3 4" />
            <text x={2} y={y(r) + 4} fontSize="10" fill="#6f7d74">{r}</text>
          </g>
        ))}
        <path d={`${d} L${x(points.length - 1)},${H - py} L${x(0)},${H - py} Z`} fill="#d8ee3a" opacity="0.25" />
        <path d={d} fill="none" stroke="#1f7a39" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.position)} r={i === points.length - 1 ? 5 : 3.5} fill={i === points.length - 1 ? '#d8ee3a' : '#1f7a39'} stroke="#1f7a39" strokeWidth="2" />
            {(i === 0 || i === points.length - 1) && (
              <text x={x(i)} y={H + 14} fontSize="10" fill="#6f7d74" textAnchor={i === 0 ? 'start' : 'end'}>{fmtShort(p.date)}</text>
            )}
          </g>
        ))}
      </svg>
      <p className="text-center text-xs text-ink-mute">Ta place dans ta catégorie après chaque match (1 = en haut)</p>
    </Card>
  );
}

export function Profile() {
  const { state, me, rankOf, player, dispatch } = useStore();
  const { go } = useUi();
  const [codeOpen, setCodeOpen] = useState(false);
  const group = groupOf(me);
  const groupRows = rankOf(group);
  const row = groupRows.find((r) => r.playerId === me.id);
  const mainGeneral = generalsOf(me)[0];
  const generalRows = rankOf(mainGeneral);
  const general = generalRows.find((r) => r.playerId === me.id)?.position;
  const mine = state.matches
    .filter((m) => m.status === 'validated' && (m.playerA === me.id || m.playerB === me.id))
    .sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''));
  let streak = 0;
  for (const m of mine) {
    if (m.winnerId === me.id) streak++;
    else break;
  }
  const sent = state.challenges.filter((c) => c.fromId === me.id);
  const received = state.challenges.filter((c) => c.toId === me.id);
  const history = rankHistory(me, state.players, state.matches, state.settings, state.categories);
  const handicapsDone = mine.reduce((t, m) => t + m.handicaps.filter((h) => h.by === me.id).length, 0);

  const stats: [string, string | number, string?][] = [
    [`Classement ${group}`, row ? ordinal(row.position) : '–', `sur ${groupRows.length}`],
    [mainGeneral, general ? ordinal(general) : '–', `sur ${generalRows.length}`],
    ['Points', row?.points ?? 0],
    ['Points fair-play', row?.fairPlay ?? 0],
    ['Matchs joués', row?.played ?? 0],
    ['Victoires – défaites', `${row?.wins ?? 0}-${row?.losses ?? 0}`],
    ['% victoires', `${row?.played ? Math.round((row.wins / row.played) * 100) : 0}%`],
    ['Défis de jeu relevés', handicapsDone],
  ];

  return (
    <div>
      <div className="flex items-center gap-4">
        <Avatar player={me} size={72} />
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-extrabold leading-tight text-court-900">{fullName(me)}</h1>
          <div className="mt-1 flex flex-wrap gap-2">
            <Badge tone="green">{group}</Badge>
            {group !== me.category && <Badge>{me.category}</Badge>}
            {me.level && <Badge tone="blue">Niveau {me.level}</Badge>}
            {streak > 1 && <Badge tone="yellow">🔥 {streak} victoires de suite</Badge>}
            {me.adultRanking && <Badge tone="yellow">Classement adultes</Badge>}
            {me.isAdmin && <Badge tone="dark"><IconShield size={12} /> Admin</Badge>}
          </div>
        </div>
      </div>

      {me.isAdmin && (
        <button onClick={() => go('admin')} className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-court-900 p-4 text-left text-white shadow-lift active:scale-[0.99]">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ball text-court-950"><IconShield size={20} /></span>
          <span className="flex-1">
            <span className="block font-semibold">Espace administrateur</span>
            <span className="block text-sm text-court-200">Joueurs, codes, résultats, litiges, règles, tournois…</span>
          </span>
          <IconChevron />
        </button>
      )}
      {me.isAdmin && (
        <button onClick={() => go('session')} className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-ball p-4 text-left text-court-950 shadow-card active:scale-[0.99]">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-court-900 text-ball">⚡</span>
          <span className="flex-1">
            <span className="block font-semibold">Animation flash</span>
            <span className="block text-sm text-court-800">{state.sessions.some((x) => !x.endedAt) ? 'Animation en cours : reprendre la saisie' : 'Saisie rapide des matchs flash d’une séance'}</span>
          </span>
          <IconChevron />
        </button>
      )}

      {!me.isAdmin && (
        <>
      <SectionTitle>Mes statistiques</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="rounded-2xl bg-white p-3 shadow-card">
            <p className="text-xs font-semibold uppercase text-ink-mute">{k}</p>
            <p className="font-display text-3xl font-bold text-court-800">
              {v} {sub && <span className="text-sm font-medium text-ink-mute">{sub}</span>}
            </p>
          </div>
        ))}
      </div>

      <SectionTitle>Évolution du classement</SectionTitle>
      <RankChart points={history} total={groupRows.length} />

      <SectionTitle>Défis</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Card onClick={() => go('challenges')}>
          <p className="text-xs font-semibold uppercase text-ink-mute">Envoyés</p>
          <p className="font-display text-3xl font-bold text-court-800">{sent.length}</p>
          <p className="text-xs text-ink-mute">{sent.filter((c) => c.status === 'pending').length} en attente</p>
        </Card>
        <Card onClick={() => go('challenges')}>
          <p className="text-xs font-semibold uppercase text-ink-mute">Reçus</p>
          <p className="font-display text-3xl font-bold text-court-800">{received.length}</p>
          <p className="text-xs text-ink-mute">{received.filter((c) => c.status === 'refused').length} refusé(s)</p>
        </Card>
      </div>

      <SectionTitle>Historique des matchs</SectionTitle>
      {mine.length === 0 ? (
        <Empty>Aucun match terminé.</Empty>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-court-50">
            {mine.map((m) => {
              const won = m.winnerId === me.id;
              const o = player(m.playerA === me.id ? m.playerB : m.playerA);
              return (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display font-bold', won ? 'bg-court-600 text-white' : 'bg-red-100 text-red-700')}>{won ? 'V' : 'D'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{fullName(o)}</p>
                    <p className="truncate text-xs text-ink-mute">
                      {fmtShort(m.validatedAt!)} · {FORMAT_LABEL[m.format]}
                      {m.handicaps.some((h) => h.by === me.id) ? ' · défi de jeu' : ''}
                      {m.validatedBy === 'admin' ? ' · validé par l’admin' : ''}
                    </p>
                  </div>
                  <span className="font-display text-xl tabular-nums text-ink-soft">{fmtScore(m, me.id)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

        </>
      )}

      {!me.isAdmin && (
        <>
          <SectionTitle>Mes disponibilités</SectionTitle>
          <MyDispo />
        </>
      )}

      <SectionTitle>Mes classements suivis</SectionTitle>
      <FavRankings />

      <SectionTitle>Connexion</SectionTitle>
      {GOOGLE_ENABLED && <GoogleAccount />}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setCodeOpen(true)}>Changer mon code</Button>
        <Button variant="secondary" onClick={() => dispatch({ type: 'LOGOUT' })}>Se déconnecter</Button>
      </div>
      <Sheet open={codeOpen} onClose={() => setCodeOpen(false)} title="Changer mon code">
        <ChangeCode onDone={() => setCodeOpen(false)} />
      </Sheet>

      <SectionTitle>Notifications</SectionTitle>
      <PushCard />

      <p className="mt-6 text-center text-xs text-ink-mute">Tournoi Défi TCM · v1.5.1</p>
    </div>
  );
}

/** Notifications push sur ce téléphone. */
export function PushCard() {
  const { toast } = useUi();
  const [status, setStatus] = useState<'unsupported' | 'denied' | 'on' | 'off' | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const refresh = () => { void pushStatus().then(setStatus); };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const ios = isIos() && !isStandalone();
  const toggle = async () => {
    setBusy(true);
    if (status === 'on') {
      await disablePush();
      setStatus('off');
      toast('Notifications coupées sur ce téléphone', 'info');
    } else {
      const err = await enablePush();
      if (err) toast(err, 'warn');
      else toast('Notifications activées sur ce téléphone 🔔');
      setStatus(await pushStatus());
    }
    setBusy(false);
  };
  return (
    <Card>
      <div className="flex items-center gap-3">
        <IconBell className="shrink-0 text-court-700" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Notifications sur ce téléphone</span>
          <span className="block text-xs text-ink-mute">
            {status === 'on' && 'Activées : défis, matchs, scores, messages…'}
            {status === 'off' && 'Pour être prévenu même quand l’appli est fermée'}
            {status === 'loading' && 'Vérification…'}
            {status === 'denied' && 'Bloquées par le téléphone : autorise-les dans les réglages, pour cette appli ou ce site.'}
            {status === 'unsupported' && (ios ? 'Sur iPhone : ajoute d’abord l’appli à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre-la depuis son icône.' : 'Ce navigateur ne gère pas les notifications.')}
          </span>
        </span>
      </div>
      {(status === 'off' || status === 'on') && <Button full className="mt-3" disabled={busy} onClick={() => void toggle()}>{busy ? 'Vérification…' : status === 'on' ? 'Désactiver les notifications' : 'Autoriser les notifications sur mon téléphone'}</Button>}
      <Button full variant="secondary" className="mt-2" onClick={() => setHelp(true)}>Comment autoriser les notifications ?</Button>
      <Sheet open={help} onClose={() => setHelp(false)} title="Autoriser les notifications">
        {isIos() ? <p className="text-sm">Sur iPhone : installe l’application via Safari (Partager → Sur l’écran d’accueil). Ouvre-la depuis son icône. Dans Réglages → Notifications, sélectionne Tournoi Défi TCM et autorise les notifications si elle apparaît.</p> : <p className="text-sm">Sur Android : appui long sur l’icône Tournoi Défi TCM → Informations sur l’application → Notifications → Autoriser. Dans Chrome, ouvre aussi le site, puis les informations du site à gauche de l’adresse → Autorisations → Notifications → Autoriser.</p>}
        <Button full className="mt-3" disabled={busy} onClick={async () => { setHelp(false); setStatus(await pushStatus()); }}>J’ai vérifié mes réglages</Button>
        <p className="mt-2 text-xs text-ink-mute">Reviens ensuite ici et appuie sur Autoriser les notifications.</p>
      </Sheet>
      <p className="mt-2 text-xs text-ink-mute">À activer sur chaque téléphone ou tablette. Dans l’appli, la cloche 🔔 et les messages 💬 restent toujours disponibles.</p>
    </Card>
  );
}

/** Relier un compte Google (facultatif) pour se connecter en un appui. */
function GoogleAccount() {
  const { me, dispatch } = useStore();
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const back = window.location.origin + window.location.pathname;

  // Au retour de la page Google, on note l'adresse reliée dans la fiche du joueur.
  useEffect(() => {
    supabase.auth.getUserIdentities().then(({ data }) => {
      const g = data?.identities.find((i) => i.provider === 'google');
      const email = (g?.identity_data?.email as string | undefined)?.toLowerCase();
      if (email && email !== me.google) dispatch({ type: 'LINK_GOOGLE', email });
      if (!g && me.google) dispatch({ type: 'UNLINK_GOOGLE' });
    });
  }, [me.google, dispatch]);

  const link = async () => {
    setBusy(true);
    const { error } = await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: back } });
    setBusy(false);
    if (error) toast(errMsg(error), 'info');
  };
  const unlink = async () => {
    const { data } = await supabase.auth.getUserIdentities();
    const g = data?.identities.find((i) => i.provider === 'google');
    if (g) {
      const { error } = await supabase.auth.unlinkIdentity(g);
      if (error) return toast(errMsg(error), 'info');
    }
    dispatch({ type: 'UNLINK_GOOGLE' });
    toast('Compte Google délié', 'info');
  };
  return (
    <Card>
      <div className="flex items-center gap-3">
        <GoogleG className="h-9 w-9 text-base" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Compte Google</p>
          <p className="truncate text-sm text-ink-mute">{me.google ? me.google : 'Facultatif : pour te connecter en un appui'}</p>
        </div>
      </div>
      {me.google ? (
        <ConfirmButton full variant="ghost" className="mt-2 text-sm" confirmLabel="Confirmer : délier Google" onConfirm={() => void unlink()}>
          Délier mon compte Google
        </ConfirmButton>
      ) : (
        <Button full variant="secondary" className="mt-3" disabled={busy} onClick={() => void link()}>Relier mon compte Google</Button>
      )}
      <p className="mt-2 text-xs text-ink-mute">Ton code de 6 chiffres reste valable dans tous les cas.</p>
    </Card>
  );
}

function ChangeCode({ onDone }: { onDone: () => void }) {
  const { me } = useStore();
  const { toast } = useUi();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, CODE_LENGTH);
  const codeInput = 'h-14 w-full rounded-xl border border-court-200 bg-white text-center font-display text-3xl font-bold tracking-[0.4em] outline-none focus:border-court-500';
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const err = codeError(next);
        if (err) return setError(err);
        setBusy(true);
        // On vérifie d'abord le code actuel.
        const check = await supabase.auth.signInWithPassword({ email: emailOf(me.id), password: current });
        if (check.error) { setBusy(false); return setError('Ton code actuel n’est pas bon'); }
        const { error } = await supabase.auth.updateUser({ password: next });
        setBusy(false);
        if (error) return setError(errMsg(error));
        toast('Code modifié');
        onDone();
      }}
    >
      <Field label="Code actuel">
        <input id="code-current" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="current-password" className={codeInput} value={current} onChange={(e) => { setCurrent(digits(e.target.value)); setError(null); }} />
      </Field>
      <Field label={`Nouveau code (${CODE_LENGTH} chiffres)`}>
        <input id="code-new" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="new-password" className={codeInput} value={next} onChange={(e) => { setNext(digits(e.target.value)); setError(null); }} />
      </Field>
      {error && <p className="mb-3 text-sm font-semibold text-red-600">{error}</p>}
      <Button type="submit" full disabled={busy || current.length < CODE_LENGTH || next.length < CODE_LENGTH}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
      <p className="mt-2 text-center text-xs text-ink-mute">Évite les codes trop simples comme 111111 ou 123456.</p>
    </form>
  );
}

/** Disponibilités du joueur pour toute la durée du tournoi : les autres voient quand il peut jouer. */
function MyDispo() {
  const { me, state, dispatch } = useStore();
  const { toast } = useUi();
  const [dates, setDates] = useState<Record<string, string>>(() => datesOf(me, state.settings));
  const [note, setNote] = useState(me.availability?.note ?? '');
  const clean = (d: Record<string, string>) => Object.fromEntries(Object.entries(d).filter(([k]) => k.split('|')[0] >= today()).map(([k, v]) => [k, v.trim()]).sort(([x], [y]) => sortKey(x, y)));
  const changed = JSON.stringify([clean(dates), note.trim()]) !== JSON.stringify([clean(datesOf(me, state.settings)), me.availability?.note ?? ''])
  const count = Object.keys(clean(dates)).length;
  return (
    <Card>
      <p className="mb-1 text-sm text-ink-soft">Coche les créneaux où tu peux jouer pendant le tournoi. Touche ✎ pour ajouter une précision (ex. « après 17 h »).</p>
      <DispoEditor dates={dates} onChange={setDates} settings={state.settings} />
      <label className="mt-3 block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-mute">Précision générale (facultatif)</span>
        <input id="dispo-note" maxLength={80} className={inputCls} placeholder="Ex. : je peux venir à vélo, dispo dès 17 h en semaine…" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+76px)] z-10 -mx-4 mt-3 flex gap-2 border-t border-court-50 bg-white px-4 py-2">
        <Button variant="ghost" className="flex-1 whitespace-nowrap" disabled={!count} onClick={() => setDates({})}>Effacer</Button>
        <Button
          className="flex-[2]"
          disabled={!changed}
          onClick={() => {
            dispatch({ type: 'SET_AVAILABILITY', availability: { dates: clean(dates), note: note.trim() || undefined } });
            toast(`Disponibilités enregistrées (${count} créneau${count > 1 ? 'x' : ''})`);
          }}
        >
          Enregistrer mes dispos
        </Button>
      </div>
    </Card>
  );
}

/** Classements suivis : ils s'affichent en premier, le premier s'ouvre directement. */
function FavRankings() {
  const { me, groups, dispatch } = useStore();
  const favs = favsOf(me, groups);
  const others = groups.filter((g) => !favs.includes(g));
  const set = (next: string[]) => dispatch({ type: 'SET_FAVS', favs: next });
  const up = (i: number) => {
    const next = [...favs];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    set(next);
  };
  return (
    <Card>
      <p className="mb-3 text-sm text-ink-soft">Tes classements suivis s’affichent en premier. Le premier s’ouvre directement dans l’onglet Classement.</p>
      <ul className="space-y-2">
        {favs.map((g, i) => (
          <li key={g} className="flex items-center gap-2 rounded-xl bg-ball-soft px-3 py-2">
            <span className="w-5 text-center font-display font-bold text-court-800">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">★ {g}</span>
            {i > 0 && (
              <button aria-label={`Monter ${g}`} className="h-9 rounded-lg bg-white px-2 text-xs font-bold text-court-800" onClick={() => up(i)}>
                ↑ Monter
              </button>
            )}
            {favs.length > 1 && (
              <button aria-label={`Ne plus suivre ${g}`} className="h-9 w-9 rounded-lg bg-white font-bold text-ink-mute" onClick={() => set(favs.filter((x) => x !== g))}>
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase text-ink-mute">Ajouter</p>
          <div className="flex flex-wrap gap-2">
            {others.map((g) => (
              <button key={g} onClick={() => set([...favs, g])} className="min-h-[36px] rounded-full bg-white px-3 text-sm font-semibold text-court-700 ring-1 ring-court-200">
                ☆ {g}
              </button>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
