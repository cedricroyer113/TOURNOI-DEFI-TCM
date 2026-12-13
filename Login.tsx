import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { CODE_LENGTH, codeError } from './code';
import { emailOf, errMsg, supabase } from './supabase';
import { GOOGLE_ENABLED } from './config';
import { GoogleG, IconSearch } from './Icons';
import { Avatar, Button, Field, FieldGroup, cx, inputCls } from './ui';
import type { Player } from './types';

interface Found { id: string; first_name: string; last_initial: string; category: string }

const asPlayer = (f: Found) => ({ id: f.id, firstName: f.first_name, lastName: f.last_initial, avatarColor: '#2a9447' }) as Player;
const codeCls = 'h-16 w-full rounded-2xl border-2 border-court-200 bg-white text-center font-display text-4xl font-bold tracking-[0.5em] text-court-900 outline-none placeholder:text-court-200 focus:border-court-500';

function Header() {
  return (
    <div className="court-pattern bg-gradient-to-b from-court-800 to-court-900 px-5 pb-12 pt-[calc(env(safe-area-inset-top)+36px)] text-center text-white">
      <div className="flex justify-center"><img src="./tcm-logo-192.png" alt="Logo Tournoi Défi TCM" width={112} height={112} className="h-28 w-28 rounded-2xl object-contain" /></div>
      <p className="mt-3 font-display text-3xl font-extrabold uppercase italic tracking-wide">Tournoi Défi <span className="text-ball">TCM</span></p>
      <p className="text-sm text-court-100">Tennis Club de Montigny-lès-Cormeilles</p>
    </div>
  );
}

/**
 * Connexion :
 * - choisir son nom puis taper son code de 6 chiffres donné par l'admin ;
 * - ou Google, pour ceux qui l'ont relié dans leur profil (si activé).
 * À la toute première ouverture (aucun joueur), création du compte administrateur.
 */
