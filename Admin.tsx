import { useState, type ReactNode } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import type { ChallengeStatus, Match, Player, RankingMode, Settings } from './types';
import { FORMAT_LABEL, fmtAgo, fmtScore, fmtShort, fullName, toLocalInput } from './format';
import { ADULT, ADULT_ALL, GENERALS, GIRLS, WOMEN, allGroups, groupOf, inGroup, inTournament, isPlayable, participantsLabel } from './categories';
import { isOverdue, scheduleConflict, strongerOf } from './rules';
import { Wheel } from './Wheel';
import { addDays, fmtRange, toDay, tournamentStatus } from './tournament';
import { ArchiveView } from './ArchiveView';
import { LEVELS } from './levels';
import { GoogleG, IconAlert, IconBack, IconPlus, IconShield } from './Icons';
import { errMsg, supabase } from './supabase';
import { codeError } from './code';
import { MatchMeta } from './Meta';
import { ScoreForm } from './MatchCard';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, FieldGroup, SectionTitle, Sheet, challengeLabel, cx, inputCls, matchLabel } from './ui';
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
        <Stat label="Inscriptions à valider" value={state.players.filter((p) => p.pending).length} />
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

/** Saisie d'un code de 6 chiffres choisi par le joueur. */
function CodeInput({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <Field label={label}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        className="h-14 w-full rounded-xl border border-court-200 bg-white text-center font-display text-3xl font-bold tracking-[0.4em] outline-none focus:border-court-500"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
    </Field>
  );
}

/** Code oublié : le joueur choisit un nouveau code, l'admin le tape. */
function NewCode({ player: p, onDone }: { player: Player; onDone: () => void }) {
  const { toast } = useUi();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const err = code.length === 6 ? codeError(code) : null;
  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">Demande à {p.firstName} le nouveau code qu’il ou elle veut, puis tape-le ici. L’ancien code ne marchera plus.</p>
      <CodeInput id="new-code" label="Nouveau code (6 chiffres)" value={code} onChange={setCode} />
      {err && <p className="mb-3 text-sm font-semibold text-red-600">{err}</p>}
      <Button
        full
        disabled={code.length < 6 || !!err || busy}
        onClick={async () => {
          setBusy(true);
          const { error } = await supabase.rpc('admin_set_code', { pid: p.id, code });
          setBusy(false);
          if (error) return toast(errMsg(error), 'info');
          toast(`Nouveau code enregistré pour ${p.firstName}`);
          onDone();
        }}
      >
        Enregistrer le nouveau code
      </Button>
    </div>
  );
}

