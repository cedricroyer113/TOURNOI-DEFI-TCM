import { motion } from 'framer-motion';
import { useState } from 'react';
import { useStore } from './store';
import { useUi } from './uiStore';
import { GENERALS, favsOf, groupOf } from './categories';
import { IconStar } from './Icons';
import { Avatar, Card, Evolution, cx } from './ui';
import { MEDALS } from './Home';
import { fmtRange, tournamentStatus } from './tournament';
import { ArchiveView } from './ArchiveView';

export const MODE_LABEL = { points: 'Classement aux points', ladder: 'Classement échelle', championship: 'Classement championnat' };

function CurrentRanking() {
  const { rankOf, prevOf, groups, player, state, me, dispatch } = useStore();
  const { openPlayer, toast } = useUi();
  const favs = favsOf(me, groups);
  const others = groups.filter((x) => !favs.includes(x));
  const [group, setGroup] = useState<string>(() => favs[0]);
  const isFav = favs.includes(group);
  const toggleFav = () => {
    const next = isFav ? favs.filter((x) => x !== group) : [...favs, group];
    if (!next.length) return toast('Garde au moins un classement suivi', 'info');
    dispatch({ type: 'SET_FAVS', favs: next });
    toast(isFav ? `${group} n’est plus suivi` : `${group} ajouté à tes classements suivis`, 'info');
  };
  const g = group === 'all' ? undefined : group;
  const rows = rankOf(g);
  const prev = prevOf(g);
  const podium = rows.slice(0, 3);
  const s = state.settings;

  return (
    <div>
      <p className="text-sm text-ink-mute">
        {MODE_LABEL[s.rankingMode]} · {fmtRange(s.tournamentStart, s.tournamentEnd)} · {tournamentStatus(s).label}
      </p>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {[...favs, '|', ...others].map((c) =>
          c === '|' ? (
            others.length ? <span key="sep" className="my-2 w-px shrink-0 bg-court-200" aria-hidden /> : null
          ) : (
            <button
              key={c}
              onClick={() => setGroup(c)}
              className={cx(
                'flex min-h-[38px] shrink-0 items-center gap-1 rounded-full px-4 text-sm font-semibold ring-1',
                group === c ? 'bg-court-800 text-white ring-court-800' : favs.includes(c) ? 'bg-ball-soft text-court-900 ring-ball' : 'bg-white text-ink-soft ring-court-200',
              )}
            >
              {favs.includes(c) && <span aria-label="suivi">★</span>}
              {c}
            </button>
          ),
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="font-display text-xl font-bold text-court-900">{group}</p>
        <button
          onClick={toggleFav}
          className={cx('flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold ring-1', isFav ? 'bg-ball text-court-950 ring-ball' : 'bg-white text-court-700 ring-court-200')}
          aria-pressed={isFav}
        >
          {isFav ? '★ Suivi' : '☆ Suivre'}
        </button>
      </div>

      {podium.length > 0 && (
        <div className="court-pattern mt-3 grid grid-cols-3 items-end gap-2 rounded-3xl bg-gradient-to-b from-court-700 to-court-900 px-3 pt-5 text-white">
          {[1, 0, 2].map((i) => {
            const r = podium[i];
            if (!r) return <div key={i} />;
            const p = player(r.playerId);
            return (
              <motion.button layout key={r.playerId} onClick={() => openPlayer(r.playerId)} className="flex min-w-0 flex-col items-center">
                <span className="text-2xl">{MEDALS[i]}</span>
                <Avatar player={p} size={i === 0 ? 60 : 48} ring />
                <span className="mt-1 max-w-full truncate text-sm font-semibold">{p?.firstName}</span>
                <span className="text-xs text-ball">{r.points} pts</span>
                <div className={cx('mt-2 flex w-full items-start justify-center rounded-t-xl bg-white/15 pt-1 font-display text-2xl font-extrabold', ['h-28', 'h-20', 'h-14'][i])}>{i + 1}</div>
              </motion.button>
            );
          })}
        </div>
      )}

      <div className="mt-3 overflow-hidden rounded-2xl bg-white shadow-card">
        <div className="grid grid-cols-[34px_28px_1fr_44px_30px_42px] items-center gap-1 border-b border-court-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
          <span>#</span><span /><span>Joueur</span><span className="text-right">Pts</span><span className="text-right">MJ</span><span className="text-right">V-D</span>
        </div>
        <ul>
          {rows.map((r) => {
            const p = player(r.playerId);
            const before = prev.find((x) => x.playerId === r.playerId);
            const delta = before ? before.position - r.position : null;
            const isMe = r.playerId === me.id;
            return (
              <motion.li layout transition={{ type: 'spring', stiffness: 380, damping: 34 }} key={r.playerId}>
                <button
                  onClick={() => openPlayer(r.playerId)}
                  className={cx('grid w-full grid-cols-[34px_28px_1fr_44px_30px_42px] items-center gap-1 border-b border-court-50 px-3 py-2.5 text-left text-sm', isMe && 'bg-ball-soft')}
                >
                  <span className={cx('font-display text-lg font-bold', r.position <= 3 ? 'text-court-700' : 'text-ink-soft')}>
                    {r.position <= 3 ? MEDALS[r.position - 1] : r.position}
                  </span>
                  <Evolution delta={delta} />
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar player={p} size={32} />
                    <span className="min-w-0">
                      <span className={cx('block truncate', isMe ? 'font-bold' : 'font-semibold')}>{p?.firstName} {p?.lastName}</span>
                      <span className="block truncate text-[11px] text-ink-mute">{GENERALS.includes(group) || p?.category === 'Adultes' ? p && groupOf(p) : p?.category}{group === GENERALS[1] && p?.adultRanking ? ' · jeune' : ''}</span>
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-lg font-bold leading-tight text-court-800">{r.points}</span>
                    {r.fairPlay > 0 && <span className="block text-[10px] font-semibold leading-tight text-[#6b7a0a]">+{r.fairPlay} FP</span>}
                  </span>
                  <span className="text-right tabular-nums text-ink-soft">{r.played}</span>
                  <span className="text-right tabular-nums text-ink-soft">{r.wins}-{r.losses}</span>
                </button>
              </motion.li>
            );
          })}
        </ul>
        {rows.length === 0 && <p className="p-6 text-center text-sm text-ink-mute">Aucun joueur dans cette catégorie.</p>}
      </div>

      <Card className="mt-4">
        <p className="flex items-center gap-1.5 font-display text-lg font-bold uppercase text-court-900"><IconStar size={18} /> Comment gagner des points</p>
        <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
          <li><b className="text-ink">Victoire : {s.pointsWin} pts</b> · défaite : {s.pointsLoss} pt (on gagne toujours à jouer !){s.closeLoss ? <> · <b className="text-ink">défaite serrée ({s.closeLossGap ?? 2} jeux d’écart ou moins) : {s.closeLossPoints ?? 2} pts</b></> : null}</li>
          <li>Défis : match d’1 h, le score à la fin de l’heure compte. En cas d’égalité, un point décisif.</li>
          <li><b className="text-ink">+{s.fpYounger} fair-play</b> pour les deux joueurs s’il y a au moins {s.ageGapMin} catégories d’âge d’écart (sauf si le plus jeune a un niveau égal ou supérieur)</li>
          <li><b className="text-ink">+{s.fpLevel} fair-play</b> pour les deux joueurs s’il y a plus de {s.levelGapMin - 1} classements FFT d’écart</li>
          <li><b className="text-ink">+{s.fpMixed} fair-play</b> pour les deux joueurs s’ils sont de genres différents</li>
          <li><b className="text-ink">+{s.fpHandicap} fair-play</b> par défi de jeu ou de score relevé (match 1 h, {s.maxHandicaps} max)</li>
          <li>Au total, <b className="text-ink">{s.fpMaxPerMatch} pts fair-play maximum</b> par match</li>
          <li>Les défis des matchs flash sont pour le fun : pas de bonus</li>
        </ul>
        <p className="mt-2 text-xs text-ink-mute">Les points fair-play comptent que tu gagnes ou que tu perdes. Tu peux défier n’importe quel joueur, toutes catégories confondues. Les jeunes et les adultes ont chacun leur classement général ; un jeune autorisé par l’admin figure aussi chez les adultes. Évolution affichée sur 7 jours.</p>
      </Card>
    </div>
  );
}

/** Onglet Classement : tournoi en cours ou classements sauvegardés d'un tournoi précédent. */
export function Ranking() {
  const { state } = useStore();
  const [which, setWhich] = useState('current');
  const archive = state.archives.find((a) => a.id === which);
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold uppercase text-court-900">Classement</h1>
      {state.archives.length > 0 ? (
        <select
          id="ranking-tournament"
          aria-label="Tournoi"
          value={which}
          onChange={(e) => setWhich(e.target.value)}
          className="mt-1 w-full min-h-[44px] rounded-xl border border-court-200 bg-white px-3 font-semibold text-court-900"
        >
          <option value="current">{state.settings.seasonName} (en cours)</option>
          {state.archives.map((a) => <option key={a.id} value={a.id}>{a.name} (sauvegardé)</option>)}
        </select>
      ) : (
        <p className="font-semibold text-court-900">{state.settings.seasonName}</p>
      )}
      {archive ? <ArchiveView key={archive.id} archive={archive} /> : <div className="mt-2"><CurrentRanking /></div>}
    </div>
  );
}
