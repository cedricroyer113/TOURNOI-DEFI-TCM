import { useState } from 'react';
import { useStore } from './store';
import type { ArchivedSeason } from './types';
import { fmtShort } from './format';
import { favsOf } from './categories';
import { fmtRange } from './tournament';
import { Avatar, Card, Empty, cx } from './ui';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Classements sauvegardés d'un tournoi terminé (lecture seule). */
export function ArchiveView({ archive }: { archive: ArchivedSeason }) {
  const { me, player, groups } = useStore();
  const saved = Object.keys(archive.rankings ?? {});
  const favs = favsOf(me, groups).filter((g) => saved.includes(g));
  const ordered = [...favs, ...saved.filter((g) => !favs.includes(g))];
  const [group, setGroup] = useState(ordered[0] ?? '');
  const rows = archive.rankings?.[group] ?? [];

  return (
    <div>
      <Card className="mt-3">
        <p className="font-display text-xl font-bold text-court-900">{archive.name}</p>
        <p className="text-sm text-ink-mute">
          {archive.start && archive.end ? fmtRange(archive.start, archive.end) : `terminé le ${fmtShort(archive.endedAt)}`} · {archive.matchCount} matchs
        </p>
        {archive.podium.length > 0 && <p className="mt-1 text-sm">🥇 {archive.podium[0]} · 🥈 {archive.podium[1]} · 🥉 {archive.podium[2]}</p>}
      </Card>
      {ordered.length === 0 ? (
        <div className="mt-3"><Empty>Classements détaillés non disponibles pour ce tournoi.</Empty></div>
      ) : (
        <>
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {ordered.map((g) => (
              <button
                key={g}
                onClick={() => setGroup(g)}
                className={cx('min-h-[38px] shrink-0 rounded-full px-4 text-sm font-semibold ring-1', group === g ? 'bg-court-800 text-white ring-court-800' : favs.includes(g) ? 'bg-ball-soft text-court-900 ring-ball' : 'bg-white text-ink-soft ring-court-200')}
              >
                {favs.includes(g) ? '★ ' : ''}{g}
              </button>
            ))}
          </div>
          <div className="mt-3 overflow-hidden rounded-2xl bg-white shadow-card">
            <div className="grid grid-cols-[34px_1fr_44px_30px_42px] items-center gap-1 border-b border-court-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
              <span>#</span><span>Joueur</span><span className="text-right">Pts</span><span className="text-right">MJ</span><span className="text-right">V-D</span>
            </div>
            <ul>
              {rows.map((r) => (
                <li key={r.playerId} className={cx('grid grid-cols-[34px_1fr_44px_30px_42px] items-center gap-1 border-b border-court-50 px-3 py-2.5 text-sm', r.playerId === me.id && 'bg-ball-soft')}>
                  <span className="font-display text-lg font-bold text-ink-soft">{r.position <= 3 ? MEDALS[r.position - 1] : r.position}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar player={player(r.playerId)} size={30} />
                    <span className="truncate font-semibold">{r.name}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-lg font-bold leading-tight text-court-800">{r.points}</span>
                    {r.fairPlay > 0 && <span className="block text-[10px] font-semibold leading-tight text-[#6b7a0a]">+{r.fairPlay} FP</span>}
                  </span>
                  <span className="text-right tabular-nums text-ink-soft">{r.played}</span>
                  <span className="text-right tabular-nums text-ink-soft">{r.wins}-{r.losses}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
