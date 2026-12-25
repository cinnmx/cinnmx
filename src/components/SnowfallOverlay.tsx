import React, { useMemo } from 'react';

interface Flake {
  id: number;
  left: number;
  size: number;
  opacity: number;
  duration: number;
  delay: number;
  drift: number;
}

/**
 * Lightweight pure-CSS winter snowfall atmosphere overlay.
 * Pointer-events disabled and automatically hidden when prefers-reduced-motion is enabled.
 */
export const SnowfallOverlay: React.FC = () => {
  const flakes = useMemo<Flake[]>(() => {
    // Deterministic pseudo-random distribution so snowflakes never jitter across re-renders
    const out: Flake[] = [];
    let seed = 4219;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 28; i++) {
      out.push({
        id: i,
        left: Number((next() * 100).toFixed(2)),
        size: Number((2 + next() * 3.4).toFixed(1)),
        opacity: Number((0.18 + next() * 0.34).toFixed(2)),
        duration: Number((11 + next() * 15).toFixed(1)),
        delay: Number((-next() * 20).toFixed(1)),
        drift: Number(((next() - 0.5) * 48).toFixed(0)),
      });
    }
    return out;
  }, []);

  return (
    <div
      aria-hidden="true"
      className="snowfall-layer fixed inset-0 z-[25] pointer-events-none overflow-hidden select-none"
    >
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="snowflake-dot"
          style={
            {
              left: `${flake.left}%`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--snow-drift': `${flake.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
