"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/lib/supabase";
import { Flame, TrendingUp } from "lucide-react";

type PitchRow = {
  id: string;
  startup_name?: string | null;
  industry?: string | null;
  the_ask?: string | null;
  funding_goal?: string | null;
  previous_companies?: string | null;
  founder_background?: string | null;
};

type InteractionRow = {
  pitch_id?: string | null;
};

type ConnectionRow = {
  pitch_id?: string | null;
  created_at?: string | null;
};

const MONEY = /\$[\d,.]+[kKmMbB]?/gi;
const FAANG_PATTERN =
  /(google|alphabet|gmail|meta|facebook|instagram|whatsapp|amazon|apple|netflix|microsoft|openai|faang|ex-?\s*faang)/i;

function parseMoneyToken(raw: string): number | null {
  const cleaned = raw.replace(/[$,]/g, "").trim();
  const m = cleaned.match(/^([\d.]+)\s*([kKmMbB]?)$/i);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (Number.isNaN(n)) return null;
  const u = (m[2] || "").toUpperCase();
  if (u === "K") n *= 1_000;
  if (u === "M") n *= 1_000_000;
  if (u === "B") n *= 1_000_000_000;
  return n;
}

/** Prefer second $ figure as valuation; else look for pre-money / valuation phrasing. */
function estimateValuationUsd(ask: string | null | undefined): number | null {
  if (!ask?.trim()) return null;
  const tokens = ask.match(MONEY);
  if (tokens && tokens.length >= 2) {
    const v = parseMoneyToken(tokens[1]);
    if (v != null) return v;
  }
  const pre = ask.match(/pre[- ]?money[^$]*\$(\s*[\d,.]+[kKmMbB]?)/i);
  if (pre?.[1]) {
    const v = parseMoneyToken("$" + pre[1].trim());
    if (v != null) return v;
  }
  const val = ask.match(/valuation[^$]*\$(\s*[\d,.]+[kKmMbB]?)/i);
  if (val?.[1]) {
    const v = parseMoneyToken("$" + val[1].trim());
    if (v != null) return v;
  }
  return null;
}

function hasExBigTechPedigree(p: PitchRow): boolean {
  const blob = `${p.previous_companies ?? ""} ${p.founder_background ?? ""}`;
  return FAANG_PATTERN.test(blob);
}

function anonymizeLabel(industry: string | null, rank: number): string {
  const sector = industry?.trim() || "General";
  return `${sector} · Deal #${rank + 1}`;
}

const BAR_COLORS = ["#34d399", "#2dd4bf", "#22d3ee", "#38bdf8", "#818cf8", "#a78bfa", "#f472b6"];

