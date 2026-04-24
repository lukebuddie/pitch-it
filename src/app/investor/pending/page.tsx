"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Building2, Clock, LogOut, ShieldCheck } from "lucide-react";

type InvestorProfile = {
  id?: string | null;
  user_id?: string | null;
  full_name?: string | null;
  vc_firm_name?: string | null;
  is_verified?: boolean | null;
};

export default function InvestorPendingPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<InvestorProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const headingName = useMemo(() => profile?.full_name?.split(" ")?.[0] || "Investor", [profile?.full_name]);

  useEffect(() => {
    const loadAndPoll = async () => {
      setError(null);
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/investor/login");
        return;
      }

      const fetchProfile = async () => {
        const { data, error: fetchError } = await supabase
          .from("investor_profiles")
          .select("*")
          .eq("id", user.id)
          .limit(1)
          .maybeSingle();

        if (fetchError) {
          setError(fetchError.message);
          return;
        }

        const row = (data as InvestorProfile | null) ?? null;
        setProfile(row);

        if (row?.is_verified) {
          setToast("Verified! Redirecting to deal flow...");
          setTimeout(() => {
            router.push("/investor?verified=1");
          }, 800);
        }
      };

      await fetchProfile();

      const interval = setInterval(() => {
        void fetchProfile();
      }, 10_000);

      return () => clearInterval(interval);
    };

    void loadAndPoll();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-white px-4 py-12 text-zinc-900">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-28 top-0 h-96 w-96 rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="absolute right-0 top-24 h-[28rem] w-[28rem] rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      {toast ? (
        <div className="fixed left-1/2 top-6 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-2xl border border-zinc-200 bg-pitch-green/10 p-3 text-sm text-zinc-900 shadow-playful backdrop-blur">
          {toast}
        </div>
      ) : null}

      <section className="relative mx-auto w-full max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="text-sm font-semibold text-zinc-900">
            Venture Discovery
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-2 rounded-2xl border border-pitch-blue bg-pitch-blue px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        <div className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-playful backdrop-blur">
          <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Investor Verification</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl">
            Application Received, {headingName}.
          </h1>
          <p className="mt-3 max-w-2xl text-zinc-500">
            We’ll notify you as soon as your investor profile is approved.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-playful">
            <div className="mb-3 inline-flex rounded-lg bg-emerald-500/20 p-2 text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold">Why verification?</h2>
            <p className="mt-2 text-sm text-zinc-500">
              To protect founder confidentiality, we manually verify every investor. We are currently reviewing your
              profile at <span className="text-zinc-900">{profile?.vc_firm_name || "your firm"}</span>.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-playful">
            <div className="mb-3 inline-flex rounded-lg bg-cyan-500/20 p-2 text-cyan-300">
              <Clock className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold">Live status</h2>
            <p className="mt-2 text-sm text-zinc-500">
              This page checks verification status every 10 seconds and will automatically unlock deal flow once you’re
              approved.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-playful">
            <div className="mb-3 inline-flex rounded-lg bg-violet-500/20 p-2 text-violet-300">
              <Building2 className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold">Next steps</h2>
            <p className="mt-2 text-sm text-zinc-500">
              If your details need clarification, we’ll reach out via the email you signed up with.
            </p>
          </div>
        </div>

        {error ? (
          <p className="rounded-2xl border border-rose-200 bg-white p-4 text-sm text-zinc-500">{error}</p>
        ) : null}
      </section>
    </main>
  );
}

