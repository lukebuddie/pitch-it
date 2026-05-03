"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart2,
  Check,
  CheckCheck,
  Download,
  Eye,
  FileText,
  Loader2,
  Minus,
  TrendingUp,
} from "lucide-react";
import { FOUNDER_PRO_FEATURES } from "@/lib/tiers/config";
import { supabase } from "@/lib/supabase";

const ICON_MAP = {
  Eye,
  FileText,
  TrendingUp,
  BarChart2,
  CheckCheck,
  Download,
} as const;

export default function UpgradePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billing, setBilling] = useState<"month" | "year">("month");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!user) {
        router.replace("/founder/login?redirect=/upgrade");
        return;
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const pricingLabel = useMemo(() => {
    if (billing === "year") {
      return (
        <>
          <span className="text-4xl font-bold tabular-nums text-zinc-900">$149</span>
          <span className="text-zinc-500">/year</span>
        </>
      );
    }
    return (
      <>
        <span className="text-4xl font-bold tabular-nums text-zinc-900">$19</span>
        <span className="text-zinc-500">/month</span>
      </>
    );
  }, [billing]);

  const startCheckout = async () => {
    setError(null);
    setBusy(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        router.push("/founder/login?redirect=/upgrade");
        return;
      }

      const res = await fetch("/api/stripe/create-checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ billingInterval: billing }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not start checkout.");
      }
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      throw new Error("No checkout URL returned.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 text-zinc-500">
        <Loader2 className="h-8 w-8 animate-spin text-pitch-blue" aria-hidden />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-12 text-zinc-900">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard" className="text-sm font-medium text-pitch-blue hover:underline">
          ← Back to dashboard
        </Link>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Founder Pro</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-600">
              Ship your fundraise with investor visibility, unlimited term sheet review, and tools that turn intros into
              momentum.
            </p>

            <ul className="mt-10 space-y-6">
              {FOUNDER_PRO_FEATURES.map((f) => {
                const Icon = ICON_MAP[f.icon as keyof typeof ICON_MAP];
                return (
                  <li key={f.id} className="flex gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-white shadow-sm">
                      <Icon className="h-5 w-5 text-pitch-blue" aria-hidden />
                    </div>
                    <div>
                      <p className="font-semibold text-zinc-900">{f.label}</p>
                      <p className="mt-1 text-sm leading-relaxed text-zinc-600">{f.description}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <aside className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-playful">
            <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">Pricing</p>

            <div className="mt-4 flex justify-center rounded-full border border-zinc-200 bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setBilling("month")}
                className={`flex-1 rounded-full px-3 py-2 text-xs font-semibold transition ${
                  billing === "month" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling("year")}
                className={`flex-1 rounded-full px-3 py-2 text-xs font-semibold transition ${
                  billing === "year" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"
                }`}
              >
                Yearly
              </button>
            </div>

            {billing === "year" ? (
              <p className="mt-3 text-center text-xs font-medium text-emerald-700">Save about 35% vs monthly</p>
            ) : (
              <p className="mt-3 text-center text-xs text-zinc-400">&nbsp;</p>
            )}

            <p className="mt-4 flex items-baseline justify-center gap-1">{pricingLabel}</p>

            {error ? <p className="mt-4 text-center text-sm text-rose-600">{error}</p> : null}

            <button
              type="button"
              disabled={busy}
              onClick={() => void startCheckout()}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-pitch-blue py-3.5 text-sm font-semibold text-white shadow-playful transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Start Free Trial
            </button>

            <p className="mt-4 text-center text-xs leading-relaxed text-zinc-500">7 days free</p>
            <p className="mt-2 text-center text-xs leading-relaxed text-zinc-500">No credit card required for trial</p>
            <p className="mt-1 text-center text-xs leading-relaxed text-zinc-500">Cancel anytime</p>

            <p className="mt-6 text-center text-[11px] text-zinc-400">Secure checkout powered by Stripe.</p>
          </aside>
        </div>

        <div className="mx-auto mt-16 max-w-3xl border-t border-zinc-200 pt-10">
          <h2 className="text-center text-sm font-semibold uppercase tracking-wide text-zinc-500">Free vs Pro</h2>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[320px] border-collapse text-left text-sm text-zinc-800">
              <thead>
                <tr className="border-b border-zinc-200">
                  <th className="py-2 pr-4 font-medium text-zinc-600">Feature</th>
                  <th className="py-2 px-3 font-medium text-zinc-600">Free</th>
                  <th className="py-2 pl-3 font-medium text-zinc-600">Pro</th>
                </tr>
              </thead>
              <tbody>
                {FOUNDER_PRO_FEATURES.map((f) => (
                  <tr key={f.id} className="border-b border-zinc-100">
                    <td className="py-3 pr-4 text-zinc-700">{f.label}</td>
                    <td className="py-3 px-3 text-zinc-400">
                      <span className="inline-flex items-center gap-1" aria-label="Not included">
                        <Minus className="h-4 w-4" aria-hidden />
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-emerald-600">
                      <span className="inline-flex items-center gap-1" aria-label="Included">
                        <Check className="h-4 w-4" aria-hidden />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-center text-xs text-zinc-500">
            Free still includes core Pitch It! tools; Pro unlocks the rows above in full.
          </p>
        </div>
      </div>
    </main>
  );
}
