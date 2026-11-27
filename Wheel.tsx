import { useRef, useState } from 'react';
import type { Handicap } from './types';
import { Button, cx } from './ui';

const COLORS = ['#196130', '#d8ee3a', '#2a9447', '#f2f9c4', '#154d28', '#addfb8'];
const DARK_TEXT = new Set(['#d8ee3a', '#f2f9c4', '#addfb8']);
const SPIN_MS = 3800;

const clip = (s: string, n = 17) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Roue de tirage au sort parmi les défis proposés. Appelle onResult avec le défi tiré. */
export function Wheel({ items: live, onResult, disabledReason }: { items: Handicap[]; onResult: (h: Handicap) => void; disabledReason?: string | null }) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [last, setLast] = useState<Handicap | null>(null);
  // La roue garde ses segments du dernier tirage, pour que le repère reste sur le défi tiré.
  const [snapshot, setSnapshot] = useState<Handicap[] | null>(null);
  const items = snapshot ?? live;
  const timer = useRef<number>();

  const n = items.length;
  const size = 280;
  const c = size / 2;
  const r = c - 6;
  const seg = 360 / Math.max(n, 1);
  const pt = (deg: number, rad = r) => {
    const a = (deg * Math.PI) / 180;
    return [c + rad * Math.sin(a), c - rad * Math.cos(a)];
  };
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const spin = () => {
    if (spinning || live.length === 0) return;
    const pool = live;
    const segPool = 360 / pool.length;
    const i = Math.floor(Math.random() * pool.length);
    const jitter = (Math.random() - 0.5) * segPool * 0.6;
    const target = (i + 0.5) * segPool + jitter;
    // Le segment i doit finir sous le repère (en haut) : rotation ≡ -target (mod 360).
    const base = rotation - (((rotation % 360) + 360) % 360);
    const next = base + 360 * 5 + ((360 - target) % 360);
    setSnapshot(pool);
    setSpinning(true);
    setLast(null);
    setRotation(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setSpinning(false);
      setLast(pool[i]);
      onResult(pool[i]);
    }, reduced ? 50 : SPIN_MS);
  };

  if (n === 0 && live.length === 0) return <p className="rounded-xl bg-mist p-3 text-center text-sm text-ink-mute">Aucun défi disponible pour la roue.</p>;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, maxWidth: '100%' }}>
        {/* Repère */}
        <svg width="28" height="24" viewBox="0 0 28 24" className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 drop-shadow" aria-hidden>
          <path d="M14 22 3 3h22L14 22Z" fill="#121a15" stroke="#fff" strokeWidth="2" />
        </svg>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="block w-full"
          role="img"
          aria-label={`Roue de ${n} défis`}
          style={{ transform: `rotate(${rotation}deg)`, transition: reduced ? 'none' : `transform ${SPIN_MS}ms cubic-bezier(0.17, 0.67, 0.12, 1)` }}
        >
          <circle cx={c} cy={c} r={r + 4} fill="#0f3a1f" />
          {items.map((h, i) => {
            const color = COLORS[i % COLORS.length];
            const [x1, y1] = pt(i * seg);
            const [x2, y2] = pt((i + 1) * seg);
            const large = seg > 180 ? 1 : 0;
            const mid = (i + 0.5) * seg;
            const d = n === 1 ? `M${c} ${c - r} A${r} ${r} 0 1 1 ${c - 0.01} ${c - r} Z` : `M${c} ${c} L${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
            return (
              <g key={h.id}>
                <path d={d} fill={color} stroke="#0f3a1f" strokeWidth="1.5" />
                <text
                  transform={`rotate(${mid - 90} ${c} ${c})`}
                  x={c + r - 10}
                  y={c}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={n > 6 ? 10 : 11.5}
                  fontWeight={700}
                  fill={DARK_TEXT.has(color) ? '#0f3a1f' : '#ffffff'}
                  style={{ fontFamily: 'Barlow, system-ui, sans-serif' }}
                >
                  {clip(h.short)}
                </text>
              </g>
            );
          })}
          <circle cx={c} cy={c} r={22} fill="#d8ee3a" stroke="#0f3a1f" strokeWidth="3" />
          <path d={`M${c - 15} ${c - 9}C${c - 7} ${c - 3} ${c - 7} ${c + 3} ${c - 15} ${c + 9}M${c + 15} ${c - 9}C${c + 7} ${c - 3} ${c + 7} ${c + 3} ${c + 15} ${c + 9}`} stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      </div>
      <p className={cx('mt-3 min-h-[24px] text-center font-semibold', last ? 'text-court-800' : 'text-ink-mute')} aria-live="polite">
        {spinning ? 'La roue tourne…' : last ? `Défi tiré : ${last.label}` : 'Lance la roue pour tirer un défi au hasard'}
      </p>
      <Button variant="ball" className="mt-2 w-full" disabled={spinning || !!disabledReason} onClick={spin}>
        {spinning ? '…' : last ? 'Relancer la roue' : 'Lancer la roue'}
      </Button>
      {disabledReason && <p className="mt-1 text-center text-xs font-semibold text-ink-mute">{disabledReason}</p>}
    </div>
  );
}
