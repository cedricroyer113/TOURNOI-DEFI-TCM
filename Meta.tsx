import type { ReactNode } from 'react';
import { useStore } from './store';
import type { HandicapPick, MatchFormat } from './types';
import { FORMAT_LABEL } from './format';
import { IconBolt, IconClock } from './Icons';
import { cx } from './ui';

/** Ancien bouton de la maquette pour simuler l'adversaire : désactivé dans la vraie appli (chaque joueur agit depuis son téléphone). */
export function DemoButton(_props: { children: ReactNode; onClick: () => void }) {
  return null;
}

/** Format du match + défis de jeu relevés. */
export function MatchMeta({ format, handicaps, className }: { format: MatchFormat; handicaps: HandicapPick[]; className?: string }) {
  const { state, player } = useStore();
  return (
    <div className={cx('flex flex-wrap items-center gap-1.5', className)}>
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
        <IconClock size={12} /> {FORMAT_LABEL[format]}
      </span>
      {handicaps.map((h) => (
        <span key={h.id + h.by} className="inline-flex max-w-full items-center gap-1 rounded-full bg-ball-soft px-2.5 py-0.5 text-xs font-semibold text-[#4f5a07]">
          <IconBolt size={12} className="shrink-0" />
          <span className="truncate">{player(h.by)?.firstName} : {state.settings.handicaps.find((x) => x.id === h.id)?.short ?? 'défi de jeu'}</span>
        </span>
      ))}
    </div>
  );
}
