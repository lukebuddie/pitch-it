"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Loader2, Users } from "lucide-react";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import { supabase } from "@/lib/supabase";

type StartupStage = "idea" | "pre-seed" | "seed" | "series-a" | "series-b";
type StageFilter = "all" | StartupStage;

type Pitch = {
  id: string;
  startup_name: string | null;
  industry: string | null;
  startup_stage: StartupStage | null;
  traction_metric: string | null;
  the_ask: string | null;
  views_count: number | null;
  public_likes_count: number | null;
  founder_email: string | null;
  founder_id?: string | null;
  video_url: string | null;
  pitch_deck_url: string | null;
};

const STAGE_FILTERS: { value: StageFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "idea", label: "Idea" },
  { value: "pre-seed", label: "Pre-Seed" },
  { value: "seed", label: "Seed" },
  { value: "series-a", label: "Series A" },
  { value: "series-b", label: "Series B" },
];

const STAGE_BADGE_CLASS: Record<StartupStage, string> = {
  idea: "bg-zinc-100 text-zinc-700 border-zinc-200",
  "pre-seed": "bg-blue-50 text-blue-700 border-blue-200",
  seed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "series-a": "bg-purple-50 text-purple-700 border-purple-200",
  "series-b": "bg-pitch-blue/10 text-pitch-blue border-pitch-blue/30",
};

const STAGE_LABEL: Record<StartupStage, string> = {
  idea: "Idea",
  "pre-seed": "Pre-Seed",
  seed: "Seed",
  "series-a": "Series A",
  "series-b": "Series B",
};

type RequestFormState = { message: string };

