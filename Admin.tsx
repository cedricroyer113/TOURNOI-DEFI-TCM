import { useState, type ReactNode } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import type { ChallengeStatus, Match, Player, RankingMode, Settings } from './types';
import { FORMAT_LABEL, fmtAgo, fmtScore, fmtShort, fullName } from './format';
import { ADULT, ADULT_ALL, GENERALS, GIRLS, WOMEN, allGroups, groupOf, inGroup, isPlayable } from './categories';
import { isOverdue } from './rules';
import { addDays, fmtRange, toDay, tournamentStatus } from './tournament';
import { ArchiveView } from './ArchiveView';
import { LEVELS } from './levels';
import { GoogleG, IconAlert, IconBack, IconPlus, IconShield } from './Icons';
import { errMsg, supabase } from './supabase';
import { MatchMeta } from './Meta';
import { ScoreForm } from './MatchCard';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, SectionTitle, Sheet, challengeLabel, cx, inputCls, matchLabel } from './ui';
import { MODE_LABEL } from './Ranking';

type Section = 'overview' | 'players' | 'categories' | 'challenges' | 'matches' | 'disputes' | 'ranking' | 'news' | 'season';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'overview', label: 'Vue d’ensemble' },
  { id: 'players', label: 'Joueurs' },
  { id: 'disputes', label: 'Litiges' },
  { id: 'matches', label: 'Matchs' },
  { id: 'challenges', label: 'Défis' },
  { id: 'ranking', label: 'Règles' },
  { id: 'categories', label: 'Catégories' },
  { id: 'news', label: 'Annonces' },
  { id: 'season', label: 'Tournoi' },
];

