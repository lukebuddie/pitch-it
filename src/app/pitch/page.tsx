"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

const ONE_LINER_MAX = 140;

const STAGE_OPTIONS = [
  { value: "idea", label: "Idea — concept, no product yet" },
  { value: "pre-seed", label: "Pre-seed — MVP or early prototype" },
  { value: "seed", label: "Seed — product exists, finding PMF" },
  { value: "series-a", label: "Series A — scaling a proven model" },
  { value: "series-b", label: "Series B — expanding at scale" },
] as const;

const SKILL_OPTIONS = [
  "Engineer",
  "Designer",
  "Marketer",
  "Sales",
  "Domain Expert",
  "Operations",
  "Legal",
] as const;

const INDUSTRY_OPTIONS = ["", "SaaS", "FinTech", "AI", "Consumer", "HealthTech", "Hardware"] as const;

const DRAFT_KEY = "vd_quick_pitch_draft";

type Draft = {
  startupName: string;
  oneLiner: string;
  stage: string;
  industry: string;
  skillSeeking: string;
  university: string;
};

export default function QuickPitchPage() {
  const router = useRouter();
  const [startupName, setStartupName] = useState("");
  const [oneLiner, setOneLiner] = useState("");
  const [stage, setStage] = useState("");
  const [industry, setIndustry] = useState("");
  const [skillSeeking, setSkillSeeking] = useState("");
  const [university, setUniversity] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      if (d.startupName) setStartupName(d.startupName);
      if (d.oneLiner) setOneLiner(d.oneLiner);
      if (d.stage) setStage(d.stage);
      if (d.industry) setIndustry(d.industry);
      if (d.skillSeeking) setSkillSeeking(d.skillSeeking);
      if (d.university) setUniversity(d.university);
      if (d.industry || d.skillSeeking || d.university) setMoreOpen(true);
    } catch {
      /* ignore */
    }
  }, []);

  const canSubmit = useMemo(() => {
    return Boolean(
      startupName.trim() && oneLiner.trim() && stage && oneLiner.trim().length <= ONE_LINER_MAX && !isSubmitting
    );
  }, [startupName, oneLiner, stage, isSubmitting]);

  const persistDraft = () => {
    const draft: Draft = {
      startupName,
      oneLiner,
      stage,
      industry,
      skillSeeking,
      university,
    };
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  };

  const clearDraft = () => {
    sessionStorage.removeItem(DRAFT_KEY);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!canSubmit) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      persistDraft();
      const params = new URLSearchParams();
      params.set("redirect", "/founder/explore");
      params.set(
        "message",
        "Create a free account to track who believes in your idea"
      );
      router.push(`/founder/login?${params.toString()}`);
      return;
    }

    setIsSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error("Please sign in again.");
      }

      const res = await fetch("/api/pitch/quick-submit", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          startup_name: startupName.trim(),
          one_liner: oneLiner.trim(),
          startup_stage: stage,
          industry: industry.trim() || null,
          skill_seeking: skillSeeking.trim() || null,
          university: university.trim() || null,
        }),
      });

      const payload = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not save your pitch.");
      }

      clearDraft();
      router.push("/founder/explore?quick_pitch=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-white px-4 py-10 text-zinc-900">
      <div className="mx-auto w-full max-w-lg">
        <header className="mb-6 text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.35em] text-pitch-blue">Pitch It!</p>
          <p className="mt-2 text-sm text-zinc-500">Turn your idea into momentum.</p>
        </header>

        <div className="mb-6 flex rounded-2xl border border-zinc-200 bg-zinc-50 p-1">
          <div className="flex-1 rounded-xl bg-white px-3 py-2 text-center text-sm font-semibold text-zinc-900 shadow-sm">
            I have an idea
          </div>
          <button
            type="button"
            onClick={() => router.push("/founder/explore")}
            className="flex-1 rounded-xl px-3 py-2 text-sm font-semibold text-zinc-500 transition hover:bg-white/60 hover:text-zinc-900"
          >
            I want to find one
          </button>
        </div>

        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
          <form className="space-y-5" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-2">
              <label htmlFor="startupName" className="text-sm font-medium text-zinc-900">
                Startup name or idea title
              </label>
              <input
                id="startupName"
                value={startupName}
                onChange={(e) => setStartupName(e.target.value)}
                placeholder="What are you building?"
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
                maxLength={120}
                autoComplete="off"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="oneLiner" className="text-sm font-medium text-zinc-900">
                One-liner
              </label>
              <textarea
                id="oneLiner"
                value={oneLiner}
                onChange={(e) => setOneLiner(e.target.value)}
                placeholder="One sentence — what problem does this solve?"
                rows={3}
                maxLength={ONE_LINER_MAX}
                className="w-full resize-y rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm leading-relaxed outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />
              <p className="text-right text-xs text-zinc-400">
                {oneLiner.length}/{ONE_LINER_MAX}
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="stage" className="text-sm font-medium text-zinc-900">
                Stage
              </label>
              <select
                id="stage"
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              >
                <option value="">Select stage</option>
                {STAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl border border-zinc-100 bg-zinc-50/80">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm font-medium text-zinc-700 transition hover:bg-zinc-100/80"
              >
                {moreOpen ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />
                )}
                <span>+ Add more details to attract co-founders</span>
              </button>
              {moreOpen ? (
                <div className="space-y-4 border-t border-zinc-100 px-3 pb-4 pt-2">
                  <div className="space-y-2">
                    <label htmlFor="industry" className="text-xs font-medium text-zinc-600">
                      Industry
                    </label>
                    <select
                      id="industry"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                    >
                      {INDUSTRY_OPTIONS.map((opt) => (
                        <option key={opt || "empty"} value={opt}>
                          {opt === "" ? "Optional — select industry" : opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="skillSeeking" className="text-xs font-medium text-zinc-600">
                      Skill you&apos;re seeking
                    </label>
                    <select
                      id="skillSeeking"
                      value={skillSeeking}
                      onChange={(e) => setSkillSeeking(e.target.value)}
                      className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                    >
                      <option value="">Optional</option>
                      {SKILL_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="university" className="text-xs font-medium text-zinc-600">
                      University
                    </label>
                    <input
                      id="university"
                      value={university}
                      onChange={(e) => setUniversity(e.target.value)}
                      placeholder="e.g. UC Berkeley"
                      className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                      maxLength={120}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            {error ? <p className="text-sm text-rose-600">{error}</p> : null}

            <button
              type="submit"
              disabled={!canSubmit}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-pitch-blue px-4 py-3 text-sm font-semibold text-white shadow-playful transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              That&apos;s enough to start →
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-zinc-500">
            Full profile?{" "}
            <Link href="/onboarding" className="font-medium text-pitch-blue hover:underline">
              Complete onboarding
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