export default function FounderExplorePage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [likedPitchIds, setLikedPitchIds] = useState<Record<string, boolean>>({});
  const [likingPitchId, setLikingPitchId] = useState<string | null>(null);
  const [openRequestPitchId, setOpenRequestPitchId] = useState<string | null>(null);
  const [requestingPitchId, setRequestingPitchId] = useState<string | null>(null);
  const [requestForms, setRequestForms] = useState<Record<string, RequestFormState>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/founder/login");
        return;
      }

      const { data: pitchRows, error: pitchError } = await supabase
        .from("pitches")
        .select(
          "id, startup_name, industry, startup_stage, traction_metric:traction_notes, the_ask, views_count, public_likes_count, founder_email, founder_id, video_url, pitch_deck_url"
        )
        .order("created_at", { ascending: false });

      if (pitchError) {
        setError(pitchError.message);
        setPitches([]);
        setIsLoading(false);
        return;
      }

      const emailMatch = (a: string | null | undefined, b: string | null | undefined) =>
        Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

      const allPitches = ((pitchRows as Pitch[]) ?? []).filter((p) => {
        if (p.founder_id && p.founder_id === user.id) return false;
        if (emailMatch(p.founder_email, user.email)) return false;
        return true;
      });
      setPitches(allPitches);

      if (allPitches.length > 0) {
        const { data: likes } = await supabase
          .from("pitch_public_likes")
          .select("pitch_id")
          .in(
            "pitch_id",
            allPitches.map((p) => p.id)
          );
        const likedMap: Record<string, boolean> = {};
        (likes ?? []).forEach((row: { pitch_id: string }) => {
          likedMap[row.pitch_id] = true;
        });
        setLikedPitchIds(likedMap);
      }

      setIsLoading(false);
    };

    void load();
  }, [router]);

  const filteredPitches = useMemo(() => {
    if (stageFilter === "all") return pitches;
    return pitches.filter((pitch) => (pitch.startup_stage ?? "idea") === stageFilter);
  }, [pitches, stageFilter]);

  const toggleLike = async (pitchId: string) => {
    setLikingPitchId(pitchId);
    setError(null);

    const prevLiked = Boolean(likedPitchIds[pitchId]);
    setLikedPitchIds((prev) => ({ ...prev, [pitchId]: !prevLiked }));
    setPitches((prev) =>
      prev.map((pitch) =>
        pitch.id === pitchId
          ? {
              ...pitch,
              public_likes_count: Math.max((pitch.public_likes_count ?? 0) + (prevLiked ? -1 : 1), 0),
            }
          : pitch
      )
    );

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Please sign in again.");

      const res = await fetch("/api/founder/public-like", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pitch_id: pitchId }),
      });

      const payload = (await res.json()) as {
        success?: boolean;
        liked?: boolean;
        count?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not update like.");
      }

      setLikedPitchIds((prev) => ({ ...prev, [pitchId]: Boolean(payload.liked) }));
      setPitches((prev) =>
        prev.map((pitch) =>
          pitch.id === pitchId ? { ...pitch, public_likes_count: Math.max(payload.count ?? 0, 0) } : pitch
        )
      );
    } catch (e) {
      setLikedPitchIds((prev) => ({ ...prev, [pitchId]: prevLiked }));
      setPitches((prev) =>
        prev.map((pitch) =>
          pitch.id === pitchId
            ? {
                ...pitch,
                public_likes_count: Math.max((pitch.public_likes_count ?? 0) + (prevLiked ? 1 : -1), 0),
              }
            : pitch
        )
      );
      setError(e instanceof Error ? e.message : "Could not update like.");
    } finally {
      setLikingPitchId(null);
    }
  };

  const submitCoFounderRequest = async (event: FormEvent<HTMLFormElement>, pitchId: string) => {
    event.preventDefault();
    const form = requestForms[pitchId] ?? { message: "" };
    if (!form.message.trim()) return;

    setRequestingPitchId(pitchId);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Please sign in again.");

      const res = await fetch("/api/founder/co-founder-request", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pitch_id: pitchId,
          message: form.message.trim(),
        }),
      });
      const payload = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not send request.");

      setToast("Co-founder request sent.");
      setTimeout(() => setToast(null), 3000);
      setOpenRequestPitchId(null);
      setRequestForms((prev) => ({ ...prev, [pitchId]: { message: "" } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send request.");
    } finally {
      setRequestingPitchId(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <FounderDashboardSidebar />
      <main className="min-h-screen pl-[17rem] pr-6 pt-10">
        <div className="mx-auto max-w-7xl space-y-6">
          {toast ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {toast}
            </div>
          ) : null}
          <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
            <h1 className="text-3xl font-semibold">Explore Founder Ideas</h1>
            <p className="mt-2 text-sm text-zinc-500">Discover what other founders are building and collaborate.</p>
            {error ? <p className="mt-3 text-sm text-rose-500">{error}</p> : null}
          </section>

          <section className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-playful">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">Stage Filter</p>
            <div className="flex flex-wrap gap-2">
              {STAGE_FILTERS.map((stage) => {
                const active = stageFilter === stage.value;
                return (
                  <button
                    key={stage.value}
                    type="button"
                    onClick={() => setStageFilter(stage.value)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                        : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50"
                    }`}
                  >
                    {stage.label}
                  </button>
                );
              })}
            </div>
          </section>

          {isLoading ? (
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="animate-pulse rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
                  <div className="h-6 w-2/3 rounded bg-zinc-200" />
                  <div className="mt-3 h-4 w-1/3 rounded bg-zinc-200" />
                  <div className="mt-5 space-y-2">
                    <div className="h-3 w-full rounded bg-zinc-200" />
                    <div className="h-3 w-5/6 rounded bg-zinc-200" />
                    <div className="h-3 w-4/6 rounded bg-zinc-200" />
                  </div>
                  <div className="mt-6 flex gap-2">
                    <div className="h-10 w-1/2 rounded-2xl bg-zinc-200" />
                    <div className="h-10 w-1/2 rounded-2xl bg-zinc-200" />
                  </div>
                </div>
              ))}
            </section>
          ) : filteredPitches.length === 0 ? (
            <section className="rounded-3xl border border-zinc-200 bg-white p-10 text-center shadow-playful">
              <p className="text-lg font-medium text-zinc-900">No pitches found.</p>
              <p className="mt-2 text-sm text-zinc-500">Try switching startup stage filters.</p>
            </section>
          ) : (
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredPitches.map((pitch) => {
                const stage = pitch.startup_stage ?? "idea";
                const isLiked = Boolean(likedPitchIds[pitch.id]);
                const form = requestForms[pitch.id] ?? { message: "" };
                const requestOpen = openRequestPitchId === pitch.id;
                return (
                  <article key={pitch.id} className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-2xl font-semibold text-zinc-900">{pitch.startup_name ?? "Untitled startup"}</h2>
                      <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${STAGE_BADGE_CLASS[stage]}`}>
                        {STAGE_LABEL[stage]}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700">
                        {pitch.industry ?? "Unknown Industry"}
                      </span>
                      <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700">
                        {(pitch.views_count ?? 0).toLocaleString()} views
                      </span>
                    </div>
                    <div className="mt-4 space-y-2 text-sm">
                      <p className="text-zinc-600">
                        <span className="font-medium text-zinc-900">Traction:</span>{" "}
                        {pitch.traction_metric?.trim() || "No traction metric provided"}
                      </p>
                      <p className="text-zinc-600">
                        <span className="font-medium text-zinc-900">The Ask:</span>{" "}
                        {pitch.the_ask?.trim() || "Not provided"}
                      </p>
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        disabled={likingPitchId === pitch.id}
                        onClick={() => void toggleLike(pitch.id)}
                        className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition ${
                          isLiked
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        {likingPitchId === pitch.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Heart className={`h-4 w-4 ${isLiked ? "fill-current" : ""}`} />
                        )}
                        I believe in this ({pitch.public_likes_count ?? 0})
                      </button>

                      <button
                        type="button"
                        onClick={() => setOpenRequestPitchId((prev) => (prev === pitch.id ? null : pitch.id))}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                      >
                        <Users className="h-4 w-4" />
                        I want to build this
                      </button>
                    </div>

                    {requestOpen ? (
                      <form className="mt-4 space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-3" onSubmit={(e) => void submitCoFounderRequest(e, pitch.id)}>
                        <textarea
                          value={form.message}
                          onChange={(e) =>
                            setRequestForms((prev) => ({ ...prev, [pitch.id]: { ...form, message: e.target.value } }))
                          }
                          placeholder="Why you want to build this together..."
                          rows={3}
                          className="w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
                          required
                        />
                        <button
                          type="submit"
                          disabled={requestingPitchId === pitch.id}
                          className="inline-flex items-center gap-2 rounded-xl bg-pitch-blue px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {requestingPitchId === pitch.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          Send Request
                        </button>
                      </form>
                    ) : null}
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
