"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useId, useState } from "react";

const FIRM_NAMES = [
  "Atlas Ventures",
  "Northline Capital",
  "Signal Foundry",
  "Harbor Peak",
  "Meridian Partners",
  "Circuit Fund",
  "Lumen Collective",
  "Vertex Angel Group",
  "Stratosphere Labs",
  "Ironwood Capital",
];

export type BlipData = {
  id: string;
  angleDeg: number;
  radiusT: number;
  firmName: string;
};

function randomBlip(): BlipData {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    angleDeg: Math.random() * 360,
    radiusT: 0.32 + Math.random() * 0.38,
    firmName: FIRM_NAMES[Math.floor(Math.random() * FIRM_NAMES.length)]!,
  };
}

type InvestorActivityRadarProps = {
  /** Founder pitch industry label for the heat copy */
  industry?: string | null;
  /** Market heat bar fill (0–100) */
  heatPercent?: number;
  className?: string;
  /** Full card vs compact tactical HUD for a corner */
  variant?: "full" | "corner";
};

export default function InvestorActivityRadar({
  industry = "SaaS",
  heatPercent = 85,
  className = "",
  variant = "full",
}: InvestorActivityRadarProps) {
  const labelId = useId();
  const [blips, setBlips] = useState<BlipData[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const spawnBlip = useCallback(() => {
    setBlips((prev) => {
      const next = [...prev, randomBlip()];
      return next.slice(-8);
    });
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => spawnBlip(), 0);
    const interval = window.setInterval(spawnBlip, 4500);
    return () => {
      clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [spawnBlip]);

  const industryLabel = industry?.trim() || "your space";
  const isCorner = variant === "corner";
  const diskMax = isCorner ? "max-w-[180px]" : "max-w-[340px]";

  return (
    <section
      className={`relative overflow-hidden rounded-2xl border border-zinc-200 bg-white/70 shadow-playful backdrop-blur-xl ${
        isCorner ? "p-4" : "p-6"
      } ${className}`}
      aria-labelledby={labelId}
    >
      {isCorner ? (
        <>
          <motion.div
            className="pointer-events-none absolute inset-0 rounded-2xl border border-sky-500/25"
            animate={{ opacity: [0.25, 0.65, 0.25] }}
            transition={{ duration: 2.6, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
            aria-hidden
          />
          <motion.div
            className="pointer-events-none absolute inset-[-2px] rounded-2xl bg-sky-500/10 blur-xl"
            animate={{ opacity: [0.2, 0.45, 0.2], scale: [1, 1.03, 1] }}
            transition={{ duration: 3.2, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
            aria-hidden
          />
        </>
      ) : null}

      <div className={`relative z-[1] flex flex-col items-center ${isCorner ? "gap-4" : "gap-6"}`}>
        <div className={`w-full ${isCorner ? "text-left" : "text-center"}`}>
          <p
            id={labelId}
            className={`font-semibold uppercase tracking-[0.35em] text-zinc-500 ${isCorner ? "text-[9px]" : "text-[10px]"}`}
          >
            Investor Activity Radar
          </p>
          <p className={`mt-1 text-zinc-500 ${isCorner ? "text-[9px] leading-tight" : "mt-2 text-sm text-zinc-500"}`}>
            {isCorner ? "Tactical · live signals" : "Live signals across the network"}
          </p>
        </div>

        <div className={`relative mx-auto aspect-square w-full ${diskMax}`}>
          {/* Outer ring */}
          <div
            className="absolute inset-0 rounded-full border border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.9)_0%,rgba(3,7,18,0.95)_55%,rgba(2,6,23,1)_100%)] shadow-[inset_0_0_80px_rgba(59,130,246,0.06)]"
            aria-hidden
          />

          {/* Grid rings */}
          <div className="absolute inset-[8%] rounded-full border border-white/[0.06]" aria-hidden />
          <div className="absolute inset-[22%] rounded-full border border-white/[0.05]" aria-hidden />
          <div className="absolute inset-[36%] rounded-full border border-white/[0.04]" aria-hidden />

          {/* Center glow */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[18%] w-[18%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-500/25 blur-2xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[10%] w-[10%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400/30 blur-md"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 shadow-[0_0_24px_6px_rgba(56,189,248,0.55)]"
            aria-hidden
          />

          {/* Rotating sweep */}
          <motion.div
            className="pointer-events-none absolute left-1/2 bottom-1/2 h-[46%] w-[2px] origin-bottom rounded-full bg-gradient-to-t from-emerald-500/10 via-sky-400/70 to-transparent shadow-[0_0_12px_rgba(56,189,248,0.8)]"
            style={{ marginLeft: "-1px" }}
            animate={{ rotate: 360 }}
            transition={{ duration: 7, repeat: Number.POSITIVE_INFINITY, ease: "linear" }}
          />

          {/* Blips */}
          <AnimatePresence initial={false}>
            {blips.map((blip) => {
              const rad = (blip.angleDeg * Math.PI) / 180;
              const r = blip.radiusT * 42;
              const x = 50 + Math.cos(rad) * r;
              const y = 50 - Math.sin(rad) * r;
              const isHovered = hoveredId === blip.id;

              return (
                <motion.div
                  key={blip.id}
                  className="absolute z-10"
                  style={{ left: `${x}%`, top: `${y}%` }}
                  initial={{ opacity: 0, scale: 0.2 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                >
                  <div className="relative -translate-x-1/2 -translate-y-1/2">
                    <button
                      type="button"
                      className="relative flex h-3 w-3 items-center justify-center rounded-full border border-sky-400/50 bg-sky-400/25 shadow-[0_0_14px_3px_rgba(56,189,248,0.55)] outline-none ring-0 transition hover:scale-125 focus-visible:ring-2 focus-visible:ring-sky-400/80"
                      aria-label={`Investor online: ${blip.firmName}`}
                      onMouseEnter={() => setHoveredId(blip.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocus={() => setHoveredId(blip.id)}
                      onBlur={() => setHoveredId(null)}
                    >
                      <span className="absolute h-5 w-5 animate-ping rounded-full bg-sky-400/20" />
                    </button>
                    {isHovered ? (
                      <motion.div
                        role="tooltip"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-left text-[11px] text-zinc-900 shadow-playful backdrop-blur-md"
                      >
                        <span className="font-medium text-pitch-blue">Investor Online:</span>{" "}
                        <span className="text-zinc-900">{blip.firmName}</span>
                      </motion.div>
                    ) : null}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Market heat */}
        {!isCorner ? (
          <div className="w-full max-w-md space-y-3">
            <p className="text-center text-sm font-medium tracking-tight text-zinc-300">
              High interest in <span className="text-violet-300">{industryLabel}</span> this week.
            </p>
            <div className="relative h-3 w-full overflow-hidden rounded-full border border-white/10 bg-zinc-900/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-600 via-indigo-500 to-sky-500 shadow-[0_0_20px_rgba(99,102,241,0.35)]"
                style={{ width: `${Math.min(100, Math.max(0, heatPercent))}%` }}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.07] to-transparent" />
            </div>
            <div className="flex justify-between text-[10px] uppercase tracking-wider text-zinc-600">
              <span>Market heat</span>
              <span className="text-zinc-500">{heatPercent}%</span>
            </div>
          </div>
        ) : (
          <p className="w-full text-[10px] leading-snug text-zinc-500">
            Heat in <span className="text-violet-300/90">{industryLabel}</span> · {heatPercent}%
          </p>
        )}
      </div>
    </section>
  );
}
