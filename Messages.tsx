import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { fullName } from './format';
import { IconBack, IconChat, IconSearch, IconSend } from './Icons';
import { Avatar, Button, ConfirmButton, Empty, SectionTitle, cx, inputCls } from './ui';
import type { AppState, Message, Player } from './types';

/**
 * Messagerie :
 * - « Tout le club » : salon commun à tous les joueurs validés et aux admins ;
 * - « Les admins » : chaque joueur a un fil avec l'ensemble des admins ; les admins ont aussi un salon entre eux ;
 * - messages directs avec n'importe quel joueur.
 * L'admin peut lire toutes les conversations (modération).
 */
export const CLUB = 'club';
export const STAFF = 'staff';
export const adminsChannel = (playerId: string) => `admins:${playerId}`;

/** On peut écrire en direct à tout joueur validé et actif (sauf soi-même). */
export function canMessage(state: AppState, a: string, b: string): boolean {
  if (!a || !b || a === b) return false;
  const pb = state.players.find((p) => p.id === b);
  return !!pb && !pb.pending && pb.active;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Salons visibles par le joueur connecté. */
export function myChannels(state: AppState, me: Player): string[] {
  if (!me) return [];
  if (!me.isAdmin) return [CLUB, adminsChannel(me.id)];
  const support = [...new Set(state.messages.filter((m) => m.channel?.startsWith('admins:')).map((m) => m.channel!))];
  return [CLUB, STAFF, ...support];
}

/** Messages non lus : directs + par salon. */
export function unreadCounts(state: AppState, me: Player) {
  const dm = state.messages.filter((m) => !m.channel && m.toId === me?.id && !m.readAt).length;
  const channels: Record<string, number> = {};
  for (const ch of myChannels(state, me)) {
    const since = state.channelReads[ch]?.readAt ?? '';
    channels[ch] = state.messages.filter((m) => m.channel === ch && m.fromId !== me.id && m.createdAt > since).length;
  }
  return { dm, channels, total: dm + Object.values(channels).reduce((a, b) => a + b, 0) };
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

const Badge = ({ n }: { n: number }) =>
  n > 0 ? <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-ball px-1.5 text-xs font-bold text-court-950">{n > 99 ? '99+' : n}</span> : null;

export function Messages() {
  const { chat } = useUi();
  const { me } = useStore();
  if (!chat) return <Conversations />;
  if (chat.startsWith('ch:')) return <Thread target={{ channel: chat.slice(3) }} />;
  if (chat.startsWith('pair:')) {
    const [a, b] = chat.slice(5).split('|');
    return <Thread target={{ a, b }} />;
  }
  return <Thread target={{ a: me.id, b: chat.replace(/^dm:/, '') }} />;
}

/** Nom et icône d'un salon. */
function channelInfo(ch: string, me: Player, player: (id: string) => Player | undefined) {
  if (ch === CLUB) return { icon: '👥', title: 'Tout le club', sub: 'Tous les joueurs et les admins' };
  if (ch === STAFF) return { icon: '🛡️', title: 'Entre admins', sub: 'Réservé aux administrateurs' };
  const pid = ch.slice(7);
  return me.isAdmin
    ? { icon: '🛡️', title: `${fullName(player(pid))} ↔ admins`, sub: 'Fil d’un joueur avec les admins' }
    : { icon: '🛡️', title: 'Les admins', sub: 'Pose ta question aux administrateurs du tournoi' };
}

/** Liste des conversations. */
function Conversations() {
  const { state, me, player } = useStore();
  const { openChat } = useUi();
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const unread = unreadCounts(state, me);

  const direct = useMemo(() => {
    const map = new Map<string, { a: string; b: string; last: Message; unread: number }>();
    for (const m of state.messages) {
      if (m.channel || !m.toId) continue;
      const k = pairKey(m.fromId, m.toId);
      const cur = map.get(k);
      const u = (cur?.unread ?? 0) + (m.toId === me.id && !m.readAt ? 1 : 0);
      map.set(k, { a: m.fromId, b: m.toId, last: !cur || m.createdAt >= cur.last.createdAt ? m : cur.last, unread: u });
    }
    return [...map.values()].sort((x, y) => y.last.createdAt.localeCompare(x.last.createdAt));
  }, [state.messages, me.id]);

  const mine = direct.filter((c) => c.a === me.id || c.b === me.id);
  const others = me.isAdmin ? direct.filter((c) => c.a !== me.id && c.b !== me.id) : [];
  const lastOf = (ch: string) => state.messages.filter((m) => m.channel === ch).slice(-1)[0];
  const channels = myChannels(state, me).sort((x, y) => {
    // Club, puis salon admins, puis fils de support (les plus récents d'abord)
    const rank = (c: string) => (c === CLUB ? 0 : c === STAFF || !me.isAdmin ? 1 : 2);
    return rank(x) - rank(y) || (lastOf(y)?.createdAt ?? '').localeCompare(lastOf(x)?.createdAt ?? '');
  });
  const contacts = state.players
    .filter((p) => canMessage(state, me.id, p.id))
    .filter((p) => !q || fullName(p).toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => Number(!!y.isAdmin) - Number(!!x.isAdmin) || x.firstName.localeCompare(y.firstName));

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Messages</h1>
        <Button variant="ball" onClick={() => setPicking((v) => !v)}>{picking ? 'Fermer' : 'Écrire à…'}</Button>
      </div>

      {picking && (
        <div className="mt-3 rounded-2xl bg-white p-2 shadow-card">
          <div className="relative p-1">
            <IconSearch size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
            <input id="chat-search" className={cx(inputCls, 'pl-10')} placeholder="Rechercher un joueur" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-72 overflow-y-auto">
            {contacts.map((p) => (
              <button key={p.id} onClick={() => openChat(`dm:${p.id}`)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left active:bg-mist">
                <Avatar player={p} size={36} />
                <span className="min-w-0 flex-1 truncate font-semibold">{fullName(p)}</span>
                {p.isAdmin && <span className="rounded-full bg-court-900 px-2 py-0.5 text-[11px] font-semibold text-white">Admin</span>}
              </button>
            ))}
            {contacts.length === 0 && <p className="p-3 text-sm text-ink-mute">Personne trouvé.</p>}
          </div>
        </div>
      )}

      <SectionTitle>Groupes</SectionTitle>
      <ul className="space-y-2">
        {channels.map((ch) => {
          const info = channelInfo(ch, me, player);
          const last = lastOf(ch);
          return (
            <li key={ch}>
              <button onClick={() => openChat(`ch:${ch}`)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card active:scale-[0.99]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-court-50 text-xl">{info.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cx('truncate', unread.channels[ch] ? 'font-bold' : 'font-semibold')}>{info.title}</span>
                    {last && <span className="shrink-0 text-xs text-ink-mute">{fmtTime(last.createdAt)}</span>}
                  </span>
                  <span className={cx('block truncate text-sm', unread.channels[ch] ? 'font-semibold text-ink' : 'text-ink-mute')}>
                    {last ? `${last.fromId === me.id ? 'Toi' : player(last.fromId)?.firstName ?? '?'} : ${last.body}` : info.sub}
                  </span>
                </span>
                {state.channelReads[ch]?.muted && <span aria-label="En sourdine" title="En sourdine">🔕</span>}
                <Badge n={unread.channels[ch] ?? 0} />
              </button>
            </li>
          );
        })}
      </ul>

      <SectionTitle>Messages privés</SectionTitle>
      {mine.length === 0 ? (
        <Empty>Aucun message privé. Touche « Écrire à… » pour écrire à un joueur.</Empty>
      ) : (
        <ul className="space-y-2">
          {mine.map((c) => {
            const other = player(c.a === me.id ? c.b : c.a);
            return (
              <li key={pairKey(c.a, c.b)}>
                <button onClick={() => openChat(`dm:${other?.id ?? ''}`)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card active:scale-[0.99]">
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
                  <Badge n={c.unread} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {me.isAdmin && (
        <>
          <SectionTitle>Modération : messages privés entre joueurs</SectionTitle>
          {others.length === 0 ? (
            <Empty>Aucun message privé entre joueurs.</Empty>
          ) : (
            <ul className="space-y-2">
              {others.map((c) => (
                <li key={pairKey(c.a, c.b)}>
                  <button onClick={() => openChat(`pair:${c.a}|${c.b}`)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card">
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

type Target = { channel: string } | { a: string; b: string };

/** Une conversation : salon, message direct, ou (admin) conversation entre deux joueurs. */
function Thread({ target }: { target: Target }) {
  const { state, me, player, sendMessage, markRead, setMuted, deleteMessage } = useStore();
  const { openChat, toast } = useUi();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const isChannel = 'channel' in target;
  const moderation = !isChannel && target.a !== me.id && target.b !== me.id;
  const other = isChannel ? undefined : player(target.a === me.id ? target.b : target.a);
  const list = isChannel
    ? state.messages.filter((m) => m.channel === target.channel)
    : state.messages.filter((m) => !m.channel && m.toId && pairKey(m.fromId, m.toId) === pairKey(target.a, target.b));
  const info = isChannel ? channelInfo(target.channel, me, player) : null;
  const allowed = isChannel ? myChannels(state, me).includes(target.channel) || target.channel === adminsChannel(me.id) : !moderation && canMessage(state, me.id, other?.id ?? '');
  const muted = isChannel && !!state.channelReads[target.channel]?.muted;
  const key = isChannel ? target.channel : other?.id;

  useEffect(() => {
    if (isChannel) markRead({ channel: target.channel });
    else if (!moderation && other) markRead({ toId: other.id });
    endRef.current?.scrollIntoView({ block: 'end' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length, key, moderation, markRead]);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const err = await sendMessage(isChannel ? { channel: target.channel } : { toId: other?.id ?? '' }, text);
    setBusy(false);
    if (err) toast(err, 'warn');
    else setText('');
  };

  return (
    <div className="flex min-h-[calc(100vh-200px)] flex-col">
      <div className="flex items-center gap-3">
        <button onClick={() => openChat(null)} aria-label="Retour aux conversations" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-court-50">
          <IconBack />
        </button>
        {isChannel ? (
          <>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-court-50 text-lg">{info!.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-xl font-bold text-court-900">{info!.title}</span>
              <span className="block truncate text-xs text-ink-mute">{info!.sub}</span>
            </span>
            <button
              onClick={() => { setMuted(target.channel, !muted); toast(muted ? 'Notifications du groupe réactivées' : 'Groupe en sourdine : plus de notification sur le téléphone', 'info'); }}
              aria-label={muted ? 'Réactiver les notifications du groupe' : 'Mettre le groupe en sourdine'}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-court-50 text-lg"
            >
              {muted ? '🔕' : '🔔'}
            </button>
          </>
        ) : moderation ? (
          <p className="min-w-0 flex-1 truncate font-display text-xl font-bold text-court-900">{fullName(player(target.a))} ↔ {fullName(player(target.b))}</p>
        ) : (
          <>
            <Avatar player={other} size={40} />
            <p className="min-w-0 flex-1 truncate font-display text-xl font-bold text-court-900">{fullName(other)}</p>
          </>
        )}
      </div>
      <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-xs text-ink-mute">🔒 Pour la sécurité de tous, les administrateurs du club peuvent lire les messages. Reste poli et fair-play !</p>

      <div className="mt-3 flex-1 space-y-2">
        {list.length === 0 && <Empty>Pas encore de message. Dis bonjour !</Empty>}
        {list.map((m, i) => {
          const mineMsg = moderation ? m.fromId === (target as { a: string }).a : m.fromId === me.id;
          const author = player(m.fromId);
          const showName = (isChannel || moderation) && !mineMsg && list[i - 1]?.fromId !== m.fromId;
          return (
            <div key={m.id} className={cx('flex', mineMsg ? 'justify-end' : 'justify-start')}>
              <div className={cx('max-w-[80%] rounded-2xl px-3 py-2 shadow-card', mineMsg ? 'rounded-br-md bg-court-700 text-white' : 'rounded-bl-md bg-white text-ink')}>
                {(showName || (moderation && mineMsg)) && (
                  <p className={cx('text-[11px] font-semibold', mineMsg ? 'text-court-100' : 'text-court-700')}>
                    {author?.firstName ?? '?'}{author?.isAdmin ? ' · admin' : ''}
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body}</p>
                <p className={cx('mt-0.5 text-right text-[11px]', mineMsg ? 'text-court-200' : 'text-ink-mute')}>
                  {fmtTime(m.createdAt)}{!isChannel && !moderation && mineMsg && m.readAt ? ' · lu' : ''}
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
              placeholder={isChannel ? `Écrire dans « ${info!.title} »…` : 'Écris ton message…'}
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
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Tu ne peux pas écrire dans cette conversation.</p>
        )
      )}
    </div>
  );
}
