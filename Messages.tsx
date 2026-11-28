import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { fullName } from './format';
import { IconBack, IconChat, IconSend } from './Icons';
import { Avatar, Button, ConfirmButton, Empty, SectionTitle, cx } from './ui';
import type { AppState, Message } from './types';

/**
 * Qui peut écrire à qui (même règle que la base) :
 * - tout le monde peut écrire à l'admin, et l'admin à tout le monde ;
 * - deux joueurs peuvent s'écrire dès qu'il existe un défi entre eux.
 */
export function canMessage(state: AppState, a: string, b: string): boolean {
  if (!a || !b || a === b) return false;
  const pa = state.players.find((p) => p.id === a);
  const pb = state.players.find((p) => p.id === b);
  if (!pb || pb.pending || !pb.active) return false;
  if (pa?.isAdmin || pb.isAdmin) return true;
  return state.challenges.some((c) => (c.fromId === a && c.toId === b) || (c.fromId === b && c.toId === a));
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function fmtTime(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function Messages() {
  const { chat } = useUi();
  const { me } = useStore();
  return chat ? <Thread a={chat[0] || me.id} b={chat[1]} /> : <Conversations />;
}

/** Liste des conversations. */
function Conversations() {
  const { state, me, player } = useStore();
  const { openChat } = useUi();
  const [picking, setPicking] = useState(false);

  const convs = useMemo(() => {
    const map = new Map<string, { a: string; b: string; last: Message; unread: number }>();
    for (const m of state.messages) {
      const k = pairKey(m.fromId, m.toId);
      const cur = map.get(k);
      const unread = (cur?.unread ?? 0) + (m.toId === me.id && !m.readAt ? 1 : 0);
      map.set(k, { a: m.fromId, b: m.toId, last: !cur || m.createdAt >= cur.last.createdAt ? m : cur.last, unread });
    }
    return [...map.values()].sort((x, y) => y.last.createdAt.localeCompare(x.last.createdAt));
  }, [state.messages, me.id]);

  const mine = convs.filter((c) => c.a === me.id || c.b === me.id);
  const others = me.isAdmin ? convs.filter((c) => c.a !== me.id && c.b !== me.id) : [];
  const contacts = state.players
    .filter((p) => canMessage(state, me.id, p.id))
    .sort((x, y) => Number(!!y.isAdmin) - Number(!!x.isAdmin) || x.firstName.localeCompare(y.firstName));

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Messages</h1>
        <Button variant="ball" onClick={() => setPicking((v) => !v)}>{picking ? 'Fermer' : 'Écrire'}</Button>
      </div>
      <p className="mt-1 text-sm text-ink-soft">
        Tu peux écrire à l’administrateur, et à un joueur dès qu’il y a un défi entre vous (pour organiser le match).
      </p>

      {picking && (
        <div className="mt-3 rounded-2xl bg-white p-2 shadow-card">
          {contacts.length === 0 && <p className="p-3 text-sm text-ink-mute">Lance un défi pour pouvoir écrire à un joueur.</p>}
          {contacts.map((p) => (
            <button key={p.id} onClick={() => openChat([me.id, p.id])} className="flex w-full items-center gap-3 rounded-xl p-2 text-left active:bg-mist">
              <Avatar player={p} size={36} />
              <span className="min-w-0 flex-1 truncate font-semibold">{fullName(p)}</span>
              {p.isAdmin && <span className="rounded-full bg-court-900 px-2 py-0.5 text-[11px] font-semibold text-white">Admin</span>}
            </button>
          ))}
        </div>
      )}

      <SectionTitle>Mes conversations</SectionTitle>
      {mine.length === 0 ? (
        <Empty>Aucun message pour l’instant.</Empty>
      ) : (
        <ul className="space-y-2">
          {mine.map((c) => {
            const other = player(c.a === me.id ? c.b : c.a);
            return (
              <li key={pairKey(c.a, c.b)}>
                <button onClick={() => openChat([me.id, other?.id ?? ''])} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card active:scale-[0.99]">
                  <Avatar player={other} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cx('truncate', c.unread ? 'font-bold' : 'font-semibold')}>{fullName(other)}</span>
                      <span className="shrink-0 text-xs text-ink-mute">{fmtTime(c.last.createdAt)}</span>
                    </span>
                    <span className={cx('block truncate text-sm', c.unread ? 'font-semibold text-ink' : 'text-ink-mute')}>
                      {c.last.fromId === me.id ? 'Toi : ' : ''}{c.last.body}
                    </span>
                  </span>
                  {c.unread > 0 && <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-ball px-1.5 text-xs font-bold text-court-950">{c.unread}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {me.isAdmin && (
        <>
          <SectionTitle>Modération : messages entre joueurs</SectionTitle>
          {others.length === 0 ? (
            <Empty>Aucun message entre joueurs.</Empty>
          ) : (
            <ul className="space-y-2">
              {others.map((c) => (
                <li key={pairKey(c.a, c.b)}>
                  <button onClick={() => openChat([c.a, c.b])} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card">
                    <IconChat className="shrink-0 text-court-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{fullName(player(c.a))} ↔ {fullName(player(c.b))}</span>
                      <span className="block truncate text-sm text-ink-mute">{c.last.body}</span>
                    </span>
                    <span className="shrink-0 text-xs text-ink-mute">{fmtTime(c.last.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** Une conversation entre a et b (a = moi, sauf pour l'admin en modération). */
function Thread({ a, b }: { a: string; b: string }) {
  const { state, me, player, sendMessage, markRead, deleteMessage } = useStore();
  const { openChat, toast } = useUi();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const moderation = a !== me.id && b !== me.id;
  const other = player(a === me.id ? b : a);
  const list = state.messages.filter((m) => pairKey(m.fromId, m.toId) === pairKey(a, b));
  const allowed = !moderation && canMessage(state, me.id, other?.id ?? '');

  useEffect(() => {
    if (!moderation && other) markRead(other.id);
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [list.length, moderation, other, markRead]);

  const send = async () => {
    if (!other || !text.trim() || busy) return;
    setBusy(true);
    const err = await sendMessage(other.id, text);
    setBusy(false);
    if (err) toast(err, 'warn');
    else setText('');
  };

  return (
    <div className="flex min-h-[calc(100vh-200px)] flex-col">
      <div className="flex items-center gap-3">
        <button onClick={() => openChat(null)} aria-label="Retour aux conversations" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-court-50">
          <IconBack />
        </button>
        {moderation ? (
          <p className="min-w-0 flex-1 truncate font-display text-xl font-bold text-court-900">{fullName(player(a))} ↔ {fullName(player(b))}</p>
        ) : (
          <>
            <Avatar player={other} size={40} />
            <p className="min-w-0 flex-1 truncate font-display text-xl font-bold text-court-900">{fullName(other)}</p>
          </>
        )}
      </div>
      <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-xs text-ink-mute">🔒 Pour la sécurité de tous, l’administrateur du club peut lire les messages. Reste poli et fair-play !</p>

      <div className="mt-3 flex-1 space-y-2">
        {list.length === 0 && <Empty>Pas encore de message. Dis bonjour !</Empty>}
        {list.map((m) => {
          const mineMsg = moderation ? m.fromId === a : m.fromId === me.id;
          return (
            <div key={m.id} className={cx('flex', mineMsg ? 'justify-end' : 'justify-start')}>
              <div className={cx('max-w-[80%] rounded-2xl px-3 py-2 shadow-card', mineMsg ? 'rounded-br-md bg-court-700 text-white' : 'rounded-bl-md bg-white text-ink')}>
                {moderation && <p className={cx('text-[11px] font-semibold', mineMsg ? 'text-court-100' : 'text-ink-mute')}>{player(m.fromId)?.firstName}</p>}
                <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body}</p>
                <p className={cx('mt-0.5 text-right text-[11px]', mineMsg ? 'text-court-200' : 'text-ink-mute')}>
                  {fmtTime(m.createdAt)}{!moderation && mineMsg && m.readAt ? ' · lu' : ''}
                </p>
                {me.isAdmin && !m.id.startsWith('tmp') && (
                  <ConfirmButton variant="ghost" className={cx('mt-1 !min-h-[30px] !px-2 text-xs', mineMsg ? '!text-court-100' : '!text-red-700')} confirmLabel="Confirmer" onConfirm={() => void deleteMessage(m.id)}>
                    Supprimer
                  </ConfirmButton>
                )}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {!moderation && (
        allowed ? (
          <form
            className="sticky bottom-[calc(env(safe-area-inset-bottom)+76px)] mt-3 flex items-end gap-2 rounded-2xl bg-white p-2 shadow-lift"
            onSubmit={(e) => { e.preventDefault(); void send(); }}
          >
            <textarea
              id="chat-input"
              rows={1}
              maxLength={1000}
              placeholder="Écris ton message…"
              className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl bg-mist px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-court-200"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void send(); } }}
            />
            <button type="submit" disabled={!text.trim() || busy} aria-label="Envoyer" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ball text-court-950 disabled:opacity-40">
              <IconSend />
            </button>
          </form>
        ) : (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Pour écrire à {other?.firstName ?? 'ce joueur'}, il faut d’abord un défi entre vous.</p>
        )
      )}
    </div>
  );
}
