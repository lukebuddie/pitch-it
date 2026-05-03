"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type ViewerRow = {
  userId: string;
  name: string;
  firmName: string | null;
  viewedAt: string;
};

type ViewersPayload =
  | { locked: true; count: number; viewers: unknown[] }
  | { locked: false; count: number; viewers: ViewerRow[] };

type BelieverPayload =
  | { locked: true }
  | {
      locked: false;
      believerCount: number;
      universities: Record<string, number>;
      stages: Record<string, number>;
      industries: Record<string, number>;
    };

const PLACEHOLDER_NAMES = ["Jordan M.", "Alex R.", "Sam T."];

function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return "?";
  if (p.length === 1) return p[0]!.slice(0, 2).toUpperCase();
  return `${p[0]![0] ?? ""}${p[1]![0] ?? ""}`.toUpperCase() || "?";
}

function formatViewedAt(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function breakdownList(label: string, map: Record<string, number>) {
  const entries = Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (entries.length === 0) {
    return <p className="mt-2 text-sm text-zinc-500">No data yet.</p>;
  }
  return (
    <div className="mt-2 space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <ul className="space-y-1 text-sm text-zinc-800">
        {entries.map(([k, v]) => (
          <li key={k} className="flex justify-between gap-2 rounded-lg bg-zinc-50 px-2 py-1">
            <span className="truncate">{k}</span>
            <span className="shrink-0 tabular-nums font-semibold text-zinc-600">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DashboardProInsights({ activePitchId }: { activePitchId: string | null }) {
  const [viewers, setViewers] = useState<ViewersPayload | null>(null);
  const [believers, setBelievers] = useState<BelieverPayload | null>(null);

  useEffect(() => {
    if (!activePitchId) {
      setViewers(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token || cancelled) return;
      const res = await fetch(`/api/founder/pitch-viewers?pitchId=${encodeURIComponent(activePitchId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await res.json()) as ViewersPayload & { error?: string };
      if (cancelled || !res.ok) return;
      setViewers(payload);
    })();
    return () => {
      cancelled = true;
    };
  }, [activePitchId]);

  useEffect(() => {
    if (!activePitchId) {
      setBelievers(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token || cancelled) return;
      const res = await fetch(`/api/founder/believer-analytics?pitchId=${encodeURIComponent(activePitchId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await res.json()) as BelieverPayload & { error?: string };
      if (cancelled || !res.ok) return;
      setBelievers(payload);
    })();
    return () => {
      cancelled = true;
    };
  }, [activePitchId]);

  if (!activePitchId) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <h2 className="text-lg font-semibold text-zinc-900">Who viewed this pitch</h2>
        <p className="mt-1 text-sm text-zinc-500">
          {viewers ? `${viewers.count} logged profile ${viewers.count === 1 ? "view" : "views"}` : "Loading…"}
        </p>

        {!viewers ? (
          <p className="mt-4 text-sm text-zinc-500">Loading viewers…</p>
        ) : viewers.locked ? (
          <div className="mt-4">
            <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
              <ul className="space-y-3 blur-[6px] select-none">
                {PLACEHOLDER_NAMES.map((n) => (
                  <li key={n} className="flex items-center gap-3">
                    <div className="h-10 w-10 shrink-0 rounded-full bg-zinc-300" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3 w-32 rounded bg-zinc-300" />
                      <div className="h-2 w-24 rounded bg-zinc-200" />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-white/90 via-white/40 to-transparent" />
            </div>
            <Link
              href="/upgrade"
              className="mt-4 inline-flex rounded-xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Upgrade to see who
            </Link>
          </div>
        ) : (
          <ul className="mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
            {viewers.viewers.length === 0 ? (
              <li className="text-sm text-zinc-500">No investor profile views recorded yet.</li>
            ) : (
              viewers.viewers.map((v) => (
                <li key={v.userId} className="flex items-start gap-3 rounded-xl border border-zinc-100 bg-zinc-50/80 px-3 py-2">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pitch-blue/15 text-xs font-bold text-pitch-blue">
                    {initials(v.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-zinc-900">{v.name}</p>
                    {v.firmName ? <p className="truncate text-xs text-zinc-600">{v.firmName}</p> : null}
                    <p className="mt-0.5 text-[11px] text-zinc-400">Viewed {formatViewedAt(v.viewedAt)}</p>
                  </div>
                </li>
              ))
            )}
          </ul>
        )}
      </section>

      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <h2 className="text-lg font-semibold text-zinc-900">Believer analytics</h2>
        <p className="mt-1 text-sm text-zinc-500">Audience breakdown from public believers on your pitch.</p>

        {!believers ? (
          <p className="mt-4 text-sm text-zinc-500">Loading…</p>
        ) : believers.locked ? (
          <div className="mt-4 rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 p-4">
            <p className="text-sm text-zinc-600">
              See universities, stages, and industries for everyone who clicked “I believe in this.”
            </p>
            <Link
              href="/upgrade"
              className="mt-3 inline-flex rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Unlock with Founder Pro
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-sm font-medium text-zinc-700">
              <span className="tabular-nums font-bold text-zinc-900">{believers.believerCount}</span> believers with a
              profile on Pitch It!
            </p>
            {breakdownList("University", believers.universities)}
            {breakdownList("Stage", believers.stages)}
            {breakdownList("Industry", believers.industries)}
          </div>
        )}
      </section>
    </div>
  );
}
