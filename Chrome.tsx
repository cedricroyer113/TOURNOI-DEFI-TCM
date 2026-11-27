import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import type { NotifType, Tab } from './types';
import { fmtAgo } from './format';
import {
  Ball, IconAlert, IconBell, IconChat, IconCalendar, IconCheck, IconHome, IconMegaphone, IconRackets, IconTrophy, IconUser, IconWifiOff,
} from './Icons';
import { Sheet, cx } from './ui';

export function Header() {
  const { state } = useStore();
  const { setNotifOpen, go, openChat } = useUi();
  const unread = state.notifications.filter((n) => n.userId === state.currentUserId && !n.read).length;
  const unreadMsg = state.messages.filter((m) => m.toId === state.currentUserId && !m.readAt).length;
  return (
    <header className="sticky top-0 z-30 bg-court-800 pt-[env(safe-area-inset-top)] text-white shadow-md">
      <div className="mx-auto flex h-14 max-w-lg items-center gap-2.5 px-4">
        <button onClick={() => go('home')} className="flex items-center gap-2.5" aria-label="Accueil">
          <Ball size={30} />
          <span className="font-display text-[22px] font-extrabold uppercase italic leading-none tracking-wide">
            Tournoi Défi <span className="text-ball">TCM</span>
          </span>
        </button>
        <button
          onClick={() => { openChat(null); go('messages'); }}
          className="relative ml-auto flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
          aria-label={`Messages${unreadMsg ? `, ${unreadMsg} non lus` : ''}`}
        >
          <IconChat />
          {unreadMsg > 0 && (
            <span className="absolute right-1 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ball px-1 text-[11px] font-bold text-court-950">
              {unreadMsg}
            </span>
          )}
        </button>
        <button
          onClick={() => setNotifOpen(true)}
          className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
          aria-label={`Notifications${unread ? `, ${unread} non lues` : ''}`}
        >
          <IconBell />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ball px-1 text-[11px] font-bold text-court-950">
              {unread}
            </span>
          )}
        </button>
      </div>
      <OfflineBanner />
    </header>
  );
}

function OfflineBanner() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div className="flex items-center justify-center gap-2 bg-ball px-4 py-1.5 text-sm font-semibold text-court-950">
      <IconWifiOff size={16} /> Pas de connexion — les données affichées peuvent ne pas être à jour.
    </div>
  );
}

const TABS: { id: Tab; label: string; Icon: typeof IconHome }[] = [
  { id: 'home', label: 'Accueil', Icon: IconHome },
  { id: 'ranking', label: 'Classement', Icon: IconTrophy },
  { id: 'challenges', label: 'Défis', Icon: IconRackets },
  { id: 'matches', label: 'Matchs', Icon: IconCalendar },
  { id: 'profile', label: 'Profil', Icon: IconUser },
];

export function BottomNav() {
  const { screen, go } = useUi();
  const { state } = useStore();
  const me = state.currentUserId;
  const badges: Partial<Record<Tab, number>> = {
    challenges: state.challenges.filter((c) => c.toId === me && c.status === 'pending').length,
    matches: state.matches.filter(
      (m) =>
        (m.playerA === me || m.playerB === me) &&
        ((m.status === 'result_pending' && m.enteredBy !== me) || (m.status === 'to_schedule' && m.proposal && m.proposal.by !== me)),
    ).length,
  };
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-court-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-lg">
        {TABS.map(({ id, label, Icon }) => {
          const active = screen === id || (id === 'profile' && (screen === 'admin' || screen === 'session'));
          return (
            <button
              key={id}
              onClick={() => go(id)}
              className={cx('relative flex min-h-[62px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', active ? 'text-court-800' : 'text-ink-mute')}
              aria-current={active ? 'page' : undefined}
            >
              {active && <motion.span layoutId="navpill" className="absolute top-1.5 h-8 w-14 rounded-full bg-ball/60" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative">
                <Icon size={23} />
                {!!badges[id] && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{badges[id]}</span>
                )}
              </span>
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function Toasts() {
  const { toasts } = useUi();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-[60] flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            className={cx(
              'flex max-w-md items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold shadow-lift',
              t.tone === 'warn' ? 'bg-red-600 text-white' : t.tone === 'info' ? 'bg-ink text-white' : 'bg-court-800 text-white',
            )}
          >
            {t.tone === 'warn' ? <IconAlert size={18} /> : <IconCheck size={18} className="text-ball" />}
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

const notifIcon: Record<NotifType, typeof IconBell> = {
  challenge_received: IconRackets,
  challenge_answered: IconRackets,
  date_proposed: IconCalendar,
  match_confirmed: IconCheck,
  result_to_validate: IconAlert,
  ranking_changed: IconTrophy,
  announcement: IconMegaphone,
  dispute: IconAlert,
  account: IconUser,
};

export function NotificationCenter() {
  const { state, dispatch } = useStore();
  const { notifOpen, setNotifOpen, go } = useUi();
  const list = state.notifications.filter((n) => n.userId === state.currentUserId).sort((a, b) => b.date.localeCompare(a.date));
  const unread = list.some((n) => !n.read);
  return (
    <Sheet open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
      <div className="mb-3 flex justify-end">
        {unread && (
          <button className="text-sm font-semibold text-court-700" onClick={() => dispatch({ type: 'READ_ALL_NOTIFS' })}>
            Tout marquer comme lu
          </button>
        )}
      </div>
      {list.length === 0 && <p className="py-10 text-center text-ink-mute">Aucune notification.</p>}
      <ul className="space-y-2">
        {list.map((n) => {
          const Icon = notifIcon[n.type];
          return (
            <li key={n.id}>
              <button
                className={cx('flex w-full items-start gap-3 rounded-2xl p-3 text-left', n.read ? 'bg-white/60' : 'bg-white shadow-card')}
                onClick={() => {
                  dispatch({ type: 'READ_NOTIF', id: n.id });
                  setNotifOpen(false);
                  if (n.target) go((n.type === 'dispute' || n.type === 'account') && n.target === 'profile' ? 'admin' : n.target);
                }}
              >
                <span className={cx('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full', n.read ? 'bg-gray-100 text-ink-mute' : 'bg-court-100 text-court-700')}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cx('font-semibold', n.read ? 'text-ink-soft' : 'text-ink')}>{n.title}</span>
                    {!n.read && <span className="h-2 w-2 rounded-full bg-court-500" />}
                  </span>
                  <span className="block text-sm text-ink-soft">{n.body}</span>
                  <span className="text-xs text-ink-mute">{fmtAgo(n.date)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