function PlayerForm({ initial, asAdmin = false, onSaved, onNewCode }: { initial?: Player; asAdmin?: boolean; onSaved: (p: Player) => void; onNewCode: (p: Player) => void }) {
  const { state, dispatch, refresh, me } = useStore();
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [f, setF] = useState<Player>(
    initial ?? {
      id: `p${Date.now().toString(36)}`, firstName: '', lastName: '', category: state.categories[2] ?? state.categories[0], sex: 'M',
      avatarColor: asAdmin ? '#1f3a2b' : '#2a9447', active: true, seed: state.players.length + 1,
      ...(asAdmin ? { isAdmin: true, category: ADULT } : {}),
    },
  );
  // Un administrateur (nouveau ou existant) ne joue pas : pas de niveau ni de catégorie à régler.
  const staff = asAdmin || (!!initial?.isAdmin && !!f.isAdmin);
  const codeErr = !initial && code.length === 6 ? codeError(code) : null;
  const ok = f.firstName.trim() && f.lastName.trim() && (initial || (code.length === 6 && !codeErr));
  return (
    <div>
      <Field label="Prénom"><input id="pf-first" className={inputCls} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
      <Field label="Nom"><input id="pf-last" className={inputCls} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
      <FieldGroup label="Genre">
        <div className="grid grid-cols-2 gap-2">
          {([['M', 'Garçon / homme'], ['F', 'Fille / femme']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setF({ ...f, sex: v })} className={cx('min-h-[44px] rounded-xl text-sm font-semibold ring-1', f.sex === v ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>{l}</button>
          ))}
        </div>
      </FieldGroup>
      {asAdmin && (
        <p className="mb-3 rounded-xl bg-court-50 px-3 py-2 text-sm text-court-900">🛡️ Ce compte pourra gérer le tournoi (joueurs, résultats, règles, messages…). Un administrateur ne joue pas : il n’apparaît ni dans les matchs ni dans les classements.</p>
      )}
      {!staff && (<>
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
      </>)}
      {initial && initial.id !== me.id && (
        <label className="mb-4 flex items-start gap-2 text-sm">
          <input id="pf-admin" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-court-600" checked={!!f.isAdmin} onChange={(e) => setF({ ...f, isAdmin: e.target.checked })} />
          <span><b>Administrateur</b><br /><span className="text-ink-mute">Gère le tournoi mais ne joue pas : n’apparaît plus dans les matchs ni les classements.</span></span>
        </label>
      )}
      {!initial && (
        <>
          <CodeInput id="pf-code" label={asAdmin ? 'Code choisi par le nouvel admin (6 chiffres)' : 'Code choisi par le joueur (6 chiffres)'} value={code} onChange={setCode} />
          {codeErr && <p className="-mt-2 mb-3 text-sm font-semibold text-red-600">{codeErr}</p>}
        </>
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
          const { data: newId, error } = await supabase.rpc('admin_create_player', { player: data, code });
          setBusy(false);
          if (error) return toast(errMsg(error), 'info');
          refresh();
          toast(asAdmin ? `${p.firstName} est administrateur : il se connecte avec son prénom et son code` : `${p.firstName} ajouté : il se connecte avec son prénom et son code`);
          onSaved({ ...p, id: newId as string });
        }}
      >
        {busy ? 'Création…' : initial ? 'Enregistrer' : asAdmin ? 'Créer l’administrateur' : 'Ajouter le joueur'}
      </Button>
      {initial && (
        <Button variant="ghost" full className="mt-2 text-sm" onClick={() => onNewCode(f)}>
          Code oublié ? Enregistrer un nouveau code
        </Button>
      )}
    </div>
  );
}

function Players() {
  const { state, dispatch, me } = useStore();
  const { toast } = useUi();
  const [edit, setEdit] = useState<Player | 'new' | 'newAdmin' | null>(null);
  const [codeFor, setCodeFor] = useState<Player | null>(null);
  const sorted = [...state.players].filter((p) => !p.pending).sort((a, b) => a.lastName.localeCompare(b.lastName));
  const admins = sorted.filter((p) => p.isAdmin);
  const players = sorted.filter((p) => !p.isAdmin);
  const row = (p: Player) => (
    <li key={p.id} className={cx('flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card', !p.active && 'opacity-60')}>
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEdit(p)}>
        <Avatar player={p} size={38} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{fullName(p)} {p.isAdmin && <IconShield size={14} className="inline text-court-600" />}</span>
          <span className="block truncate text-xs text-ink-mute">
            {p.isAdmin ? 'Administrateur' : `${groupOf(p)}${groupOf(p) !== p.category ? ` · ${p.category}` : ''}${p.level ? ` · ${p.level}` : ''}${p.adultRanking ? ' · + adultes' : ''}`}
            {p.google ? ' · Google' : ''}{p.active ? '' : ' · désactivé'}
          </span>
        </span>
      </button>
      {p.id !== me.id && (
        <button
          onClick={() => { dispatch({ type: 'TOGGLE_PLAYER', id: p.id }); toast(p.active ? `${p.firstName} désactivé` : `${p.firstName} réactivé`, 'info'); }}
          className={cx('min-h-[38px] rounded-xl px-3 text-xs font-bold', p.active ? 'bg-gray-100 text-ink-soft' : 'bg-court-100 text-court-800')}
        >
          {p.active ? 'Désactiver' : 'Activer'}
        </button>
      )}
    </li>
  );
  return (
    <div>
      <PendingList />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="ball" onClick={() => setEdit('new')}><IconPlus size={18} /> Joueur</Button>
        <Button variant="secondary" onClick={() => setEdit('newAdmin')}><IconShield size={18} /> Administrateur</Button>
      </div>
      <p className="mt-2 text-xs text-ink-mute">En général, les joueurs s’inscrivent eux-mêmes depuis l’écran de connexion et choisissent leur code. Ici, tu peux aussi ajouter un joueur ou un autre administrateur, avec le code qu’il a choisi.</p>
      <SectionTitle>Administrateurs ({admins.length})</SectionTitle>
      <ul className="space-y-2">{admins.map(row)}</ul>
      <SectionTitle>Joueurs ({players.length})</SectionTitle>
      <ul className="space-y-2">{players.map(row)}</ul>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Ajouter un joueur' : edit === 'newAdmin' ? 'Ajouter un administrateur' : 'Modifier'}>
        {edit && (
          <PlayerForm
            key={typeof edit === 'string' ? edit : edit.id}
            asAdmin={edit === 'newAdmin'}
            initial={typeof edit === 'string' ? undefined : edit}
            onSaved={() => setEdit(null)}
            onNewCode={(p) => { setEdit(null); setCodeFor(p); }}
          />
        )}
      </Sheet>
      <Sheet open={!!codeFor} onClose={() => setCodeFor(null)} title="Nouveau code">
        {codeFor && <NewCode key={codeFor.id} player={codeFor} onDone={() => setCodeFor(null)} />}
      </Sheet>
    </div>
  );
}