export default function InvestorInsightsPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pitches, setPitches] = useState<PitchRow[]>([]);
  const [interactions, setInteractions] = useState<InteractionRow[]>([]);
  const [connections, setConnections] = useState<ConnectionRow[]>([]);
  const [weekCutoffMs] = useState(() => Date.now() - 7 * 24 * 60 * 60 * 1000);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError(null);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/investor/login");
        return;
      }

      const { data: pitchData, error: pe } = await supabase.from("pitches").select("*").eq("is_active", true);

      if (pe) {
        setError(pe.message);
        setIsLoading(false);
        return;
      }

      const { data: intData, error: ie } = await supabase.from("interactions").select("pitch_id");

      if (ie) {
        setError(ie.message);
        setIsLoading(false);
        return;
      }

      const { data: connData, error: ce } = await supabase.from("connections").select("pitch_id, created_at");

      if (ce) {
        setError(ce.message);
        setIsLoading(false);
        return;
      }

      setPitches((pitchData as PitchRow[]) ?? []);
      setInteractions((intData as InteractionRow[]) ?? []);
      setConnections((connData as ConnectionRow[]) ?? []);
      setIsLoading(false);
    };

    void load();
  }, [router]);

  const pitchById = useMemo(() => new Map(pitches.map((p) => [p.id, p])), [pitches]);

  const industrySwipeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of interactions) {
      const pid = row.pitch_id;
      if (!pid) continue;
      const pitch = pitchById.get(pid);
      const ind = pitch?.industry?.trim() || "Unspecified";
      counts.set(ind, (counts.get(ind) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([industry, swipes]) => ({ industry, swipes }))
      .sort((a, b) => b.swipes - a.swipes)
      .slice(0, 8);
  }, [interactions, pitchById]);

  const avgValuationBySector = useMemo(() => {
    const bySector = new Map<string, number[]>();
    for (const p of pitches) {
      const sector = p.industry?.trim() || "Unspecified";
      const v = estimateValuationUsd(p.the_ask ?? null);
      if (v == null) continue;
      const list = bySector.get(sector) ?? [];
      list.push(v);
      bySector.set(sector, list);
    }
    return [...bySector.entries()]
      .map(([sector, values]) => ({
        sector,
        avgM: values.reduce((a, b) => a + b, 0) / values.length / 1_000_000,
      }))
      .filter((r) => r.avgM > 0)
      .sort((a, b) => b.avgM - a.avgM)
      .slice(0, 8);
  }, [pitches]);

  const pedigreeTrends = useMemo(() => {
    const withText = pitches.filter(
      (p) => (p.previous_companies?.trim() || p.founder_background?.trim()) && String(p.previous_companies || p.founder_background).length > 3
    );
    const total = withText.length;
    const exBigTech = withText.filter(hasExBigTechPedigree).length;
    const pctFaang = total > 0 ? Math.round((exBigTech / total) * 100) : 0;

    return {
      totalProfiled: total,
      pctExBigTech: pctFaang,
      pctOtherStated: total > 0 ? 100 - pctFaang : 0,
      activePitches: pitches.length,
      exBigTechCount: exBigTech,
    };
  }, [pitches]);

  const hotDeals = useMemo(() => {
    if (weekCutoffMs == null) {
      return [];
    }
    const cutoff = weekCutoffMs;
    const counts = new Map<string, number>();
    const hasCreatedAt = connections.some((c) => Boolean(c.created_at));

    for (const c of connections) {
      const pid = c.pitch_id;
      if (!pid) continue;
      if (hasCreatedAt) {
        if (!c.created_at) continue;
        const t = new Date(c.created_at).getTime();
        if (t < cutoff) continue;
      }
      counts.set(pid, (counts.get(pid) ?? 0) + 1);
    }

    const ranked = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    return ranked.map(([pitchId, introCount], rank) => {
      const pitch = pitchById.get(pitchId);
      return {
        pitchId,
        introCount,
        rank,
        label: anonymizeLabel(pitch?.industry ?? null, rank),
        hint: pitch?.funding_goal?.trim() || pitch?.the_ask?.slice(0, 60) || "—",
      };
    });
  }, [connections, pitchById, weekCutoffMs]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white text-zinc-500">
        Loading insights…
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-zinc-900 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500/90">Pattern recognition</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">Investor Insights</h1>
            <p className="mt-2 max-w-xl text-sm text-zinc-500">
              Platform-wide signals from swipes, stated asks, and intro velocity. Valuations are estimated from &ldquo;The
              Ask&rdquo; text where possible.
            </p>
          </div>
            <Link
              href="/investor"
              className="shrink-0 rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 shadow-playful hover:border-zinc-300"
            >
              Portal home
            </Link>
        </header>

        {error ? <p className="text-sm text-rose-400">{error}</p> : null}

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-playful sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-emerald-400" />
              <h2 className="text-lg font-semibold text-zinc-900">Most active industries</h2>
            </div>
            <p className="mb-4 text-xs text-zinc-500">Total platform swipes (right) by pitch industry.</p>
            {industrySwipeCounts.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-600">No swipe data yet.</p>
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={industrySwipeCounts} margin={{ top: 8, right: 8, left: 0, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis dataKey="industry" tick={{ fill: "#a1a1aa", fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={60} />
                    <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: "8px", fontSize: "12px" }}
                      labelStyle={{ color: "#fafafa" }}
                    />
                    <Bar dataKey="swipes" radius={[4, 4, 0, 0]}>
                      {industrySwipeCounts.map((_, i) => (
                        <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-playful sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-sky-400" />
              <h2 className="text-lg font-semibold text-zinc-900">Avg. valuation by sector</h2>
            </div>
            <p className="mb-4 text-xs text-zinc-500">Parsed from pitch &ldquo;The Ask&rdquo; (second $ figure or valuation line). Shown in $M.</p>
            {avgValuationBySector.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-600">No parseable valuations yet. Add structured asks in onboarding.</p>
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={avgValuationBySector} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis type="number" tick={{ fill: "#a1a1aa", fontSize: 11 }} tickFormatter={(v) => `${Number(v).toFixed(0)}M`} />
                    <YAxis type="category" dataKey="sector" width={88} tick={{ fill: "#a1a1aa", fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: "8px", fontSize: "12px" }}
                      formatter={(value) => {
                        const n = typeof value === "number" ? value : Number(value);
                        return [`~$${Number.isFinite(n) ? n.toFixed(1) : "—"}M avg`, "Valuation"];
                      }}
                    />
                    <Bar dataKey="avgM" fill="#38bdf8" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-playful sm:p-6">
          <h2 className="text-lg font-semibold text-zinc-900">Founder pedigree trends</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Heuristic match on prior roles / bio for Big Tech &amp; FAANG-adjacent keywords (Google, Meta, Amazon, Apple,
            Microsoft, Netflix, OpenAI, etc.).
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Ex-big-tech signal</p>
              <p className="mt-2 text-3xl font-semibold text-emerald-400">{pedigreeTrends.pctExBigTech}%</p>
              <p className="mt-1 text-xs text-zinc-500">of profiled pitches ({pedigreeTrends.totalProfiled} with bio text)</p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Other stated backgrounds</p>
              <p className="mt-2 text-3xl font-semibold text-zinc-900">{pedigreeTrends.pctOtherStated}%</p>
              <p className="mt-1 text-xs text-zinc-500">remainder in the same cohort</p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Active pitches</p>
              <p className="mt-2 text-3xl font-semibold text-zinc-900">{pedigreeTrends.activePitches}</p>
              <p className="mt-1 text-xs text-zinc-500">live on the platform</p>
            </div>
          </div>

          <div className="mt-6">
            <p className="text-xs font-medium text-zinc-500">Relative mix (CSS)</p>
            <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-zinc-200">
              {pedigreeTrends.totalProfiled > 0 ? (
                <>
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-amber-400"
                    style={{ width: `${pedigreeTrends.pctExBigTech}%` }}
                    title="Ex-big-tech"
                  />
                  <div className="h-full flex-1 bg-zinc-300" title="Other" />
                </>
              ) : (
                <div className="h-full w-full bg-zinc-300" />
              )}
            </div>
            <div className="mt-2 flex gap-4 text-[10px] text-zinc-500">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Ex-big-tech / FAANG-adjacent
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-zinc-600" /> Other
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-playful sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Flame className="h-6 w-6 text-amber-500" />
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Hot deals · competitive intelligence</h2>
              <p className="text-xs text-zinc-500">
                Startups with the most Request Intro signals
                {connections.some((c) => c.created_at) ? " in the last 7 days" : " (all-time — add created_at on connections for weekly window)"}
                {" · "}
                names anonymized.
              </p>
            </div>
          </div>

          {hotDeals.length === 0 ? (
            <p className="py-6 text-sm text-zinc-600">No intro requests in the trailing week yet.</p>
          ) : (
            <ul className="space-y-3">
              {hotDeals.map((d) => (
                <li
                  key={d.pitchId}
                  className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-playful sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-zinc-900">{d.label}</p>
                    <p className="mt-0.5 text-xs text-zinc-500 line-clamp-2">{d.hint}</p>
                  </div>
                  <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                    <span className="rounded-full border border-amber-400/50 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-700">
                      {d.introCount} intro{d.introCount === 1 ? "" : "s"}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-zinc-600">This week</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
