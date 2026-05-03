"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function FounderLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redirectTo, setRedirectTo] = useState("/founder/explore");
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const r = params.get("redirect");
    const m = params.get("message");
    if (r?.startsWith("/")) {
      setRedirectTo(r);
    }
    if (m?.trim()) {
      setBannerMessage(m.trim());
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

    router.push(redirectTo);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-12 text-zinc-900">
      <section className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Founder Portal</p>
        <h1 className="mt-2 text-2xl font-semibold">Founder Login</h1>
        <p className="mt-2 text-sm text-zinc-500">Sign in to submit and manage your startup pitch.</p>

        {bannerMessage ? (
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {bannerMessage}
          </p>
        ) : null}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="founder@startup.com"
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
            className="w-full rounded-2xl border border-[#4A90E2] bg-[#4A90E2] px-4 py-3 text-sm font-semibold text-white shadow-playful transition hover:brightness-95 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-200 disabled:text-zinc-500"
          >
            {isLoading ? "Signing in..." : "Sign in as Founder"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-zinc-500">
          Investor?{" "}
          <Link className="text-[#4A90E2] hover:opacity-80" href="/investor/login">
            Go to Investor Login
          </Link>
        </p>
      </section>
    </main>
  );
}
