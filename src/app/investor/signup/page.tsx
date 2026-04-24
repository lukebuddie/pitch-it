"use client";

import { FormEvent, useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { investorSignup } from "./actions";

const FOCUS_OPTIONS = ["AI", "SaaS", "Consumer", "FinTech"] as const;
const LINKEDIN_PREFIX = "linkedin.com/in/";

export default function InvestorSignupPage() {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(investorSignup, { success: false });
  const [linkedinUrl, setLinkedinUrl] = useState("");

  const error = useMemo(() => (state.success ? null : state.error ?? null), [state.error, state.success]);

  const handleClientValidate = (event: FormEvent<HTMLFormElement>) => {
    const raw = linkedinUrl.trim();
    const normalized = raw.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
    if (!normalized.toLowerCase().startsWith(LINKEDIN_PREFIX)) {
      event.preventDefault();
      alert(`LinkedIn URL must start with ${LINKEDIN_PREFIX}`);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-12 text-zinc-900">
      <section className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Investor Portal</p>
        {state.success ? (
          <div className="mt-5 space-y-3">
            <h1 className="text-2xl font-semibold">Welcome</h1>
            <p className="text-sm text-zinc-500">
              Your application is pending verification. You will receive an email once approved to access the deal
              flow.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => router.push("/investor/pending")}
                className="inline-flex rounded-2xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
              >
                Continue
              </button>
              <Link
                href="/"
                className="inline-flex rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 shadow-playful transition hover:border-zinc-300"
              >
                Back to Home
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className="mt-2 text-2xl font-semibold">Investor Signup</h1>
            <p className="mt-2 text-sm text-zinc-500">Create an investor account. Verification is required.</p>

            <form className="mt-6 space-y-4" action={formAction} onSubmit={handleClientValidate}>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  name="email"
                  type="email"
                  placeholder="investor@firm.com"
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                  required
                />
                <input
                  name="password"
                  type="password"
                  placeholder="Create Password"
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                  required
                />
              </div>
              <input
                name="fullName"
                type="text"
                placeholder="Full Name"
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />
              <input
                name="vcFirm"
                type="text"
                placeholder="VC Firm Name"
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />
              <input
                name="linkedinUrl"
                type="url"
                value={linkedinUrl}
                onChange={(event) => setLinkedinUrl(event.target.value)}
                placeholder="LinkedIn Profile URL (linkedin.com/in/...)"
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />

              <div className="space-y-2">
                <p className="text-sm font-medium text-zinc-900">Investment Focus</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {FOCUS_OPTIONS.map((focus) => (
                    <label
                      key={focus}
                      className="flex cursor-pointer items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 transition hover:border-zinc-300 hover:bg-zinc-50"
                    >
                      <input
                        name="investmentFocus"
                        type="checkbox"
                        value={focus}
                        className="h-4 w-4 accent-pitch-blue"
                      />
                      {focus}
                    </label>
                  ))}
                </div>
              </div>

              {error ? <p className="text-sm text-rose-400">{error}</p> : null}

              <button
                type="submit"
                disabled={isPending}
                className="w-full rounded-2xl bg-pitch-blue px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
              >
                {isPending ? "Submitting..." : "Create Investor Account"}
              </button>
            </form>
          </>
        )}

        <p className="mt-4 text-center text-sm text-zinc-500">
          Already have an account?{" "}
          <Link className="text-pitch-blue hover:opacity-80" href="/investor/login">
            Investor Login
          </Link>
        </p>
      </section>
    </main>
  );
}
