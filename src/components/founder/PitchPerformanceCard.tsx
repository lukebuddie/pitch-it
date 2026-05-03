"use client";

import type { ReactNode } from "react";
import { Eye, Handshake, Heart, Users } from "lucide-react";

type PitchPerformanceCardProps = {
  viewsCount: number;
  matchesCount: number;
  publicLikesCount: number;
  pendingCoFounderCount: number;
  /** Rendered below the social stat row (e.g. expandable request list). */
  coFounderPanel?: ReactNode;
};

export default function PitchPerformanceCard({
  viewsCount,
  matchesCount,
  publicLikesCount,
  pendingCoFounderCount,
  coFounderPanel,
}: PitchPerformanceCardProps) {
  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful backdrop-blur-xl">
      <h2 className="text-lg font-semibold tracking-tight text-zinc-900">My Pitch analytics</h2>
      <p className="mt-1 text-sm text-zinc-500">How investors are engaging with your pitch right now.</p>

      <div className="mt-6 rounded-2xl border border-pitch-blue/25 bg-gradient-to-br from-pitch-blue/[0.07] via-white to-zinc-50/90 px-6 py-8 shadow-[0_0_40px_-12px_rgba(59,130,246,0.35)]">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-center sm:gap-8">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-pitch-blue/35 bg-pitch-blue/10 shadow-inner">
            <Heart className="h-10 w-10 fill-pitch-blue/15 text-pitch-blue" strokeWidth={1.75} aria-hidden />
          </div>
          <div className="text-center sm:text-left">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-pitch-blue/90">Believers</p>
            {publicLikesCount > 0 ? (
              <p className="mt-2 text-4xl font-bold tabular-nums tracking-tight text-pitch-blue">{publicLikesCount}</p>
            ) : (
              <p className="mt-2 text-4xl font-bold tracking-tight text-pitch-blue">Be the first to share</p>
            )}
            <p className="mt-2 text-sm text-zinc-500">people believe in this idea</p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-5 backdrop-blur-xl">
          <div
            className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full bg-sky-500/20 blur-2xl"
            aria-hidden
          />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 shadow-[0_0_28px_-4px_rgba(56,189,248,0.55)]">
              <Eye className="h-6 w-6 text-sky-600" strokeWidth={1.5} aria-hidden />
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
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 shadow-[0_0_28px_-4px_rgba(16,185,129,0.35)]">
              <Handshake className="h-6 w-6 text-emerald-600" strokeWidth={1.5} aria-hidden />
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500">Matches</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-zinc-900">{matchesCount}</p>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-5 backdrop-blur-xl sm:col-span-1">
          <div
            className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full bg-violet-500/15 blur-2xl"
            aria-hidden
          />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/10 shadow-[0_0_28px_-4px_rgba(139,92,246,0.35)]">
              <Users className="h-6 w-6 text-violet-600" strokeWidth={1.5} aria-hidden />
            </div>
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500">Co-founder Requests</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-zinc-900">
                {pendingCoFounderCount}
              </p>
              <p className="mt-2 text-xs text-zinc-500">want to build with you</p>
            </div>
          </div>
        </div>
      </div>

      {coFounderPanel ? <div className="mt-4">{coFounderPanel}</div> : null}
    </section>
  );
}
