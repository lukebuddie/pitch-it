"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Flame, Radar, Search, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import InvestorActivityRadar from "@/components/InvestorActivityRadar";
import Logo from "@/components/ui/Logo";

type Pitch = {
  industry?: string | null;
};

type InvestorDirectoryItem = {
  id: string;
  firmName: string;
  thesis: string;
  checkSize: string;
  logoText: string;
  tags: string[];
};

const RECENT_ACTIVITY = [
  "An AI-focused Seed Fund just viewed 5 pitches in your category.",
  "Two FinTech angels requested decks from high-retention startups.",
  "A Tier 1 SaaS fund reviewed 12 pre-seed pitches this morning.",
  "Consumer-focused micro-funds increased swipe activity by 18% this week.",
];

const INVESTOR_DIRECTORY: InvestorDirectoryItem[] = [
  {
    id: "atlas",
    firmName: "Atlas Ventures",
    thesis: "AI, SaaS",
    checkSize: "$250k - $1.2M",
    logoText: "AV",
    tags: ["Tier 1", "Fast Mover"],
  },
  {
    id: "northline",
    firmName: "Northline Capital",
    thesis: "FinTech, AI",
    checkSize: "$500k - $2M",
    logoText: "NC",
    tags: ["Institutional", "Operator-led"],
  },
  {
    id: "signal",
    firmName: "Signal Foundry",
    thesis: "Consumer, SaaS",
    checkSize: "$150k - $750k",
    logoText: "SF",
    tags: ["Community-backed", "Fast Mover"],
  },
  {
    id: "harbor",
    firmName: "Harbor Peak",
    thesis: "HealthTech, AI",
    checkSize: "$400k - $1.5M",
    logoText: "HP",
    tags: ["Deep Diligence", "Tier 1"],
  },
];

const HEATMAP_BASE = [
  { industry: "AI", swipes: 83 },
  { industry: "SaaS", swipes: 72 },
  { industry: "FinTech", swipes: 61 },
  { industry: "Consumer", swipes: 49 },
  { industry: "HealthTech", swipes: 44 },
  { industry: "Hardware", swipes: 31 },
];

export default function FounderResearchPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activityIndex, setActivityIndex] = useState(0);
  const [pitchIndustry, setPitchIndustry] = useState("AI");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadFounder = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) {
        router.push("/founder/login");
        return;
      }

      const { data, error: pitchErr } = await supabase
        .from("pitches")
        .select("industry")
        .eq("founder_email", user.email)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (pitchErr) {
        setError(pitchErr.message);
      } else {
        setError(null);
      }

      const latest = (data as Pitch | null)?.industry;
      if (latest) {
        setPitchIndustry(latest);
      }

      setIsLoading(false);
    };

    void loadFounder();
  }, [router]);

  useEffect(() => {
    const interval = setInterval(() => {
      setActivityIndex((prev) => (prev + 1) % RECENT_ACTIVITY.length);
    }, 6000);

    return () => clearInterval(interval);
  }, []);

  const filteredDirectory = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return INVESTOR_DIRECTORY;
    return INVESTOR_DIRECTORY.filter((item) => {
      const haystack = `${item.firmName} ${item.thesis} ${item.tags.join(" ")}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [searchQuery]);

  const heatmapData = useMemo(() => {
    return HEATMAP_BASE.map((row) => ({
      ...row,
      swipes: Math.min(100, row.swipes + (activityIndex % 5)),
    }));
  }, [activityIndex]);

  const optimizationTip = useMemo(() => {
    const normalized = pitchIndustry.toLowerCase();
    if (normalized.includes("ai")) {
      return "AI investors currently prefer 60-second demos over 90-second slides.";
    }
    if (normalized.includes("fintech")) {
      return "FinTech investors are rewarding transparent compliance slides early in the deck.";
    }
    if (normalized.includes("consumer")) {
      return "Consumer funds are prioritizing retention curves over top-of-funnel download spikes.";
    }
    return "Keep your first 20 seconds focused on traction and a single clear wedge.";
  }, [pitchIndustry]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white">
        <FounderDashboardSidebar />
        <main className="flex min-h-screen items-center justify-center pl-64 text-zinc-500">Loading VC Research...</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <FounderDashboardSidebar />
      <main className="min-h-screen pl-[17rem] pr-6 pt-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful"
          >
            <Logo variant="standard" className="h-12 w-[160px] sm:h-14 sm:w-[176px]" />
            <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Investor Activity + VC Research</p>
            <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Know your market before the next pitch update.</h1>
            {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
          </motion.div>

          <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
            <h2 className="text-lg font-semibold">Live Investor Activity</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Combined radar + research signal for your current industry.
            </p>
            <div className="mt-4">
              <InvestorActivityRadar industry={pitchIndustry} heatPercent={85} variant="full" />
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <motion.article
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06, duration: 0.35 }}
              className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful transition hover:border-zinc-300"
            >
              <div className="mb-3 inline-flex rounded-lg bg-cyan-500/20 p-2 text-cyan-300">
                <Radar className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold">Live Signals</h2>
              <p className="mt-1 text-sm text-zinc-500">Market Activity</p>
              <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
                <p className="text-sm text-zinc-900">{RECENT_ACTIVITY[activityIndex]}</p>
              </div>
            </motion.article>

            <motion.article
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.35 }}
              className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful transition hover:border-zinc-300"
            >
              <div className="mb-3 inline-flex rounded-lg bg-fuchsia-500/20 p-2 text-fuchsia-300">
                <Flame className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold">Platform Heatmap</h2>
              <p className="mt-1 text-sm text-zinc-500">Most swiped industries this week</p>
              <div className="mt-4 space-y-3">
                {heatmapData.map((row) => (
                  <div key={row.industry}>
                    <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
                      <span>{row.industry}</span>
                      <span>{row.swipes}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                        style={{ width: `${row.swipes}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </motion.article>
          </div>

          <motion.article
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14, duration: 0.35 }}
              className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful transition hover:border-zinc-300"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Investor Directory</h2>
                <p className="text-sm text-zinc-500">Partner names unlock after a match.</p>
              </div>
              <label className="inline-flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
                <Search className="h-4 w-4" />
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search firms, thesis, tags"
                  className="w-52 bg-transparent outline-none placeholder:text-zinc-500"
                />
              </label>
            </div>

            <div className="grid gap-3">
              {filteredDirectory.map((investor) => (
                <div
                  key={investor.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-playful"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-sm font-semibold text-zinc-900">
                      {investor.logoText}
                    </div>
                    <div>
                      <p className="font-medium text-zinc-900">{investor.firmName}</p>
                      <p className="text-sm text-zinc-500">Thesis: {investor.thesis}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-zinc-900">Typical check: {investor.checkSize}</p>
                    <div className="mt-1 flex flex-wrap justify-end gap-1.5">
                      {investor.tags.map((tag) => (
                        <span
                          key={`${investor.id}-${tag}`}
                          className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-500"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.article>

          <motion.article
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18, duration: 0.35 }}
            className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful transition hover:border-zinc-300"
          >
            <div className="mb-3 inline-flex rounded-lg bg-emerald-500/20 p-2 text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-semibold">Founder Toolbox</h2>
            <p className="mt-1 text-sm text-zinc-500">Pitch Optimization</p>
            <p className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-900">
              {optimizationTip}
            </p>
          </motion.article>
        </div>
      </main>
    </div>
  );
}

