import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Screen } from './types';

interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'info' | 'warn';
}

interface UiCtx {
  screen: Screen;
  go: (s: Screen) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  toasts: Toast[];
  playerSheet: string | null;
  openPlayer: (id: string | null) => void;
  /** Adversaire du défi en cours de préparation. */
  compose: string | null;
  openCompose: (id: string | null) => void;
  notifOpen: boolean;
  setNotifOpen: (o: boolean) => void;
  /** Conversation ouverte : [moi ou joueur A, joueur B]. */
  chat: [string, string] | null;
  openChat: (pair: [string, string] | null) => void;
}

const Ctx = createContext<UiCtx | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  // Ouverture depuis une notification push : ./?go=challenges ou ./?go=messages&chat=<joueur>
  const initial = (() => {
    const q = new URLSearchParams(window.location.search);
    const go = q.get('go') as Screen | null;
    const chat = q.get('chat');
    if (go) window.history.replaceState(null, '', window.location.pathname);
    return { go, chat };
  })();
  const [screen, setScreen] = useState<Screen>(() => (initial.go && ['home', 'ranking', 'challenges', 'matches', 'profile', 'admin', 'messages'].includes(initial.go) ? initial.go : 'home'));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [playerSheet, openPlayer] = useState<string | null>(null);
  const [compose, openCompose] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [chat, setChat] = useState<[string, string] | null>(() => (initial.chat ? ['', initial.chat] : null));

  const go = useCallback((s: Screen) => {
    setScreen(s);
    window.scrollTo({ top: 0 });
  }, []);

  const openChat = useCallback((pair: [string, string] | null) => {
    setChat(pair);
    setScreen('messages');
    window.scrollTo({ top: 0 });
  }, []);

  // Notification touchée alors que l'appli est déjà ouverte.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== 'open') return;
      const q = new URL(e.data.url).searchParams;
      const go = q.get('go') as Screen | null;
      if (q.get('chat')) setChat(['', q.get('chat')!]);
      if (go) setScreen(go);
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, []);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    // Un seul message à la fois : en saisie rapide, ils ne doivent pas s'empiler sur l'écran.
    setToasts([{ id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);

  return (
    <Ctx.Provider value={{ screen, go, toast, toasts, playerSheet, openPlayer, compose, openCompose, notifOpen, setNotifOpen, chat, openChat }}>
      {children}
    </Ctx.Provider>
  );
}

export function useUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useUi hors UiProvider');
  return c;
}
