"use client";

import { Eye, Handshake } from "lucide-react";

type PitchPerformanceCardProps = {
  viewsCount: number;
  matchesCount: number;
};

export default function PitchPerformanceCard({ viewsCount, matchesCount }: PitchPerformanceCardProps) {
  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful backdrop-blur-xl">
      <h2 className="text-lg font-semibold tracking-tight text-zinc-900">My Pitch analytics</h2>
      <p className="mt-1 text-sm text-zinc-500">How investors are engaging with your pitch right now.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-5 backdrop-blur-xl">
          <div
            className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full bg-sky-500/20 blur-2xl"
            aria-hidden
          />
          <div className="relative flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 shadow-[0_0_28px_-4px_rgba(56,189,248,0.55)]">
              <Eye className="h-6 w-6 text-sky-300" strokeWidth={1.5} aria-hidden />
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500">Views</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-zinc-900">{viewsCount}</p>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-5 backdrop-blur-xl">
          <div
            className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full bg-emerald-500/15 blur-2xl"
            aria-hidden
          />
          <div className="relative flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 shadow-[0_0_28px_-4px_rgba(16,185,129,0.35)]">
              <Handshake className="h-6 w-6 text-emerald-500" strokeWidth={1.5} aria-hidden />
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500">Matches</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-zinc-900">{matchesCount}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