/** Inscriptions faites par les joueurs, à valider. */
function PendingList() {
  const { state, refresh } = useStore();
  const { toast } = useUi();
  const [busy, setBusy] = useState<string | null>(null);
  const pending = state.players.filter((p) => p.pending);
  if (!pending.length) return null;
  const act = async (p: Player, ok: boolean) => {
    setBusy(p.id);
    const { error } = await supabase.rpc(ok ? 'admin_approve' : 'admin_reject', { pid: p.id });
    setBusy(null);
    if (error) return toast(errMsg(error), 'info');
    toast(ok ? `${p.firstName} peut jouer !` : `Inscription de ${p.firstName} refusée`, ok ? 'ok' : 'info');
    refresh();
  };
  return (
    <div className="mt-3 rounded-2xl bg-ball-soft p-3">
      <p className="mb-2 font-display text-lg font-bold text-court-900">Inscriptions à valider ({pending.length})</p>
      <ul className="space-y-2">
        {pending.map((p) => (
          <li key={p.id} className="rounded-xl bg-white p-3 shadow-card">
            <div className="flex items-center gap-3">
              <Avatar player={p} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{fullName(p)}</span>
                <span className="block text-xs text-ink-mute">{p.category} · {p.sex === 'F' ? 'fille / femme' : 'garçon / homme'}</span>
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button disabled={busy === p.id} onClick={() => void act(p, true)}>Valider</Button>
              <ConfirmButton variant="danger" confirmLabel="Confirmer le refus" onConfirm={() => void act(p, false)}>Refuser</ConfirmButton>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-mute">Vérifie que c’est bien un joueur du club. Après validation, tu peux corriger sa catégorie ou son niveau dans sa fiche.</p>
    </div>
  );
}

/** Remise à zéro complète du tournoi en cours (sans sauvegarde). */
function ResetTournament() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const nm = state.matches.length;
  const nc = state.challenges.length;
  return (
    <Card>
      <p className="text-sm text-ink-soft">
        Efface <b>tous les matchs</b> (1 h et animations), <b>tous les défis</b> et les séances d’animation : <b>tous les classements repartent de 0</b>. Les joueurs, leurs codes, les réglages, les messages et les tournois sauvegardés sont conservés.
      </p>
      <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
        ⚠️ Rien n’est sauvegardé. Pour garder les classements finaux, utilise plutôt « Créer un nouveau tournoi » plus bas.
      </p>
      <ConfirmButton
        full
        variant="danger"
        className="mt-3"
        disabled={!nm && !nc && !state.sessions.length}
        confirmLabel={`Confirmer : effacer ${nm} match${nm > 1 ? 's' : ''} et ${nc} défi${nc > 1 ? 's' : ''}`}
        onConfirm={() => { dispatch({ type: 'RESET_TOURNAMENT' }); toast('Tournoi remis à zéro : tous les classements repartent de 0', 'info'); }}
      >
        Remettre le tournoi à zéro
      </ConfirmButton>
    </Card>
  );
}

/** Remise à zéro des matchs (et donc des points) des animations flash. */
function ResetFlash() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const n = state.matches.filter((m) => m.sessionId).length;
  const ses = state.sessions.length;
  return (
    <Card>
      <p className="text-sm text-ink-soft">
        Supprime <b>tous les matchs saisis pendant les animations flash</b> ({n} match{n > 1 ? 's' : ''}, {ses} séance{ses > 1 ? 's' : ''}) : leurs points sont retirés des classements. Les défis et matchs d’1 h ne sont pas touchés.
      </p>
      <ConfirmButton
        full
        variant="danger"
        className="mt-3"
        disabled={!n && !ses}
        confirmLabel={`Confirmer : supprimer ${n} match${n > 1 ? 's' : ''} d’animation`}
        onConfirm={() => { dispatch({ type: 'RESET_FLASH' }); toast('Animations flash remises à zéro', 'info'); }}
      >
        Remettre à zéro les animations
      </ConfirmButton>
    </Card>
  );
}

/** Option : le perdant d'un match serré marque plus de points. */
function CloseLossOption() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const s = state.settings;
  const on = !!s.closeLoss;
  const gap = s.closeLossGap ?? 2;
  const pts = s.closeLossPoints ?? 2;
  return (
    <Card>
      <label className="flex items-start gap-3">
        <input
          id="close-loss"
          type="checkbox"
          className="mt-0.5 h-6 w-6 shrink-0 accent-court-600"
          checked={on}
          onChange={(e) => {
            dispatch({ type: 'UPDATE_SETTINGS', patch: { closeLoss: e.target.checked, closeLossGap: gap, closeLossPoints: pts } });
            toast(e.target.checked ? 'Option « défaite serrée » activée pour ce tournoi' : 'Option « défaite serrée » désactivée', 'info');
          }}
        />
        <span>
          <span className="block font-semibold">Activer pour ce tournoi</span>
          <span className="block text-sm text-ink-soft">
            Si le perdant perd avec <b>{gap} jeux d’écart ou moins</b> (ex. 6-4, 6-5), il marque <b>{pts} pts</b> au lieu de {s.pointsLoss}. Les classements sont recalculés tout de suite.
          </span>
        </span>
      </label>
      {on && (
        <div className="mt-3 space-y-1 border-t border-court-50 pt-3">
          <NumberField label="Écart maximum (jeux)" value={gap} min={1} max={6} onChange={(n) => dispatch({ type: 'UPDATE_SETTINGS', patch: { closeLossGap: n } })} />
          <NumberField label="Points pour le perdant" value={pts} min={1} max={5} onChange={(n) => dispatch({ type: 'UPDATE_SETTINGS', patch: { closeLossPoints: n } })} />
        </div>
      )}
    </Card>
  );
}

