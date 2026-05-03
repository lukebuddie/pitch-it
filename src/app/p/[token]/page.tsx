import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicPitchByShareToken } from "@/lib/pitch/getPublicPitchByShareToken";
import PublicPitchActions from "./PublicPitchActions";

type Props = { params: Promise<{ token: string }> };

const STAGE_LABEL: Record<string, string> = {
  idea: "Idea",
  "pre-seed": "Pre-Seed",
  seed: "Seed",
  "series-a": "Series A",
  "series-b": "Series B",
};

const STAGE_BADGE_CLASS: Record<string, string> = {
  idea: "bg-zinc-100 text-zinc-700 border-zinc-200",
  "pre-seed": "bg-blue-50 text-blue-700 border-blue-200",
  seed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "series-a": "bg-purple-50 text-purple-700 border-purple-200",
  "series-b": "bg-pitch-blue/10 text-pitch-blue border-pitch-blue/30",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const pitch = await getPublicPitchByShareToken(token);
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://pitchit.app").replace(/\/$/, "");
  if (!pitch) {
    return { title: "Pitch — Pitch It!", metadataBase: new URL(base) };
  }
  const name = pitch.startup_name?.trim() || "Startup";
  const line =
    pitch.one_liner?.trim() || pitch.video_caption?.trim() || "Support this founder on Pitch It.";
  const title = `${name} — Pitch It!`;
  return {
    metadataBase: new URL(base),
    title,
    description: line,
    openGraph: {
      title,
      description: line,
      type: "website",
      url: `/p/${token.trim()}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: line,
    },
  };
}

export default async function PublicPitchPage({ params }: Props) {
  const { token } = await params;
  const pitch = await getPublicPitchByShareToken(token);
  if (!pitch) notFound();

  const startupName = pitch.startup_name?.trim() || "Untitled startup";
  const oneLiner =
    pitch.one_liner?.trim() || pitch.video_caption?.trim() || "No one-liner yet — show support anyway.";
  const stage = pitch.startup_stage ?? "idea";
  const stageLabel = STAGE_LABEL[stage] ?? stage;
  const stageClass = STAGE_BADGE_CLASS[stage] ?? STAGE_BADGE_CLASS.idea;
  const believers = pitch.public_likes_count ?? 0;
  const skillSeeking = pitch.skill_seeking?.trim();

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-12 text-zinc-900">
      <div className="mx-auto w-full max-w-lg">
        <header className="mb-8 text-center">
          <Link href="/" className="font-mono text-xs font-semibold uppercase tracking-[0.35em] text-pitch-blue">
            Pitch It!
          </Link>
        </header>

        <article className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful sm:p-8">
          <h1 className="text-center text-2xl font-bold tracking-tight text-zinc-900">{startupName}</h1>

          <p className="mt-4 text-center text-base leading-relaxed text-zinc-600">{oneLiner}</p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${stageClass}`}>{stageLabel}</span>
            {pitch.industry?.trim() ? (
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700">
                {pitch.industry.trim()}
              </span>
            ) : null}
            {skillSeeking ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                Needs: {skillSeeking}
              </span>
            ) : null}
          </div>

          <p className="mt-6 text-center text-sm text-zinc-500">
            <span className="text-2xl font-bold tabular-nums text-zinc-900">{believers}</span>
            <br />
            <span className="text-xs">
              {believers === 1 ? "believer" : "believers"} and counting
            </span>
          </p>

          <div className="mt-8 border-t border-zinc-100 pt-8">
            <PublicPitchActions pitchId={pitch.id} shareToken={token.trim()} startupName={startupName} />
          </div>
        </article>

        <p className="mt-8 text-center text-xs text-zinc-400">
          Create a free account to share your own idea and find co-founders.
        </p>
      </div>
    </main>
  );
}
