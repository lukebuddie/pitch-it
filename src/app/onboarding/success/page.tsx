"use client";

import Link from "next/link";

export default function OnboardingSuccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-12 text-zinc-900">
      <section className="w-full max-w-xl rounded-3xl border border-zinc-200 bg-white p-8 shadow-playful">
        <h1 className="text-2xl font-semibold">Submission Received</h1>
        <p className="mt-3 text-zinc-500">
          Your pitch is now live in the VC Feed. You will be notified if an investor swipes right.
        </p>
        <div className="mt-6">
          <Link
            href="/founder/explore"
            className="inline-flex rounded-2xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Explore Ideas
          </Link>
        </div>
      </section>
    </main>
  );
}