/** Choix des participants du tournoi : catégories d'âge et genre. */
function Participants() {
  const { state, dispatch } = useStore();
  const s = state.settings;
  const cats = state.categories;
  const open = s.openCategories?.length ? s.openCategories : cats;
  const sex = s.openSex ?? 'all';
  const setCats = (next: string[]) => dispatch({ type: 'UPDATE_SETTINGS', patch: { openCategories: next.length === cats.length ? [] : next } });
  const toggle = (c: string) => {
    const next = open.includes(c) ? open.filter((x) => x !== c) : [...open, c];
    if (next.length) setCats(cats.filter((x) => next.includes(x)));
  };
  const youth = cats.filter((c) => c !== ADULT);
  const count = state.players.filter((p) => isPlayable(p) && inTournament(p, s)).length;
  const presets: [string, string[], 'all' | 'F' | 'M'][] = [
    ['Tout le monde', [], 'all'],
    ['Jeunes', youth, 'all'],
    ['Filles', youth, 'F'],
    ['Adultes', [ADULT], 'all'],
  ];
  return (
    <Card>
      <p className="mb-2 text-sm text-ink-soft">Choisis qui joue ce tournoi. Les autres joueurs gardent leur compte mais n’apparaissent pas dans les classements et ne peuvent pas être défiés.</p>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Raccourcis</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {presets.map(([l, c, g]) => (
          <button key={l} type="button" onClick={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { openCategories: c.length === cats.length ? [] : c, openSex: g } })} className="min-h-[36px] rounded-full bg-court-50 px-3 text-sm font-semibold text-court-800">
            {l}
          </button>
        ))}
      </div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Catégories d’âge</p>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Catégories du tournoi">
        {cats.map((c) => (
          <button key={c} type="button" aria-pressed={open.includes(c)} onClick={() => toggle(c)} className={cx('min-h-[40px] rounded-full px-3 text-sm font-semibold ring-1', open.includes(c) ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-mute ring-court-200 line-through')}>
            {open.includes(c) ? '✓ ' : ''}{c}
          </button>
        ))}
      </div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">Genre</p>
      <div className="mb-3 grid grid-cols-3 gap-2" role="group" aria-label="Genre des participants">
        {([['all', 'Tous'], ['F', 'Filles / femmes'], ['M', 'Garçons / hommes']] as const).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={sex === v} onClick={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { openSex: v } })} className={cx('min-h-[44px] rounded-xl px-1 text-sm font-semibold ring-1', sex === v ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
            {l}
          </button>
        ))}
      </div>
      <p className="rounded-xl bg-ball-soft px-3 py-2 text-sm text-court-900">
        <b>Ce tournoi : {participantsLabel(s, cats)}</b> · {count} joueur{count > 1 ? 's' : ''} participe{count > 1 ? 'nt' : ''}
      </p>
    </Card>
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

