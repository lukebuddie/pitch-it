import Link from "next/link";
import { Inter } from "next/font/google";
import { ArrowRight, CheckCircle2, FileBadge2, PlayCircle } from "lucide-react";
import Navbar from "@/components/Navbar";

const inter = Inter({ subsets: ["latin"] });

export default function Home() {
  return (
    <main className={`${inter.className} relative min-h-screen overflow-hidden bg-white text-zinc-900`}>
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-28 top-0 h-96 w-96 rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="absolute right-0 top-24 h-[28rem] w-[28rem] rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <Navbar className="relative z-10" />

      <section className="relative mx-auto flex w-full max-w-6xl flex-col px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-zinc-200 bg-white p-8 shadow-playful">
          <p className="text-sm uppercase tracking-[0.2em] text-zinc-500">Venture Discovery</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
            The 90-Second Deal Flow Engine
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-zinc-500">
            High-signal video pitches for VCs. Zero-friction exposure for Founders.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/onboarding"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-pitch-green px-5 py-3 text-sm font-semibold text-zinc-900 transition hover:opacity-90"
            >
              Submit Your Pitch
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/investor/signup"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-pitch-blue px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Access Deal Flow
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <Link
            href="/investor/signup"
            className="group rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful transition hover:border-zinc-300"
          >
            <div className="mb-3 inline-flex rounded-lg bg-cyan-500/20 p-2 text-cyan-300">
              <PlayCircle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-semibold">Video First</h2>
            <p className="mt-2 text-sm text-zinc-500">Async screening in under 90 seconds per startup.</p>
            <div className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-cyan-300">
              Apply for access <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </div>
          </Link>

          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
            <div className="mb-3 inline-flex rounded-lg bg-violet-500/20 p-2 text-violet-300">
              <FileBadge2 className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-semibold">Verified Data</h2>
            <p className="mt-2 text-sm text-zinc-500">LinkedIn profiles and pitch decks attached to every submission.</p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
            <div className="mb-3 inline-flex rounded-lg bg-emerald-500/20 p-2 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-semibold">Rapid Matching</h2>
            <p className="mt-2 text-sm text-zinc-500">Swipe to connect and trigger warm intros in real time.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