export function Login() {
  const { authMessage, setAuthMessage } = useStore();
  const [setup, setSetup] = useState<boolean | null>(null);
  const [registering, setRegistering] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Found | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqRef = useRef(0);

  useEffect(() => {
    supabase.rpc('setup_needed').then(({ data, error: e }) => {
      if (e) setError(errMsg(e));
      setSetup(data === true);
    });
    // Retour de Google avec une erreur (ex. compte non relié).
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const desc = params.get('error_description');
    if (desc) {
      setAuthMessage(/signup|not allowed|disabled/i.test(desc)
        ? 'Ce compte Google n’est relié à aucun joueur. Connecte-toi avec ton prénom et ton code, puis relie Google dans ton profil.'
        : desc);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [setAuthMessage]);

  // Recherche du nom (2 lettres minimum).
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setFound([]); return; }
    const n = ++reqRef.current;
    setSearching(true);
    const t = window.setTimeout(async () => {
      const { data, error: e } = await supabase.rpc('login_search', { q: text });
      if (n !== reqRef.current) return;
      setSearching(false);
      if (e) setError(errMsg(e));
      else setFound((data ?? []) as Found[]);
    }, 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const tryCode = async (value: string) => {
    if (!picked || busy) return;
    if (value.length < CODE_LENGTH) return setError(`Le code fait ${CODE_LENGTH} chiffres`);
    setBusy(true);
    setAuthMessage(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: emailOf(picked.id), password: value });
    setBusy(false);
    if (e) {
      setCode('');
      setError(/Invalid login/i.test(e.message) ? 'Code incorrect. Demande ton code à l’administrateur du tournoi.' : errMsg(e));
    }
  };

  const google = async () => {
    setAuthMessage(null);
    const { error: e } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
    if (e) setError(errMsg(e));
  };

  if (setup === null) {
    return (
      <div className="min-h-screen bg-mist"><Header /><p className="mt-10 text-center text-ink-mute">{error ?? 'Chargement…'}</p></div>
    );
  }
  if (setup) return <FirstAdmin />;
  if (registering) return <Register onBack={() => setRegistering(false)} />;

  return (
    <div className="min-h-screen bg-mist">
      <Header />
      <div className="mx-auto -mt-7 max-w-md px-4 pb-10">
        <div className="rounded-3xl bg-white p-5 shadow-card">
          <h1 className="font-display text-2xl font-bold text-court-900">Connexion</h1>
          {authMessage && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{authMessage}</p>}

          {GOOGLE_ENABLED && (
            <>
              <button
                type="button"
                onClick={google}
                className="mt-4 flex min-h-[50px] w-full items-center justify-center gap-3 rounded-xl bg-white font-semibold text-ink ring-1 ring-gray-300 active:scale-[0.99]"
              >
                <GoogleG className="" /> Continuer avec Google
              </button>
              <p className="mt-1 text-center text-xs text-ink-mute">Si tu as relié ton compte Google dans ton profil.</p>
              <div className="my-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                <span className="h-px flex-1 bg-court-100" /> ou avec ton code <span className="h-px flex-1 bg-court-100" />
              </div>
            </>
          )}

          <form className={GOOGLE_ENABLED ? '' : 'mt-4'} onSubmit={(e) => { e.preventDefault(); void tryCode(code); }}>
            {!picked ? (
              <>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-mute">Ton prénom</span>
                  <div className="relative">
                    <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
                    <input id="login-name" autoComplete="off" className={cx(inputCls, 'pl-10')} placeholder="Tape ton prénom ou ton nom" value={q} onChange={(e) => { setQ(e.target.value); setError(null); }} />
                  </div>
                </label>
                <ul className="mt-2 space-y-2">
                  {found.map((x) => (
                    <li key={x.id}>
                      <button type="button" onClick={() => { setPicked(x); setError(null); setCode(''); }} className="flex w-full items-center gap-3 rounded-2xl bg-mist p-2.5 text-left active:scale-[0.99]">
                        <Avatar player={asPlayer(x)} size={38} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{x.first_name} {x.last_initial}</span>
                          <span className="block text-xs text-ink-mute">{x.category}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {q.trim().length >= 2 && !searching && found.length === 0 && <p className="mt-2 text-sm text-ink-mute">Personne à ce nom. Demande à l’administrateur de t’ajouter.</p>}
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 rounded-2xl bg-court-50 p-3">
                  <Avatar player={asPlayer(picked)} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{picked.first_name} {picked.last_initial}</span>
                    <span className="block text-xs text-ink-mute">{picked.category}</span>
                  </span>
                  <button type="button" className="text-sm font-semibold text-court-700" onClick={() => { setPicked(null); setCode(''); setError(null); }}>
                    Pas toi ?
                  </button>
                </div>
                <label className="mt-4 block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-mute">Ton code ({CODE_LENGTH} chiffres)</span>
                  <input
                    id="login-code"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="current-password"
                    autoFocus
                    maxLength={CODE_LENGTH}
                    placeholder="••••••"
                    disabled={busy}
                    className={codeCls}
                    value={code}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
                      setCode(v);
                      setError(null);
                      // Connexion automatique dès le 6e chiffre.
                      if (v.length === CODE_LENGTH) void tryCode(v);
                    }}
                  />
                </label>
                <Button type="submit" full variant="ball" className="mt-3" disabled={code.length < CODE_LENGTH || busy}>{busy ? 'Connexion…' : 'Se connecter'}</Button>
              </>
            )}
            {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
          </form>
        </div>
        <div className="mt-4 rounded-3xl bg-white p-5 text-center shadow-card">
          <p className="font-semibold text-court-900">Pas encore inscrit ?</p>
          <p className="mt-1 text-sm text-ink-mute">Inscris-toi et choisis ton code. L’administrateur validera ton inscription.</p>
          <Button full variant="secondary" className="mt-3" onClick={() => setRegistering(true)}>Je m’inscris</Button>
        </div>
      </div>
    </div>
  );
}

/** Deux champs pour choisir son code de 6 chiffres (avec confirmation). */
function CodeChoice({ code, setCode, confirm, setConfirm }: { code: string; setCode: (v: string) => void; confirm: string; setConfirm: (v: string) => void }) {
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, CODE_LENGTH);
  const cls = 'h-14 w-full rounded-xl border border-court-200 bg-white text-center font-display text-3xl font-bold tracking-[0.4em] outline-none focus:border-court-500';
  return (
    <>
      <Field label={`Choisis ton code (${CODE_LENGTH} chiffres)`}>
        <input id="reg-code" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="new-password" className={cls} value={code} onChange={(e) => setCode(digits(e.target.value))} />
      </Field>
      <Field label="Retape ton code">
        <input id="reg-code2" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete="new-password" className={cls} value={confirm} onChange={(e) => setConfirm(digits(e.target.value))} />
      </Field>
      <p className="-mt-1 mb-4 text-xs text-ink-mute">Un code facile à retenir pour toi, mais pas 111111 ni 123456. Ne le donne à personne.</p>
    </>
  );
}

const codeProblem = (code: string, confirm: string) => codeError(code) ?? (code !== confirm ? 'Les deux codes ne sont pas identiques' : null);

/** Inscription d'un joueur : il choisit son code ; l'admin valide ensuite. */
function Register({ onBack }: { onBack: () => void }) {
  const [cats, setCats] = useState<string[]>([]);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [sex, setSex] = useState<'M' | 'F' | ''>('');
  const [category, setCategory] = useState('');
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('public_categories').then(({ data }) => setCats((data as string[] | null) ?? []));
  }, []);

  const submit = async () => {
    const problem = !first.trim() || !last.trim() ? 'Prénom et nom obligatoires' : !sex ? 'Choisis ton genre' : !category ? 'Choisis ta catégorie' : codeProblem(code, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('register_player', { first_name: first.trim(), last_name: last.trim(), sex, category, code });
    if (e) { setBusy(false); return setError(errMsg(e)); }
    const { error: e2 } = await supabase.auth.signInWithPassword({ email: emailOf(data as string), password: code });
    setBusy(false);
    if (e2) setError(errMsg(e2));
  };

  return (
    <div className="min-h-screen bg-mist">
      <Header />
      <div className="mx-auto -mt-7 max-w-md px-4 pb-10">
        <div className="rounded-3xl bg-white p-5 shadow-card">
          <h1 className="font-display text-2xl font-bold text-court-900">Inscription</h1>
          <p className="mb-4 mt-1 text-sm text-ink-soft">Tu pourras jouer dès que l’administrateur aura validé ton inscription.</p>
          <Field label="Prénom"><input id="reg-first" className={inputCls} autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
          <Field label="Nom"><input id="reg-last" className={inputCls} autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} /></Field>
          <FieldGroup label="Genre">
            <div className="grid grid-cols-2 gap-2">
              {([['M', 'Garçon / homme'], ['F', 'Fille / femme']] as const).map(([v, l]) => (
                <button key={v} type="button" onClick={() => setSex(v)} className={cx('min-h-[44px] rounded-xl text-sm font-semibold ring-1', sex === v ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>{l}</button>
              ))}
            </div>
          </FieldGroup>
          <Field label="Catégorie d’âge">
            <select id="reg-cat" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Choisis…</option>
              {cats.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <CodeChoice code={code} setCode={setCode} confirm={confirm} setConfirm={setConfirm} />
          {error && <p className="mb-3 text-sm font-semibold text-red-600">{error}</p>}
          <Button full variant="ball" disabled={busy} onClick={() => void submit()}>{busy ? 'Envoi…' : 'Envoyer mon inscription'}</Button>
          <Button full variant="ghost" className="mt-2" onClick={onBack}>J’ai déjà un code : me connecter</Button>
        </div>
      </div>
    </div>
  );
}

/** Inscription envoyée, en attente de l'admin. */
export function Pending() {
  const { refresh } = useStore();
  return (
    <div className="min-h-screen bg-mist">
      <Header />
      <div className="mx-auto -mt-7 max-w-md px-4 pb-10">
        <div className="rounded-3xl bg-white p-6 text-center shadow-card">
          <p className="text-5xl">⏳</p>
          <h1 className="mt-2 font-display text-2xl font-bold text-court-900">Inscription envoyée</h1>
          <p className="mt-2 text-sm text-ink-soft">L’administrateur du tournoi doit valider ton inscription. Dès que c’est fait, l’appli s’ouvre toute seule.</p>
          <p className="mt-2 text-sm text-ink-soft">Garde bien ton code : c’est lui qui te permettra de te connecter.</p>
          <Button full className="mt-5" onClick={refresh}>Vérifier maintenant</Button>
          <Button full variant="ghost" className="mt-2" onClick={() => void supabase.auth.signOut()}>Se déconnecter</Button>
        </div>
      </div>
    </div>
  );
}

/** Toute première ouverture de l'appli : création du compte de l'administrateur (qui ne joue pas). */
function FirstAdmin() {
  const { toast } = useUi();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    const problem = !first.trim() || !last.trim() ? 'Prénom et nom obligatoires' : codeProblem(code, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('setup_admin', { first_name: first.trim(), last_name: last.trim(), sex: 'M', category: 'Adultes', code });
    if (e) { setBusy(false); return setError(errMsg(e)); }
    const { error: e2 } = await supabase.auth.signInWithPassword({ email: emailOf(data as string), password: code });
    setBusy(false);
    if (e2) setError(errMsg(e2));
    else toast(`Bienvenue ${first.trim()} !`);
  };

  return (
    <div className="min-h-screen bg-mist">
      <Header />
      <div className="mx-auto -mt-7 max-w-md px-4 pb-10">
        <div className="rounded-3xl bg-white p-5 shadow-card">
          <h1 className="font-display text-2xl font-bold text-court-900">Première installation</h1>
          <p className="mb-4 mt-1 text-sm text-ink-soft">Crée le compte de l’<b>administrateur</b> du tournoi. L’administrateur gère le tournoi mais ne joue pas : il n’apparaît ni dans les matchs ni dans les classements.</p>
          <Field label="Prénom"><input id="setup-first" className={inputCls} value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
          <Field label="Nom"><input id="setup-last" className={inputCls} value={last} onChange={(e) => setLast(e.target.value)} /></Field>
          <CodeChoice code={code} setCode={setCode} confirm={confirm} setConfirm={setConfirm} />
          {error && <p className="mb-3 text-sm font-semibold text-red-600">{error}</p>}
          <Button full variant="ball" disabled={busy} onClick={() => void create()}>{busy ? 'Création…' : 'Créer le compte administrateur'}</Button>
        </div>
      </div>
    </div>
  );
}
