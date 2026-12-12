import { motion } from 'framer-motion';
import { ChallengeComposer, PlayerSheet } from './Challenge';
import { BottomNav, Header, LiveAlerts, NotificationCenter, Toasts } from './Chrome';
import { Login, Pending } from './Login';
import { Ball } from './Icons';
import { Admin } from './Admin';
import { Challenges } from './Challenges';
import { Home } from './Home';
import { Matches } from './Matches';
import { Profile } from './Profile';
import { Ranking } from './Ranking';
import { Session } from './Session';
import { Messages } from './Messages';
import { StoreProvider, useStore } from './store';
import { UiProvider, useUi } from './uiStore';

const VIEWS = { home: Home, ranking: Ranking, challenges: Challenges, matches: Matches, profile: Profile, admin: Admin, session: Session, messages: Messages };

function Shell() {
  const { screen } = useUi();
  const { status, syncError, clearSyncError } = useStore();
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-court-900 text-court-100">
        <Ball size={56} />
        <p className="font-display text-lg font-bold uppercase tracking-wide">Chargement…</p>
      </div>
    );
  }
  if (status === 'pending') {
    return (
      <>
        <Pending />
        <Toasts />
      </>
    );
  }
  if (status !== 'ready') {
    return (
      <>
        <Login />
        <Toasts />
      </>
    );
  }
  const View = VIEWS[screen];
  return (
    <>
      <Header />
      {syncError && (
        <div role="alert" className="sticky top-0 z-40 flex items-center gap-2 bg-red-600 px-4 py-2 text-sm font-semibold text-white">
          <span className="flex-1">{syncError}</span>
          <button className="rounded-lg bg-white/20 px-2 py-1" onClick={clearSyncError}>OK</button>
        </div>
      )}
      {/* Fondu d'entrée uniquement : une animation de sortie bloquait parfois le changement d'onglet. */}
      <motion.main
        key={screen}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="mx-auto max-w-lg px-4 pb-[calc(env(safe-area-inset-bottom)+92px)] pt-4"
      >
        <View />
      </motion.main>
      <BottomNav />
      <PlayerSheet />
      <ChallengeComposer />
      <NotificationCenter />
      <LiveAlerts />
      <Toasts />
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <UiProvider>
        <div role="status" style={{ position: 'relative', paddingTop: 'env(safe-area-inset-top)', background: '#f59e0b', color: '#111827', textAlign: 'center', fontWeight: 800, paddingBottom: '4px', paddingLeft: '4px', paddingRight: '4px' }}>DEV 1.6 — ENVIRONNEMENT DE TEST</div>
        <Shell />
      </UiProvider>
    </StoreProvider>
  );
}
