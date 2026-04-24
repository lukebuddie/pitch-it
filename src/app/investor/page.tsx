"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  FolderKanban,
  MessageCircle,
  Radio,
  Sparkles,
} from "lucide-react";

type InvestorProfile = {
  full_name?: string | null;
  vc_firm_name?: string | null;
  is_verified?: boolean | null;
};

const CARDS = [
  {
    href: "/feed",
    title: "Feed",
    description: "Checkmark in Feed = Match. Swipe and match founders quickly.",
    icon: Radio,
    accent: "bg-white border-zinc-200 shadow-playful",
  },
  {
    href: "/investor/portfolio",
    title: "Portfolio",
    description: "Matched deals organized in a visual board with quick reminders.",
    icon: FolderKanban,
    accent: "bg-white border-zinc-200 shadow-playful",
  },
  {
    href: "/investor/messages",
    title: "Messages",
    description: "Rolodex of matched channels with latest message previews.",
    icon: MessageCircle,
    accent: "bg-white border-zinc-200 shadow-playful",
  },
] as const;

export default function InvestorPortalHomePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<InvestorProfile | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/investor/login");
        return;
      }

      const { data: profileRow } = await supabase
        .from("investor_profiles")
        .select("full_name, vc_firm_name, is_verified")
        .eq("id", user.id)
        .maybeSingle();

      const data = (profileRow as InvestorProfile | null) ?? null;
      setProfile(data ?? null);

      const row = data ?? null;
      if (row && row.is_verified === false) {
        router.push("/investor/pending");
        return;
      }

      setIsLoading(false);
    };

    void load();
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("verified") !== "1") return;
    const show = window.setTimeout(() => {
      setToast("You're verified — pick a workspace below.");
    }, 0);
    const hide = window.setTimeout(() => setToast(null), 4000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  if (isLoading) {
    return (
      <main className="flex min-h-[50vh] items-center justify-center text-zinc-500">
        Loading portal…
      </main>
    );
  }

  const firstName = profile?.full_name?.split(/\s+/)[0] ?? "Investor";

  return (
    <main className="min-h-screen bg-white px-4 pb-16 pt-8 text-zinc-900 sm:px-6">
      {toast ? (
        <div className="fixed left-1/2 top-20 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 shadow-playful backdrop-blur">
          {toast}
        </div>
      ) : null}

      <div className="mx-auto max-w-5xl">
        <div className="rounded-3xl border border-zinc-200 bg-white px-6 py-8 shadow-playful sm:px-10 sm:py-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex w-fit rounded-2xl bg-pitch-blue px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-white shadow-sm">
                Investor portal
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
                Welcome back, {firstName}
              </h1>
              {profile?.vc_firm_name ? (
                <p className="mt-2 text-sm text-zinc-500">{profile.vc_firm_name}</p>
              ) : (
                <p className="mt-2 text-sm text-zinc-500">Choose where to work next.</p>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Deal flow &amp; intelligence
            </div>
          </div>
        </div>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <li key={card.href}>
                <Link
                  href={card.href}
                  className={`group flex h-full flex-col rounded-3xl border p-6 transition hover:border-zinc-300 ${card.accent}`}
                >
                  <div className="mb-4 inline-flex rounded-2xl bg-zinc-50 p-3 text-zinc-900">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h2 className="text-lg font-semibold text-zinc-900">{card.title}</h2>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-500">{card.description}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-pitch-blue group-hover:opacity-80">
                    Open
                    <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mt-10 text-center text-xs text-zinc-600">
          Need help? Return to the{" "}
          <Link href="/" className="text-zinc-500 underline-offset-2 hover:text-zinc-900">
            marketing site
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
