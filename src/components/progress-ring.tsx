import type { ReactNode } from "react";

const RADIUS = 46;
const CIRC = 2 * Math.PI * RADIUS;

export function ProgressRing({ progress, children }: { progress: number; children: ReactNode }) {
  const amount = Math.min(1, Math.max(0, progress));
  return (
    <div className="relative mx-auto grid h-64 w-64 place-items-center sm:h-72 sm:w-72">
      <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
        <circle cx="60" cy="60" r={RADIUS} fill="none" className="stroke-track" strokeWidth="4.5" />
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          className="ring-progress stroke-accent"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - amount)}
          transform="rotate(-90 60 60)"
          opacity={amount <= 0.004 ? 0 : 1}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">{children}</div>
    </div>
  );
}