function CreateAdminMatch({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const players = state.players.filter(p => !p.isAdmin && isPlayable(p) && inTournament(p,state.settings));
  const [a,setA] = useState('');
  const [b,setB] = useState('');
  const [date,setDate] = useState(toLocalInput(new Date().toISOString()));
  const [place,setPlace] = useState('Court 1');
  const [reserved,setReserved] = useState(false);
  const [draw,setDraw] = useState<string | null>(null);
  const [decision,setDecision] = useState<boolean | null>(null);
  const [locked,setLocked] = useState(false);
  const allowed = state.settings.handicaps.filter(h => h.kind === 'jeu' || h.kind === 'score');
  const needsDraw = allowed.length > 0 && state.settings.maxHandicaps > 0;
  const handicaps = decision && draw ? [{ id: draw, by: strongerOf(state,a,b)?.id ?? a }] : [];
  const m: Match = { id: '', playerA: a, playerB: b, format: 'timed', handicaps, status: 'scheduled' };
  const err = !a || !b || a === b ? 'Choisis deux joueurs différents' : !date ? 'Choisis une date' : scheduleConflict(state,m,date);
  return <div className="space-y-3">
    <Field label="Joueur 1"><select className={inputCls} value={a} disabled={locked} onChange={e => setA(e.target.value)}><option value="">Choisir</option>{players.map(p => <option key={p.id} value={p.id} disabled={p.id === b}>{fullName(p)}</option>)}</select></Field>
    <Field label="Joueur 2"><select className={inputCls} value={b} disabled={locked} onChange={e => setB(e.target.value)}><option value="">Choisir</option>{players.map(p => <option key={p.id} value={p.id} disabled={p.id === a}>{fullName(p)}</option>)}</select></Field>
    <Field label="Date et heure"><input className={inputCls} type="datetime-local" value={date} onChange={e => setDate(e.target.value)} /></Field>
    <Field label="Terrain"><select className={inputCls} value={place} onChange={e => setPlace(e.target.value)}>{['Court 1','Court 2','Court 3','Court couvert','TCM'].map(p => <option key={p}>{p}</option>)}</select></Field>
    <label className="flex items-center gap-2"><input type="checkbox" checked={reserved} onChange={e => setReserved(e.target.checked)} /> Terrain déjà réservé par moi</label>
    <p className="text-sm">Match d’une heure · accord des deux joueurs requis sur place.</p>
    {needsDraw && a && b && a !== b && <div>
      {!locked ? <Button full onClick={() => setLocked(true)}>Préparer le tirage obligatoire</Button> : <Wheel items={allowed} disabledReason={draw ? 'Tirage terminé' : null} onResult={h => setDraw(h.id)} />}
      {draw && decision === null && <div className="grid grid-cols-2 gap-2"><Button onClick={() => setDecision(true)}>Accepter le défi</Button><Button variant="secondary" onClick={() => setDecision(false)}>Refuser le défi</Button></div>}
      {decision !== null && <p>{decision ? 'Défi accepté' : 'Match sans défi bonus'}</p>}
    </div>}
    {err && <p className="text-sm text-red-600">{err}</p>}
    <Button full disabled={!!err || (needsDraw && decision === null)} onClick={() => { dispatch({ type: 'ADMIN_CREATE_MATCH', playerA: a, playerB: b, date: new Date(date).toISOString(), place, reserved, handicaps }); toast('Match créé'); onDone(); }}>Confirmer le match</Button>
  </div>;
}

function AllMatches() {
  const { state } = useStore();
  const [showDone, setShowDone] = useState(false);
  const [create, setCreate] = useState(false);
  const late = (m: Match) => (isOverdue(m, state.settings.confirmHours) || m.status === 'disputed' ? 0 : 1);
  const open = state.matches.filter((m) => m.status !== 'validated').sort((a, b) => late(a) - late(b));
  const done = state.matches.filter((m) => m.status === 'validated').sort((a, b) => (b.validatedAt ?? '').localeCompare(a.validatedAt ?? ''));
  return (
    <div>
      <Button full className="mt-3" onClick={() => setCreate(true)}><IconPlus size={18} /> Créer un match</Button>
      <Sheet open={create} onClose={() => setCreate(false)} title="Créer un match">{create && <CreateAdminMatch onDone={() => setCreate(false)} />}</Sheet>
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
        <div className="mt-4 rounded-2xl border-2 border-dashed border-court-200 p-3">
          <p className="mb-2 font-semibold text-court-900">Ajouter un défi</p>
          <div className="mb-2 grid grid-cols-3 gap-2" role="group" aria-label="Type de défi">
            {([['jeu', 'Jeu', 'avec bonus'], ['score', 'Score', 'avec bonus'], ['flash', 'Flash', 'sans bonus']] as const).map(([v, l, sub]) => (
              <button key={v} type="button" onClick={() => setHcKind(v)} className={cx('min-h-[48px] rounded-xl text-sm font-semibold ring-1', hcKind === v ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>
                {l}<span className={cx('block text-[11px] font-normal', hcKind === v ? 'text-court-100' : 'text-ink-mute')}>{sub}</span>
              </button>
            ))}
          </div>
          <textarea
            id="new-handicap"
            rows={2}
            maxLength={120}
            className={cx(inputCls, 'min-h-[76px] resize-none py-2 leading-snug')}
            placeholder={hcKind === 'score' ? 'Ex. : je commence tous les jeux à 0/40' : hcKind === 'flash' ? 'Ex. : je ne joue que des amorties' : 'Ex. : je joue sans coup droit'}
            value={hc}
            onChange={(e) => setHc(e.target.value)}
          />
          <p className="mb-2 mt-1 text-right text-xs text-ink-mute">{hc.length}/120</p>
          <Button
            full
            disabled={!hc.trim()}
            onClick={() => {
              const label = hc.trim();
              set({ handicaps: [...s.handicaps, { id: `h${Date.now().toString(36)}`, kind: hcKind, label, short: label.length > 24 ? label.slice(0, 22) + '…' : label }] });
              setHc('');
              toast(hcKind === 'score' ? 'Défi de score ajouté' : hcKind === 'flash' ? 'Défi flash ajouté' : 'Défi de jeu ajouté');
            }}
          >
            Ajouter ce défi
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

      <SectionTitle>Remise à zéro du tournoi</SectionTitle>
      <ResetTournament />

      <SectionTitle>Animations flash : remise à zéro</SectionTitle>
      <ResetFlash />

      <SectionTitle>Option du tournoi : défaite serrée</SectionTitle>
      <CloseLossOption />

      <SectionTitle>Participants du tournoi</SectionTitle>
      <Participants />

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
            <p className="text-xs text-ink-mute">{a.start && a.end ? fmtRange(a.start, a.end) : `terminé le ${fmtShort(a.endedAt)}`} · {a.matchCount} matchs · {Object.keys(a.rankings ?? {}).length} classements{a.participants && a.participants !== 'tout le monde' ? ` · ${a.participants}` : ''}</p>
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
