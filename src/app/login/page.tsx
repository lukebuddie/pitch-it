import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-12 text-zinc-900">
      <section className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <h1 className="text-2xl font-semibold">Choose a Portal</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Sign in as a founder to submit pitches, or as an investor to review deal flow.
        </p>
        <div className="mt-6 grid gap-3">
          <Link
            href="/founder/login"
            className="rounded-2xl border border-[#4A90E2] bg-[#4A90E2] px-4 py-3 text-center text-sm font-semibold text-white shadow-playful transition hover:brightness-95"
          >
            Founder Login
          </Link>
          <Link
            href="/investor/login"
            className="rounded-2xl bg-pitch-blue px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition hover:opacity-90 hover:text-white"
          >
            Investor Login
          </Link>
        </div>
      </section>
    </main>
  );
}
