"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileSearch, Loader2 } from "lucide-react";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import { supabase } from "@/lib/supabase";

type UsagePayload = {
  tier?: string;
  limit?: number;
  usedThisMonth?: number;
  error?: string;
};

export default function FounderTermSheetPage() {
  const router = useRouter();
  const [usage, setUsage] = useState<UsagePayload | null>(null);
  const [name1, setName1] = useState("Offer A");
  const [name2, setName2] = useState("Offer B");
  const [sheet1Text, setSheet1Text] = useState("");
  const [sheet2Text, setSheet2Text] = useState("");
  const [file1, setFile1] = useState<File | null>(null);
  const [file2, setFile2] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const loadUsage = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      router.push("/founder/login");
      return;
    }
    const res = await fetch("/api/term-sheet/usage", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const data = (await res.json()) as UsagePayload;
    if (!res.ok) {
      setUsage(null);
      return;
    }
    setUsage(data);
  }, [router]);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        router.push("/founder/login");
        return;
      }

      const fd = new FormData();
      fd.set("name1", name1.trim() || "Offer A");
      fd.set("name2", name2.trim() || "Offer B");
      if (file1) fd.set("sheet1", file1);
      else if (sheet1Text.trim()) fd.set("sheet1Text", sheet1Text);
      if (file2) fd.set("sheet2", file2);
      else if (sheet2Text.trim()) fd.set("sheet2Text", sheet2Text);

      const res = await fetch("/api/term-sheet/analyze", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const payload = (await res.json()) as {
        success?: boolean;
        analysis?: Record<string, unknown>;
        error?: string;
      };

      if (res.status === 429) {
        setError(payload.error ?? "Usage limit reached.");
        await loadUsage();
        return;
      }
      if (!res.ok) {
        setError(payload.error ?? "Analysis failed.");
        return;
      }
      if (payload.analysis) {
        setResult(payload.analysis);
      }
      await loadUsage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const limit = usage?.limit ?? 3;
  const used = usage?.usedThisMonth ?? 0;
  const showFreeCounter = limit !== -1;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <FounderDashboardSidebar />
      <main className="min-h-screen pl-[17rem] pr-6 py-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-zinc-200 bg-white shadow-playful">
              <FileSearch className="h-5 w-5 text-pitch-blue" aria-hidden />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Term Sheet Analyzer</h1>
              <p className="mt-1 text-sm text-zinc-500">
                Upload a PDF or paste text. Add a second offer to compare. AI explains terms in plain English.
              </p>
            </div>
          </div>

          {showFreeCounter ? (
            <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-sm text-zinc-700">
                <span className="font-semibold tabular-nums text-zinc-900">{used}</span> of{" "}
                <span className="font-semibold tabular-nums">{limit}</span> free analyses used this month
              </p>
              <Link
                href="/dashboard"
                className="mt-1 inline-block text-xs font-medium text-pitch-blue hover:underline"
              >
                Upgrade for unlimited
              </Link>
            </div>
          ) : null}

          <form
            className="space-y-5 rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful"
            onSubmit={(e) => void onSubmit(e)}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-900" htmlFor="name1">
                  Offer A label
                </label>
                <input
                  id="name1"
                  value={name1}
                  onChange={(e) => setName1(e.target.value)}
                  className="w-full rounded-2xl border border-zinc-200 px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-900" htmlFor="name2">
                  Offer B label (optional)
                </label>
                <input
                  id="name2"
                  value={name2}
                  onChange={(e) => setName2(e.target.value)}
                  className="w-full rounded-2xl border border-zinc-200 px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-900">Offer A — PDF or text</label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setFile1(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-zinc-900"
              />
              <textarea
                value={sheet1Text}
                onChange={(e) => setSheet1Text(e.target.value)}
                placeholder="Or paste term sheet text here…"
                rows={5}
                className="w-full rounded-2xl border border-zinc-200 px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-900">Offer B — PDF or text (optional)</label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setFile2(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-zinc-900"
              />
              <textarea
                value={sheet2Text}
                onChange={(e) => setSheet2Text(e.target.value)}
                placeholder="Second offer…"
                rows={5}
                className="w-full rounded-2xl border border-zinc-200 px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
              />
            </div>

            {error ? <p className="text-sm text-rose-600">{error}</p> : null}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-2xl bg-pitch-blue px-5 py-2.5 text-sm font-semibold text-white shadow-playful transition hover:opacity-90 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Analyze
            </button>
          </form>

          {result ? (
            <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
              <h2 className="text-lg font-semibold">Results</h2>
              <pre className="mt-4 max-h-[480px] overflow-auto rounded-2xl bg-zinc-950 p-4 text-xs text-zinc-100">
                {JSON.stringify(result, null, 2)}
              </pre>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}
