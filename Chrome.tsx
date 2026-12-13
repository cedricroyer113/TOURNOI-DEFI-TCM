import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { enablePush, isIos, isStandalone, pushStatus } from './push';
import { useStore } from './store';
import { unreadCounts } from './Messages';
import { useUi } from './uiStore';
import type { NotifType, Tab } from './types';
import { fmtAgo } from './format';
import {
  IconAlert, IconBell, IconChat, IconCalendar, IconCheck, IconHome, IconMegaphone, IconRackets, IconBolt, IconSearch, IconShield, IconTrophy, IconUser, IconWifiOff,
} from './Icons';
import { Sheet, cx } from './ui';

export function Header() {
  const { state } = useStore();
  const { setNotifOpen, go, openChat } = useUi();
  const unread = state.notifications.filter((n) => n.userId === state.currentUserId && !n.read).length;
  const { me } = useStore();
  const unreadMsg = unreadCounts(state, me).total;
  return (
    <header className="sticky top-0 z-30 bg-[#071c39] pt-[env(safe-area-inset-top)] text-white shadow-md">
      <div className="mx-auto flex min-h-[72px] max-w-lg items-center gap-1 px-2">
        <button onClick={() => go('home')} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label="Accueil">
          <img src="./tcm-logo-192.png" alt="" width={52} height={52} className="h-[52px] w-[52px] shrink-0 rounded-xl object-contain" />
          <span className="min-w-0">
            <span className="block font-display text-[17px] font-extrabold uppercase italic leading-tight">Tournoi Défi <span className="text-[#caff19]">TCM</span></span>
            <span className="block text-[10px] leading-tight text-white/90">Tennis Club de Montigny-lès-Cormeilles</span>
          </span>
        </button>
        <button
          onClick={() => { openChat(null); go('messages'); }}
          className="relative ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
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
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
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
  looking: IconSearch,
  admin_match: IconShield,
  animation: IconBolt,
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

/** Petit bandeau sur l'accueil pour activer les notifications push (une fois). */
export function PushBanner() {
  const { toast } = useUi();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let hidden = false;
    try { hidden = localStorage.getItem('tcm-push-banner') === 'non'; } catch { /* ignore */ }
    if (hidden) return;
    void pushStatus().then((st) => setShow(st === 'off' || (st === 'unsupported' && isIos() && !isStandalone())));
  }, []);
  if (!show) return null;
  const hide = () => { try { localStorage.setItem('tcm-push-banner', 'non'); } catch { /* ignore */ } setShow(false); };
  const iosHint = isIos() && !isStandalone();
  return (
    <div className="mt-3 rounded-2xl bg-white p-3 shadow-card">
      <p className="font-semibold text-court-900">🔔 Être prévenu sur ton téléphone ?</p>
      <p className="mt-0.5 text-sm text-ink-soft">
        {iosHint ? 'Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre-la depuis son icône.' : 'Nouveau défi, date proposée, score à confirmer, message… même quand l’appli est fermée.'}
      </p>
      <div className="mt-2 flex gap-2">
        <button onClick={hide} className="min-h-[40px] flex-1 rounded-xl bg-mist text-sm font-semibold text-ink-soft">Plus tard</button>
        {!iosHint && (
          <button
            onClick={async () => {
              const err = await enablePush();
              if (err) toast(err, 'warn');
              else { toast('Notifications activées 🔔'); setShow(false); }
            }}
            className="min-h-[40px] flex-[2] rounded-xl bg-ball text-sm font-bold text-court-950"
          >
            Activer les notifications
          </button>
        )}
      </div>
    </div>
  );
}

/** Dans l'appli : petit message dès qu'une nouvelle notification ou un nouveau message arrive. */
export function LiveAlerts() {
  const { state, player } = useStore();
  const { toast } = useUi();
  const seen = useRef<Set<string> | null>(null);
  const me = state.currentUserId;
  useEffect(() => {
    const ids = [
      ...state.notifications.filter((n) => n.userId === me && !n.read).map((n) => `n${n.id}`),
      ...state.messages.filter((m) => m.fromId !== me && ((!m.channel && m.toId === me && !m.readAt) || (m.channel && !state.channelReads[m.channel]?.muted))).map((m) => `m${m.id}`),
    ];
    if (!seen.current) { seen.current = new Set(ids); return; }
    const fresh = ids.filter((id) => !seen.current!.has(id));
    fresh.forEach((id) => seen.current!.add(id));
    if (!fresh.length) return;
    const last = fresh[fresh.length - 1];
    if (last.startsWith('n')) {
      const n = state.notifications.find((x) => `n${x.id}` === last);
      if (n) toast(`🔔 ${n.title}`, 'info');
    } else {
      const m = state.messages.find((x) => `m${x.id}` === last);
      if (m) toast(`${m.channel === 'club' ? '👥' : m.channel ? '🛡️' : '💬'} ${player(m.fromId)?.firstName ?? 'Message'} : ${m.body.slice(0, 60)}`, 'info');
    }
  }, [state.notifications, state.messages, state.channelReads, me, player, toast]);
  return null;
}