export function Admin() {
  const { me, state } = useStore();
  const { go } = useUi();
  const [section, setSection] = useState<Section>('overview');
  const disputes = state.matches.filter((m) => m.status === 'disputed').length;

  if (!me.isAdmin) {
    return (
      <div className="pt-10 text-center">
        <IconShield size={40} className="mx-auto text-court-300" />
        <p className="mt-3 font-semibold">Accès réservé aux administrateurs.</p>
        <Button className="mt-4" onClick={() => go('profile')}>Retour au profil</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <button onClick={() => go('profile')} aria-label="Retour" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-court-100"><IconBack /></button>
        <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Administration</h1>
      </div>
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={cx('flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1', section === s.id ? 'bg-court-800 text-white ring-court-800' : 'bg-white text-ink-soft ring-court-200')}
          >
            {s.label}
            {s.id === 'disputes' && disputes > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[11px] text-white">{disputes}</span>}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {section === 'overview' && <Overview onGo={setSection} />}
        {section === 'players' && <Players />}
        {section === 'categories' && <Categories />}
        {section === 'challenges' && <AllChallenges />}
        {section === 'matches' && <AllMatches />}
        {section === 'disputes' && <Disputes />}
        {section === 'ranking' && <RankingRules />}
        {section === 'news' && <News />}
        {section === 'season' && <Season />}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'red' }) {
  return (
    <div className="rounded-2xl bg-white p-3 shadow-card">
      <p className="text-xs font-semibold uppercase text-ink-mute">{label}</p>
      <p className={cx('font-display text-3xl font-bold', tone === 'red' ? 'text-red-600' : 'text-court-800')}>{value}</p>
    </div>
  );
}

function Overview({ onGo }: { onGo: (s: Section) => void }) {
  const { state, ranking, player } = useStore();
  const validated = state.matches.filter((m) => m.status === 'validated');
  const answered = state.challenges.filter((c) => c.status !== 'pending' && c.status !== 'cancelled');
  const accepted = answered.filter((c) => c.status !== 'refused');
  const disputes = state.matches.filter((m) => m.status === 'disputed');
  const flash = validated.filter((m) => m.format !== 'timed').length;
  const handicaps = validated.reduce((t, m) => t + m.handicaps.length, 0);
  const mostActive = [...ranking].sort((a, b) => b.played - a.played)[0];
  const mostFp = [...ranking].sort((a, b) => b.fairPlay - a.fairPlay)[0];
  const overdue = state.matches.filter((m) => isOverdue(m, state.settings.confirmHours));
  const { go } = useUi();
  const live = state.sessions.find((x) => !x.endedAt);
  return (
    <div>
      <button onClick={() => go('session')} className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-ball p-3 text-left font-semibold text-court-950">
        <span className="text-xl">⚡</span>
        <span className="flex-1">{live ? `Animation flash en cours (${state.matches.filter((m) => m.sessionId === live.id).length} matchs) : reprendre` : 'Lancer une animation flash'}</span>
      </button>
      {overdue.length > 0 && (
        <button onClick={() => onGo('matches')} className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-ball-soft p-3 text-left ring-1 ring-ball">
          <IconAlert className="text-court-800" />
          <span className="flex-1 font-semibold text-court-900">{overdue.length} score(s) non confirmé(s) depuis plus de {state.settings.confirmHours} h</span>
        </button>
      )}
      {disputes.length > 0 && (
        <button onClick={() => onGo('disputes')} className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-red-50 p-3 text-left ring-1 ring-red-200">
          <IconAlert className="text-red-600" />
          <span className="flex-1 font-semibold text-red-800">{disputes.length} litige(s) à trancher</span>
        </button>
      )}
      <SectionTitle>Statistiques du tournoi</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Joueurs actifs" value={state.players.filter(isPlayable).length} />
        <Stat label="Matchs validés" value={validated.length} />
        <Stat label="Défis en attente" value={state.challenges.filter((c) => c.status === 'pending').length} />
        <Stat label="Scores à confirmer" value={state.matches.filter((m) => m.status === 'result_pending').length} />
        <Stat label="Taux d’acceptation" value={`${answered.length ? Math.round((accepted.length / answered.length) * 100) : 0}%`} />
        <Stat label="Matchs flash" value={`${validated.length ? Math.round((flash / validated.length) * 100) : 0}%`} />
        <Stat label="Défis de jeu relevés" value={handicaps} />
        <Stat label="Points fair-play donnés" value={ranking.reduce((t, r) => t + r.fairPlay, 0)} />
      </div>
      <div className="mt-3 space-y-1 text-sm text-ink-soft">
        {mostActive && <p>Joueur le plus actif : <b>{fullName(player(mostActive.playerId))}</b> ({mostActive.played} matchs)</p>}
        {mostFp && mostFp.fairPlay > 0 && <p>Le plus fair-play : <b>{fullName(player(mostFp.playerId))}</b> ({mostFp.fairPlay} pts)</p>}
        <p>Comptes Google reliés : <b>{state.players.filter((p) => p.google).length}</b> / {state.players.length}</p>
      </div>
    </div>
  );
}

/** Code à transmettre au joueur. Affiché une seule fois : il n'est stocké nulle part en clair. */
function CodeCard({ player: p, code, onDone }: { player: Player; code: string; onDone: () => void }) {
  const { toast } = useUi();
  const copy = () => {
    try {
      navigator.clipboard.writeText(code).then(() => toast('Code copié'), () => toast('Recopie le code à la main', 'info'));
    } catch {
      toast('Recopie le code à la main', 'info');
    }
  };
  return (
    <div>
      <div className="flex items-center gap-3">
        <Avatar player={p} size={48} />
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-bold">{fullName(p)}</p>
          <p className="text-sm text-ink-mute">{groupOf(p)}</p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl bg-court-800 p-5 text-center text-white">
        <p className="text-xs font-semibold uppercase tracking-wider text-court-200">Code de connexion</p>
        <p className="code-digits mt-1 select-all font-display text-5xl font-extrabold tracking-[0.25em] text-ball">{code}</p>
      </div>
      <p className="mt-3 text-sm text-ink-soft">
        Donne ces 6 chiffres à {p.firstName} (de vive voix, par SMS…). Pour se connecter, {p.firstName} tape son prénom, le choisit dans la liste, puis tape le code. Ensuite, s’il a un compte Google, il peut le relier dans son profil pour se connecter en un appui.
      </p>
      <p className="mt-2 text-xs font-semibold text-red-700">Note-le maintenant : il ne sera plus affiché.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={copy}>Copier</Button>
        <Button onClick={onDone}>C’est noté</Button>
      </div>
    </div>
  );
}

function PlayerForm({ initial, onSaved, onNewCode }: { initial?: Player; onSaved: (p: Player, code?: string) => void; onNewCode: (p: Player) => void }) {
  const { state, dispatch, refresh } = useStore();
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Player>(
    initial ?? {
      id: `p${Date.now().toString(36)}`, firstName: '', lastName: '', category: state.categories[2] ?? state.categories[0], sex: 'M',
      avatarColor: '#2a9447', active: true, seed: state.players.length + 1,
    },
  );
  const ok = f.firstName.trim() && f.lastName.trim();
  return (
    <div>
      <Field label="Prénom"><input id="pf-first" className={inputCls} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
      <Field label="Nom"><input id="pf-last" className={inputCls} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
      <Field label="Genre">
        <div className="grid grid-cols-2 gap-2">
          {([['M', 'Garçon / homme'], ['F', 'Fille / femme']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setF({ ...f, sex: v })} className={cx('min-h-[44px] rounded-xl text-sm font-semibold ring-1', f.sex === v ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>{l}</button>
          ))}
        </div>
      </Field>
      <Field label="Niveau de jeu (classement FFT)">
        <select id="pf-level" className={inputCls} value={f.level ?? ''} onChange={(e) => setF({ ...f, level: e.target.value || undefined })}>
          <option value="">Non renseigné</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </Field>
      <Field label="Catégorie d’âge">
        <select id="pf-cat" className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {state.categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <p className="-mt-1 mb-3 text-sm text-court-700">Classé en : <b>{groupOf(f)}</b> et <b>{f.category === ADULT ? ADULT_ALL : GENERALS[0]}</b>{f.adultRanking && f.category !== ADULT ? <> + <b>{ADULT_ALL}</b></> : null}</p>
      {f.category !== ADULT && (
        <label className="mb-4 flex items-start gap-2 rounded-xl bg-ball-soft p-3 text-sm">
          <input id="pf-adult" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-court-600" checked={!!f.adultRanking} onChange={(e) => setF({ ...f, adultRanking: e.target.checked })} />
          <span><b>Joue aussi au classement adultes</b><br /><span className="text-ink-mute">Pour un jeune capable de jouer avec les adultes. Il garde son classement jeunes.</span></span>
        </label>
      )}
      {initial && (
        <label className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <input id="pf-admin" type="checkbox" className="h-5 w-5 accent-court-600" checked={!!f.isAdmin} onChange={(e) => setF({ ...f, isAdmin: e.target.checked })} />
          Administrateur
        </label>
      )}
      {initial?.google && (
        <p className="mb-4 rounded-xl bg-mist px-3 py-2 text-sm text-ink-soft">
          <GoogleG /> Compte Google relié : <b>{initial.google}</b>
        </p>
      )}
      <Button
        full
        disabled={!ok || busy}
        onClick={async () => {
          const p: Player = { ...f, firstName: f.firstName.trim(), lastName: f.lastName.trim() };
          if (initial) {
            dispatch({ type: 'UPSERT_PLAYER', player: p });
            toast('Joueur modifié');
            return onSaved(p);
          }
          // Nouveau joueur : la base crée son compte et son code.
          setBusy(true);
          const { id: _id, code: _c, ...data } = p;
          const { data: rows, error } = await supabase.rpc('admin_create_player', { player: data });
          setBusy(false);
          if (error) return toast(errMsg(error), 'info');
          const row = (rows as { player_id: string; code: string }[])[0];
          refresh();
          onSaved({ ...p, id: row.player_id }, row.code);
        }}
      >
        {busy ? 'Création…' : initial ? 'Enregistrer' : 'Ajouter le joueur'}
      </Button>
      {initial && (
        <ConfirmButton variant="ghost" full className="mt-2 text-sm" confirmLabel="Confirmer : l’ancien code ne marchera plus" onConfirm={() => onNewCode(f)}>
          Code oublié ? Donner un nouveau code
        </ConfirmButton>
      )}
    </div>
  );
}

function Players() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const [edit, setEdit] = useState<Player | 'new' | null>(null);
  const [shown, setShown] = useState<{ player: Player; code: string } | null>(null);
  const sorted = [...state.players].sort((a, b) => a.lastName.localeCompare(b.lastName));
  return (
    <div>
      <Button full variant="ball" className="mt-3" onClick={() => setEdit('new')}><IconPlus size={18} /> Ajouter un joueur</Button>
      <p className="mt-2 text-xs text-ink-mute">Un code de 6 chiffres est créé automatiquement. Tu le donnes au joueur, c’est tout.</p>
      <ul className="mt-3 space-y-2">
        {sorted.map((p) => (
          <li key={p.id} className={cx('flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card', !p.active && 'opacity-60')}>
            <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEdit(p)}>
              <Avatar player={p} size={38} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{fullName(p)} {p.isAdmin && <IconShield size={14} className="inline text-court-600" />}</span>
                <span className="block truncate text-xs text-ink-mute">{groupOf(p)}{groupOf(p) !== p.category ? ` · ${p.category}` : ''}{p.level ? ` · ${p.level}` : ''}{p.adultRanking ? ' · + adultes' : ''}{p.google ? ' · Google' : ''}{p.active ? '' : ' · désactivé'}</span>
              </span>
            </button>
            <button
              onClick={() => { dispatch({ type: 'TOGGLE_PLAYER', id: p.id }); toast(p.active ? `${p.firstName} désactivé` : `${p.firstName} réactivé`, 'info'); }}
              className={cx('min-h-[38px] rounded-xl px-3 text-xs font-bold', p.active ? 'bg-gray-100 text-ink-soft' : 'bg-court-100 text-court-800')}
            >
              {p.active ? 'Désactiver' : 'Activer'}
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Ajouter un joueur' : 'Modifier le joueur'}>
        {edit && (
          <PlayerForm
            key={edit === 'new' ? 'new' : edit.id}
            initial={edit === 'new' ? undefined : edit}
            onSaved={(p, code) => { setEdit(null); if (code) setShown({ player: p, code }); }}
            onNewCode={async (p) => {
              const { data, error } = await supabase.rpc('admin_new_code', { pid: p.id });
              if (error) return toast(errMsg(error), 'info');
              setEdit(null);
              setShown({ player: p, code: data as string });
            }}
          />
        )}
      </Sheet>
      <Sheet open={!!shown} onClose={() => setShown(null)} title="Code du joueur">
        {shown && <CodeCard player={shown.player} code={shown.code} onDone={() => setShown(null)} />}
      </Sheet>
    </div>
  );
}

function Categories() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const [name, setName] = useState('');
  const cats = state.categories;
  const move = (i: number, d: number) => {
    const next = [...cats];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    dispatch({ type: 'SET_CATEGORIES', categories: next });
  };
  return (
    <div>
      <p className="mt-3 text-sm text-ink-soft">
        Catégories d’âge, de la plus jeune à la plus âgée. L’ordre sert au bonus fair-play « {state.settings.ageGapMin} catégories d’âge d’écart ».
      </p>
      <ul className="mt-3 space-y-2">
        {cats.map((c, i) => {
          const n = state.players.filter((p) => p.category === c).length;
          const fixed = c === ADULT;
          return (
            <li key={c} className="flex items-center gap-2 rounded-2xl bg-white p-2 pl-4 shadow-card">
              <span className="flex-1 font-semibold">{c}</span>
              <Badge>{n}</Badge>
              <button aria-label={`Monter ${c}`} disabled={fixed || i === 0} onClick={() => move(i, -1)} className="h-9 w-9 rounded-lg bg-court-50 font-bold text-court-800 disabled:opacity-30">↑</button>
              <button aria-label={`Descendre ${c}`} disabled={fixed || i >= cats.length - 2} onClick={() => move(i, 1)} className="h-9 w-9 rounded-lg bg-court-50 font-bold text-court-800 disabled:opacity-30">↓</button>
              <button
                disabled={n > 0 || fixed}
                className="min-h-[36px] rounded-lg px-2 text-xs font-bold text-red-700 disabled:text-gray-300"
                onClick={() => dispatch({ type: 'SET_CATEGORIES', categories: cats.filter((x) => x !== c) })}
              >
                Suppr.
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex gap-2">
        <input id="new-cat" className={inputCls} placeholder="Nouvelle catégorie (ex. 8 ans)" value={name} onChange={(e) => setName(e.target.value)} />
        <Button
          disabled={!name.trim() || cats.includes(name.trim()) || [GIRLS, WOMEN].includes(name.trim())}
          onClick={() => { dispatch({ type: 'SET_CATEGORIES', categories: [...cats.slice(0, -1), name.trim(), ADULT] }); setName(''); toast('Catégorie ajoutée'); }}
        >
          Ajouter
        </Button>
      </div>
      <p className="mt-2 text-xs text-ink-mute">Une catégorie utilisée ne peut pas être supprimée. « Adultes » reste toujours la dernière.</p>

      <SectionTitle>Classements</SectionTitle>
      <Card>
        <p className="text-sm text-ink-soft">
          Les garçons sont classés par catégorie d’âge, les hommes adultes en <b>Hommes</b>, les filles jusqu’à 18 ans ensemble en <b>Filles</b>, les femmes adultes en <b>Femmes</b>. Jeunes et adultes ont chacun leur classement général. Un jeune peut être ajouté au <b>Général adultes</b> depuis sa fiche joueur.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {allGroups(cats).map((g) => (
            <Badge key={g} tone={GENERALS.includes(g) ? 'dark' : [GIRLS, WOMEN].includes(g) ? 'yellow' : 'green'}>
              {g} · {state.players.filter((p) => isPlayable(p) && inGroup(p, g)).length}
            </Badge>
          ))}
        </div>
      </Card>
    </div>
  );
}

function AllChallenges() {
  const { state, player } = useStore();
  const [filter, setFilter] = useState<ChallengeStatus | 'all'>('all');
  const list = state.challenges.filter((c) => filter === 'all' || c.status === filter).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div>
      <select id="ch-filter" className={cx(inputCls, 'mt-3')} value={filter} onChange={(e) => setFilter(e.target.value as ChallengeStatus | 'all')}>
        <option value="all">Tous les statuts ({state.challenges.length})</option>
        {(Object.keys(challengeLabel) as ChallengeStatus[]).map((s) => (
          <option key={s} value={s}>{challengeLabel[s][0]} ({state.challenges.filter((c) => c.status === s).length})</option>
        ))}
      </select>
      <ul className="mt-3 divide-y divide-court-50 rounded-2xl bg-white shadow-card">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-2 px-3 py-3 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate"><b>{fullName(player(c.fromId))}</b> → {fullName(player(c.toId))}</span>
              <span className="text-xs text-ink-mute">{FORMAT_LABEL[c.format]}{c.handicaps.length ? ` · ${c.handicaps.length} défi(s) de jeu` : ''} · {fmtAgo(c.createdAt)}</span>
            </span>
            <Badge tone={challengeLabel[c.status][1]}>{challengeLabel[c.status][0]}</Badge>
          </li>
        ))}
        {list.length === 0 && <li className="p-4 text-center text-sm text-ink-mute">Aucun défi.</li>}
      </ul>
    </div>
  );
}

function AdminMatchRow({ m }: { m: Match }) {
  const { dispatch, player, state } = useStore();
  const late = isOverdue(m, state.settings.confirmHours);
  const { toast } = useUi();
  const [open, setOpen] = useState(false);
  const [label, tone] = matchLabel[m.status];
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-sm">
          <p className="truncate font-semibold">{fullName(player(m.playerA))}</p>
          <p className="truncate font-semibold">{fullName(player(m.playerB))}</p>
          <p className="mt-1 text-xs text-ink-mute">
            {m.date ? fmtShort(m.date) : 'Sans date'}
            {m.score ? ` · ${fmtScore(m)}` : ''}
            {m.validatedBy === 'admin' ? ' · validé admin' : ''}
          </p>
        </div>
        <span className="flex flex-col items-end gap-1">
          <Badge tone={tone}>{label}</Badge>
          {late && <Badge tone="red">+{state.settings.confirmHours} h</Badge>}
        </span>
      </div>
      <MatchMeta format={m.format} handicaps={m.handicaps} className="mt-2" />
      {m.status === 'result_pending' && m.score && (
        <Button full variant="ball" className="mt-3 min-h-[40px] text-sm" onClick={() => { dispatch({ type: 'ADMIN_SET_RESULT', matchId: m.id, score: m.score! }); toast('Score validé'); }}>
          Valider le score saisi ({fmtScore(m)})
        </Button>
      )}
      {m.disputeNote && <p className="mt-2 rounded-xl bg-red-50 p-2 text-sm italic text-red-800">{player(m.disputedBy ?? '')?.firstName} : « {m.disputeNote} »</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button className="min-h-[40px] text-sm" onClick={() => setOpen(true)}>{m.status === 'validated' ? 'Corriger' : m.score ? 'Valider / corriger' : 'Saisir le score'}</Button>
        {m.status !== 'validated' ? (
          <ConfirmButton variant="danger" className="min-h-[40px] text-sm" confirmLabel="Oui, annuler" onConfirm={() => { dispatch({ type: 'ADMIN_CANCEL_MATCH', matchId: m.id }); toast('Match annulé', 'info'); }}>
            Annuler le match
          </ConfirmButton>
        ) : <span />}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Score officiel">
        <p className="mb-3 text-sm text-ink-soft">Ce score devient immédiatement officiel et met à jour les classements.</p>
        <ScoreForm m={m} submitLabel="Valider le score officiel" onSubmit={(score) => { dispatch({ type: 'ADMIN_SET_RESULT', matchId: m.id, score }); toast('Score officiel enregistré'); setOpen(false); }} />
      </Sheet>
    </Card>
  );
}

function AllMatches() {
  const { state } = useStore();
  const [showDone, setShowDone] = useState(false);
  const late = (m: Match) => (isOverdue(m, state.settings.confirmHours) || m.status === 'disputed' ? 0 : 1);
  const open = state.matches.filter((m) => m.status !== 'validated').sort((a, b) => late(a) - late(b));
  const done = state.matches.filter((m) => m.status === 'validated').sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''));
  return (
    <div>
      <SectionTitle>En cours ({open.length})</SectionTitle>
      <div className="space-y-3">{open.length ? open.map((m) => <AdminMatchRow key={m.id} m={m} />) : <Empty>Aucun match en cours.</Empty>}</div>
      <SectionTitle action={<button className="text-sm font-semibold text-court-700" onClick={() => setShowDone(!showDone)}>{showDone ? 'Masquer' : 'Afficher'}</button>}>
        Validés ({done.length})
      </SectionTitle>
      {showDone && <div className="space-y-3">{done.map((m) => <AdminMatchRow key={m.id} m={m} />)}</div>}
    </div>
  );
}

function Disputes() {
  const { state } = useStore();
  const list = state.matches.filter((m) => m.status === 'disputed');
  return (
    <div>
      <p className="mt-3 text-sm text-ink-soft">Un litige bloque le match jusqu’à ta décision. Saisis le score officiel après avoir échangé avec les deux joueurs.</p>
      <div className="mt-3 space-y-3">{list.length ? list.map((m) => <AdminMatchRow key={m.id} m={m} />) : <Empty>Aucun litige 🎉</Empty>}</div>
    </div>
  );
}

function NumberField({ label, hint, value, onChange, min = 0, max = 20 }: { label: string; hint?: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-ink-mute">{hint}</span>}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        <button aria-label={`${label} : moins`} className="h-10 w-10 rounded-xl bg-court-50 text-xl font-bold text-court-800" onClick={() => onChange(Math.max(min, value - 1))}>−</button>
        <span className="w-8 text-center font-display text-xl font-bold tabular-nums">{value}</span>
        <button aria-label={`${label} : plus`} className="h-10 w-10 rounded-xl bg-court-50 text-xl font-bold text-court-800" onClick={() => onChange(Math.min(max, value + 1))}>+</button>
      </div>
    </div>
  );
}

function RankingRules() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => dispatch({ type: 'UPDATE_SETTINGS', patch });
  const [hc, setHc] = useState('');
  const [hcKind, setHcKind] = useState<'jeu' | 'score' | 'flash'>('jeu');
  const modes: { id: RankingMode; desc: string }[] = [
    { id: 'points', desc: 'Victoire / défaite + points fair-play. Règle retenue par le club.' },
    { id: 'ladder', desc: 'Battre un joueur mieux classé = prendre sa place.' },
    { id: 'championship', desc: 'Nombre de victoires, puis différence de jeux / points.' },
  ];
  return (
    <div>
      <SectionTitle>Points par match</SectionTitle>
      <Card className="divide-y divide-court-50 !py-1">
        <NumberField label="Victoire" value={s.pointsWin} onChange={(n) => set({ pointsWin: n })} />
        <NumberField label="Défaite" hint="Pour encourager à jouer" value={s.pointsLoss} onChange={(n) => set({ pointsLoss: n })} />
      </Card>

      <SectionTitle>Points fair-play</SectionTitle>
      <Card className="divide-y divide-court-50 !py-1">
        <NumberField label="Écart d’âge" hint={`Pour les deux, dès ${s.ageGapMin} catégories d’écart, sauf si le plus jeune a un niveau ≥`} value={s.fpYounger} onChange={(n) => set({ fpYounger: n })} />
        <NumberField label="Écart de catégories minimum" value={s.ageGapMin} min={1} max={5} onChange={(n) => set({ ageGapMin: n })} />
        <NumberField label="Écart de classement FFT" hint={`Pour les deux, à partir de ${s.levelGapMin} classements d’écart`} value={s.fpLevel} onChange={(n) => set({ fpLevel: n })} />
        <NumberField label="Écart de classements minimum" value={s.levelGapMin} min={1} max={10} onChange={(n) => set({ levelGapMin: n })} />
        <NumberField label="Genres différents" hint="Pour les deux joueurs" value={s.fpMixed} onChange={(n) => set({ fpMixed: n })} />
        <NumberField label="Par défi de jeu ou de score relevé" hint="Pour celui qui relève le défi" value={s.fpHandicap} onChange={(n) => set({ fpHandicap: n })} />
        <NumberField label="Maximum par match" hint="Plafond de points fair-play par joueur" value={s.fpMaxPerMatch} min={1} max={10} onChange={(n) => set({ fpMaxPerMatch: n })} />
      </Card>
      <p className="mt-2 text-xs text-ink-mute">Les points fair-play s’ajoutent, que le joueur gagne ou perde. Mettre 0 désactive un bonus.</p>

      <SectionTitle>Confirmation des scores</SectionTitle>
      <Card className="divide-y divide-court-50 !py-1">
        <NumberField label="Délai pour confirmer (heures)" hint="Ensuite, l’admin valide le score" value={s.confirmHours} min={1} max={168} onChange={(n) => set({ confirmHours: n })} />
      </Card>

      <SectionTitle>Formats, défis de jeu et de score</SectionTitle>
      <Card>
        <p className="text-sm text-ink-soft"><b className="text-ink">Match 1 h</b> : le score à la fin de l’heure compte, quel qu’il soit. <b className="text-ink">Match flash</b> : tie-break en 7 ou 10 points. Jeu et Score : match 1 h, avec bonus fair-play. Flash : matchs flash, sans bonus.</p>
        <div className="mt-1 divide-y divide-court-50">
          <NumberField label="Défis max par match" value={s.maxHandicaps} min={0} max={4} onChange={(n) => set({ maxHandicaps: n })} />
        </div>
        <ul className="mt-1 space-y-2">
          {s.handicaps.map((h) => (
            <li key={h.id} className="flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-sm">
              <Badge tone={h.kind === 'score' ? 'blue' : h.kind === 'flash' ? 'gray' : 'yellow'}>{h.kind === 'score' ? 'Score' : h.kind === 'flash' ? 'Flash' : 'Jeu'}</Badge>
              <span className="min-w-0 flex-1">{h.label}</span>
              <button className="min-h-[36px] px-2 text-xs font-bold text-red-700" onClick={() => set({ handicaps: s.handicaps.filter((x) => x.id !== h.id) })}>Suppr.</button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <select id="new-handicap-kind" aria-label="Type de défi" className={cx(inputCls, 'w-24 shrink-0 px-2')} value={hcKind} onChange={(e) => setHcKind(e.target.value as 'jeu' | 'score' | 'flash')}>
            <option value="jeu">Jeu</option>
            <option value="score">Score</option>
            <option value="flash">Flash</option>
          </select>
          <input id="new-handicap" className={inputCls} placeholder={hcKind === 'score' ? 'Ex. : je commence tous les jeux à 0/40' : hcKind === 'flash' ? 'Nouveau défi flash (sans bonus)' : 'Nouveau défi de jeu'} value={hc} onChange={(e) => setHc(e.target.value)} />
          <Button
            disabled={!hc.trim()}
            onClick={() => {
              const label = hc.trim();
              set({ handicaps: [...s.handicaps, { id: `h${Date.now().toString(36)}`, kind: hcKind, label, short: label.length > 24 ? label.slice(0, 22) + '…' : label }] });
              setHc('');
              toast(hcKind === 'score' ? 'Défi de score ajouté' : hcKind === 'flash' ? 'Défi flash ajouté' : 'Défi de jeu ajouté');
            }}
          >
            Ajouter
          </Button>
        </div>
      </Card>

      <SectionTitle>Qui peut défier qui</SectionTitle>
      <Card className="divide-y divide-court-50 !py-1">
        <div className="flex items-center justify-between py-2.5">
          <span className="text-sm font-semibold">N’importe quel joueur</span>
          <input id="any-player" type="checkbox" className="h-5 w-5 accent-court-600" checked={s.maxRankGap === null} onChange={(e) => set({ maxRankGap: e.target.checked ? null : 5 })} />
        </div>
        {s.maxRankGap !== null && <NumberField label="Écart de places max" value={s.maxRankGap} min={1} max={30} onChange={(n) => set({ maxRankGap: n })} />}
        <NumberField label="Défis / matchs en cours max" value={s.maxActive} min={1} max={15} onChange={(n) => set({ maxActive: n })} />
        <NumberField label="Jours avant une revanche" hint="0 = aucune attente" value={s.rematchDelayDays} max={60} onChange={(n) => set({ rematchDelayDays: n })} />
      </Card>

      <SectionTitle>Mode de calcul</SectionTitle>
      <div className="space-y-2">
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => { set({ rankingMode: m.id }); toast(`${MODE_LABEL[m.id]} activé`, 'info'); }}
            className={cx('flex w-full items-start gap-3 rounded-2xl bg-white p-3 text-left shadow-card ring-2', s.rankingMode === m.id ? 'ring-court-600' : 'ring-transparent')}
          >
            <span className={cx('mt-0.5 h-5 w-5 shrink-0 rounded-full border-2', s.rankingMode === m.id ? 'border-court-600 bg-court-600 shadow-[inset_0_0_0_3px_white]' : 'border-gray-300')} />
            <span>
              <span className="block font-semibold">{MODE_LABEL[m.id]}</span>
              <span className="block text-sm text-ink-mute">{m.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function News() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [important, setImportant] = useState(false);
  return (
    <div>
      <Card className="mt-3">
        <Field label="Titre"><input id="news-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Message"><textarea id="news-body" className={cx(inputCls, 'min-h-[90px] py-2')} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <input id="news-important" type="checkbox" className="h-5 w-5 accent-court-600" checked={important} onChange={(e) => setImportant(e.target.checked)} />
          Annonce importante (mise en avant + notification)
        </label>
        <Button full disabled={!title.trim() || !body.trim()} onClick={() => { dispatch({ type: 'ANNOUNCE', title: title.trim(), body: body.trim(), important }); setTitle(''); setBody(''); setImportant(false); toast('Annonce envoyée à tous les joueurs'); }}>
          Envoyer l’annonce
        </Button>
      </Card>
      <SectionTitle>Annonces publiées</SectionTitle>
      <div className="space-y-2">
        {state.announcements.map((a) => (
          <Card key={a.id}>
            <div className="flex items-center gap-2">
              <p className="flex-1 font-semibold">{a.title}</p>
              {a.important && <Badge tone="yellow">Importante</Badge>}
            </div>
            <p className="text-sm text-ink-soft">{a.body}</p>
            <p className="mt-1 text-xs text-ink-mute">{fmtAgo(a.date)}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Season() {
  const { state, dispatch, ranking, player } = useStore();
  const { toast } = useUi();
  const s = state.settings;
  const t = tournamentStatus(s);
  const today = toDay(new Date());
  const [name, setName] = useState(`Tournoi Défi ${new Date().getFullYear()}`);
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(addDays(today, 20));
  const [open, setOpen] = useState<string | null>(null);
  const archive = state.archives.find((x) => x.id === open);
  const datesOk = !!start && !!end && end >= start;
  const tone = t.state === 'live' ? 'bg-court-100 text-court-800' : t.state === 'upcoming' ? 'bg-sky-50 text-sky-800' : 'bg-red-50 text-red-700';
  return (
    <div>
      <SectionTitle>Tournoi en cours</SectionTitle>
      <Card>
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-2xl font-bold text-court-800">{s.seasonName}</p>
          <span className={cx('whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', tone)}>{t.state === 'live' ? 'En cours' : t.state === 'upcoming' ? 'À venir' : 'Terminé'}</span>
        </div>
        <p className="text-sm text-ink-soft">{fmtRange(s.tournamentStart, s.tournamentEnd)} · {t.label}</p>
        {t.state === 'live' && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-court-50">
            <div className="h-full rounded-full bg-court-500" style={{ width: `${(t.day / t.total) * 100}%` }} />
          </div>
        )}
        <p className="mt-2 text-sm text-ink-soft">
          {state.matches.filter((m) => m.status === 'validated').length} matchs validés · leader général : {fullName(player(ranking[0]?.playerId ?? ''))}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Field label="Début">
            <input id="t-start" type="date" className={inputCls} value={s.tournamentStart} onChange={(e) => e.target.value && dispatch({ type: 'UPDATE_SETTINGS', patch: { tournamentStart: e.target.value } })} />
          </Field>
          <Field label="Fin">
            <input id="t-end" type="date" className={inputCls} value={s.tournamentEnd} min={s.tournamentStart} onChange={(e) => e.target.value && dispatch({ type: 'UPDATE_SETTINGS', patch: { tournamentEnd: e.target.value } })} />
          </Field>
        </div>
        <p className="text-xs text-ink-mute">En dehors de ces dates, les joueurs ne peuvent pas lancer de défi.</p>
      </Card>

      <SectionTitle>Créer un nouveau tournoi</SectionTitle>
      <Card>
        <p className="mb-3 text-sm text-ink-soft">
          Les classements de « {s.seasonName} » sont <b>sauvegardés</b> (toutes les catégories et les généraux), puis les défis et matchs repartent de zéro. Les joueurs, leurs codes et les règles sont conservés.
        </p>
        <Field label="Nom du tournoi"><input id="t-name" className={inputCls} placeholder="Ex. : Tournoi Défi 2026" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Début"><input id="t-new-start" type="date" className={inputCls} value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value) setEnd(addDays(e.target.value, 20)); }} /></Field>
          <Field label="Fin"><input id="t-new-end" type="date" className={inputCls} value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <div className="mb-3 flex gap-2">
          {[14, 21].map((d) => (
            <button key={d} onClick={() => setEnd(addDays(start, d - 1))} className="min-h-[36px] rounded-full bg-court-50 px-3 text-sm font-semibold text-court-800">
              {d / 7} semaines
            </button>
          ))}
        </div>
        {!datesOk && <p className="mb-2 text-sm font-semibold text-red-600">La fin doit être après le début.</p>}
        <ConfirmButton
          full
          variant="danger"
          disabled={!name.trim() || !datesOk}
          confirmLabel={`Confirmer : sauvegarder « ${s.seasonName} »`}
          onConfirm={() => { dispatch({ type: 'NEW_TOURNAMENT', name: name.trim(), start, end }); toast(`« ${name.trim()} » créé, classements sauvegardés`); }}
        >
          Sauvegarder et créer le tournoi
        </ConfirmButton>
      </Card>

      <SectionTitle>Tournois sauvegardés</SectionTitle>
      <div className="space-y-2">
        {state.archives.map((a) => (
          <Card key={a.id} onClick={() => setOpen(a.id)}>
            <p className="font-semibold">{a.name}</p>
            <p className="text-xs text-ink-mute">{a.start && a.end ? fmtRange(a.start, a.end) : `terminé le ${fmtShort(a.endedAt)}`} · {a.matchCount} matchs · {Object.keys(a.rankings ?? {}).length} classements</p>
            {a.podium.length > 0 && <p className="mt-1 text-sm">🥇 {a.podium[0]} · 🥈 {a.podium[1]} · 🥉 {a.podium[2]}</p>}
          </Card>
        ))}
        {state.archives.length === 0 && <Empty>Aucun tournoi sauvegardé.</Empty>}
      </div>
      <Sheet open={!!archive} onClose={() => setOpen(null)} title="Classements sauvegardés">
        {archive && <ArchiveView archive={archive} />}
      </Sheet>
    </div>
  );
}
