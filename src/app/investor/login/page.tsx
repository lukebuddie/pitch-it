"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function InvestorLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("error");
    if (oauthError) {
      setError(decodeURIComponent(oauthError.replace(/\+/g, " ")));
    }
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setIsLoading(false);
      return;
    }

    router.push("/investor");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-12 text-zinc-900">
      <section className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Investor Portal</p>
        <h1 className="mt-2 text-2xl font-semibold">Investor Login</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Sign in to open your portal — feed, insights, portfolio, and more.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="investor@firm.com"
            className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
            required
          />
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
            required
          />

          {error ? <p className="text-sm text-rose-400">{error}</p> : null}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-2xl border border-pitch-blue/80 bg-pitch-blue px-4 py-3 text-sm font-semibold text-white shadow-playful transition hover:opacity-90 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-200 disabled:text-zinc-500"
          >
            {isLoading ? "Signing in..." : "Sign in as Investor"}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-zinc-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase tracking-[0.2em] text-zinc-400">
            <span className="bg-white px-3">or</span>
          </div>
        </div>

        <a
          href="/api/auth/linkedin/start?role=investor&returnTo=%2Finvestor%2Fdashboard"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#0A66C2]/40 bg-[#0A66C2]/5 px-4 py-3 text-sm font-semibold text-[#0A66C2] transition hover:bg-[#0A66C2]/10"
        >
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
          </svg>
          Continue with LinkedIn
        </a>

        <p className="mt-4 text-center text-sm text-zinc-500">
          New investor?{" "}
          <Link className="text-pitch-blue hover:opacity-80" href="/investor/signup">
            Create an account
          </Link>
        </p>

        <p className="mt-2 text-center text-sm text-zinc-500">
          Founder?{" "}
          <Link className="text-pitch-green hover:opacity-80" href="/founder/login">
            Go to Founder Login
          </Link>
        </p>
      </section>
    </main>
  );
}
