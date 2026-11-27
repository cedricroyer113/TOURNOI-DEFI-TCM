import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { CODE_LENGTH } from './code';
import { emailOf, errMsg, supabase } from './supabase';
import { GOOGLE_ENABLED } from './config';
import { Ball, GoogleG, IconSearch } from './Icons';
import { Avatar, Button, Field, cx, inputCls } from './ui';
import type { Player } from './types';

interface Found { id: string; first_name: string; last_initial: string; category: string }

const asPlayer = (f: Found) => ({ id: f.id, firstName: f.first_name, lastName: f.last_initial, avatarColor: '#2a9447' }) as Player;
const codeCls = 'h-16 w-full rounded-2xl border-2 border-court-200 bg-white text-center font-display text-4xl font-bold tracking-[0.5em] text-court-900 outline-none placeholder:text-court-200 focus:border-court-500';

function Header() {
  return (
    <div className="court-pattern bg-gradient-to-b from-court-800 to-court-900 px-5 pb-12 pt-[calc(env(safe-area-inset-top)+36px)] text-center text-white">
      <div className="flex justify-center"><Ball size={64} /></div>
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
  if (setup) return <FirstAdmin onDone={() => setSetup(false)} />;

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
        <p className="mt-4 px-2 text-center text-xs text-ink-mute">Tu n’as pas de code ? Demande-le à l’administrateur du tournoi.</p>
      </div>
    </div>
  );
}

/** Toute première ouverture de l'appli : création du compte de l'administrateur. */
function FirstAdmin({ onDone }: { onDone: () => void }) {
  const { toast } = useUi();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [sex, setSex] = useState<'M' | 'F'>('M');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; code: string } | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('setup_admin', { first_name: first.trim(), last_name: last.trim(), sex, category: 'Adultes' });
    setBusy(false);
    if (e) return setError(errMsg(e));
    const row = (data as { player_id: string; code: string }[])[0];
    setResult({ id: row.player_id, code: row.code });
  };

  const login = async () => {
    if (!result) return;
    setBusy(true);
    const { error: e } = await supabase.auth.signInWithPassword({ email: emailOf(result.id), password: result.code });
    setBusy(false);
    if (e) setError(errMsg(e));
    else { toast(`Bienvenue ${first.trim()} !`); onDone(); }
  };

  return (
    <div className="min-h-screen bg-mist">
      <Header />
      <div className="mx-auto -mt-7 max-w-md px-4 pb-10">
        <div className="rounded-3xl bg-white p-5 shadow-card">
          <h1 className="font-display text-2xl font-bold text-court-900">Première installation</h1>
          {!result ? (
            <>
              <p className="mb-4 mt-1 text-sm text-ink-soft">Le tournoi n’a encore aucun joueur. Crée ton compte d’<b>administrateur</b> : tu pourras ensuite ajouter les joueurs.</p>
              <Field label="Prénom"><input id="setup-first" className={inputCls} value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
              <Field label="Nom"><input id="setup-last" className={inputCls} value={last} onChange={(e) => setLast(e.target.value)} /></Field>
              <Field label="Genre">
                <div className="grid grid-cols-2 gap-2">
                  {([['M', 'Homme'], ['F', 'Femme']] as const).map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setSex(v)} className={cx('min-h-[44px] rounded-xl text-sm font-semibold ring-1', sex === v ? 'bg-court-700 text-white ring-court-700' : 'bg-white text-ink-soft ring-court-200')}>{l}</button>
                  ))}
                </div>
              </Field>
              <Button full variant="ball" disabled={!first.trim() || !last.trim() || busy} onClick={create}>{busy ? 'Création…' : 'Créer mon compte administrateur'}</Button>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-soft">Voici ton code de connexion. <b>Note-le maintenant</b> : il ne sera plus affiché (tu pourras le changer dans ton profil).</p>
              <div className="mt-4 rounded-2xl bg-court-800 p-5 text-center text-white">
                <p className="text-xs font-semibold uppercase tracking-wider text-court-200">Ton code</p>
                <p className="code-digits mt-1 select-all font-display text-5xl font-extrabold tracking-[0.25em] text-ball">{result.code}</p>
              </div>
              <Button full variant="ball" className="mt-4" disabled={busy} onClick={login}>Je l’ai noté, me connecter</Button>
            </>
          )}
          {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}
