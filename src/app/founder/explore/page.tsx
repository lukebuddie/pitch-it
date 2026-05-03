"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, Heart, Loader2, Star, Users, Volume2, VolumeX } from "lucide-react";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import { supabase } from "@/lib/supabase";

type StartupStage = "idea" | "pre-seed" | "seed" | "series-a" | "series-b";
type StageFilter = "all" | StartupStage;
type MatchBadge = "strong" | "complementary" | null;

type Pitch = {
  id: string;
  founder_id?: string | null;
  startup_name: string | null;
  industry: string | null;
  startup_stage: StartupStage | null;
  skill_seeking?: string | null;
  university?: string | null;
  university_email_verified?: boolean | null;
  traction_metric: string | null;
  deep_dive_traction?: string | null;
  the_ask: string | null;
  views_count: number | null;
  public_likes_count: number | null;
  founder_email: string | null;
  created_at?: string | null;
  video_url: string | null;
  pitch_deck_url: string | null;
  video_caption: string | null;
};

type ViewerPitch = {
  startup_name: string | null;
  industry: string | null;
  startup_stage: StartupStage | null;
  skill_seeking: string | null;
  /** Best available short pitch line (caption, traction, or ask). */
  one_liner: string | null;
};

type MatchPitchPayload = {
  startup_name: string | null;
  industry: string | null;
  startup_stage: StartupStage | null;
  skill_seeking: string | null;
  one_liner: string | null;
};

function cardOneLiner(pitch: Pitch, hook?: string | null): string | null {
  const line =
    pitch.video_caption?.trim() ||
    hook?.trim() ||
    pitch.traction_metric?.trim() ||
    pitch.the_ask?.trim() ||
    "";
  return line || null;
}

function toMatchPayload(pitch: Pitch, hook?: string | null): MatchPitchPayload {
  return {
    startup_name: pitch.startup_name ?? null,
    industry: pitch.industry ?? null,
    startup_stage: pitch.startup_stage ?? null,
    skill_seeking: pitch.skill_seeking ?? null,
    one_liner: cardOneLiner(pitch, hook),
  };
}

function viewerToMatchPayload(viewer: ViewerPitch | null): MatchPitchPayload {
  if (!viewer) {
    return {
      startup_name: null,
      industry: null,
      startup_stage: null,
      skill_seeking: null,
      one_liner: null,
    };
  }
  return {
    startup_name: viewer.startup_name,
    industry: viewer.industry,
    startup_stage: viewer.startup_stage,
    skill_seeking: viewer.skill_seeking,
    one_liner: viewer.one_liner,
  };
}

function buildSuggestedCoFounderMessage(
  viewer: ViewerPitch | null,
  target: Pitch,
  targetHook?: string | null
): string {
  const targetName = target.startup_name?.trim() || "your startup";

  let aboutViewer: string;
  if (viewer?.startup_name?.trim() && viewer?.one_liner?.trim()) {
    aboutViewer = `I'm building ${viewer.startup_name.trim()}: ${viewer.one_liner.trim().replace(/\s*\.\s*$/, "")}.`;
  } else if (viewer?.startup_name?.trim()) {
    const ind = viewer.industry?.trim();
    aboutViewer = ind
      ? `I'm building ${viewer.startup_name.trim()} in ${ind}.`
      : `I'm building ${viewer.startup_name.trim()}.`;
  } else if (viewer?.one_liner?.trim()) {
    const t = viewer.one_liner.trim();
    aboutViewer = t.endsWith(".") ? t : `${t}.`;
  } else if (viewer?.industry?.trim()) {
    aboutViewer = `I'm working on something in ${viewer.industry.trim()}.`;
  } else {
    aboutViewer = "I'm early-stage and excited about finding the right co-founder.";
  }

  const seeking = target.skill_seeking?.trim();
  const captionOrHook =
    target.video_caption?.trim() || targetHook?.trim() || target.traction_metric?.trim() || target.the_ask?.trim();
  const interest = seeking
    ? `${seeking} (how you're thinking about the team)`
    : captionOrHook
      ? captionOrHook.length > 160
        ? `${captionOrHook.slice(0, 157)}…`
        : captionOrHook
      : target.industry?.trim() || "the direction you're taking";

  return `Hey! I saw your pitch for ${targetName} and think we could build something great together. ${aboutViewer} I'm particularly interested in ${interest}.`;
}

function rowToViewerPitch(row: {
  startup_name?: string | null;
  industry: string | null;
  startup_stage?: StartupStage | null;
  skill_seeking?: string | null;
  video_caption?: string | null;
  traction_metric?: string | null;
  the_ask?: string | null;
}): ViewerPitch {
  const oneLiner =
    row.video_caption?.trim() || row.traction_metric?.trim() || row.the_ask?.trim() || null;
  return {
    startup_name: row.startup_name ?? null,
    industry: row.industry ?? null,
    startup_stage: row.startup_stage ?? null,
    skill_seeking: row.skill_seeking ?? null,
    one_liner: oneLiner || null,
  };
}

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

const STAGE_ORDER: StartupStage[] = ["idea", "pre-seed", "seed", "series-a", "series-b"];

/** Omits `skill_seeking` so older DBs without that column still load the feed. */
const PITCHES_SELECT_WITH_SOCIAL =
  "id, startup_name, industry, startup_stage, university, university_email_verified, traction_metric:traction_notes, deep_dive_traction, the_ask, views_count, public_likes_count, founder_email, founder_id, created_at, video_url, pitch_deck_url, video_caption";

/** Same as WITH_SOCIAL but omits university columns (older DBs). */
const PITCHES_SELECT_WITHOUT_UNIV =
  "id, startup_name, industry, startup_stage, traction_metric:traction_notes, deep_dive_traction, the_ask, views_count, public_likes_count, founder_email, founder_id, created_at, video_url, pitch_deck_url, video_caption";

const PITCHES_SELECT_WITHOUT_SKILL_AND_UNIV =
  "id, startup_name, industry, startup_stage, traction_metric:traction_notes, deep_dive_traction, the_ask, views_count, public_likes_count, founder_email, founder_id, created_at, video_url, pitch_deck_url, video_caption";

const PITCHES_SELECT_LEGACY =
  "id, startup_name, industry, startup_stage, traction_metric:traction_notes, deep_dive_traction, the_ask, views_count, public_likes_count, founder_email, founder_id, created_at, video_url, pitch_deck_url, video_caption";

function isMissingOptionalFeedColumns(message: string): boolean {
  if (!message.includes("does not exist")) return false;
  return message.includes("startup_stage") || message.includes("public_likes_count");
}

type FeedAutoplayVideoProps = {
  src: string;
  isActive: boolean;
  isUnmuted: boolean;
  onToggleMute: () => void;
};

function FeedAutoplayVideo({ src, isActive, isUnmuted, onToggleMute }: FeedAutoplayVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = !isUnmuted;
    if (isActive) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [isActive, isUnmuted, src]);

  return (
    <div className="relative min-h-[min(62vh,520px)] w-full flex-1 bg-zinc-950">
      <video
        ref={ref}
        src={src}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        muted={!isUnmuted}
        loop
        preload="auto"
        disablePictureInPicture
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
        }}
        className="absolute bottom-4 right-4 z-10 rounded-full bg-black/60 p-2.5 text-white shadow-lg backdrop-blur-sm transition hover:bg-black/75"
        aria-label={isUnmuted ? "Mute video" : "Unmute video"}
      >
        {isUnmuted ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </button>
    </div>
  );
}

/** Normalize pitch page / DB skill labels for comparison. */
function normalizeSkillToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Heuristic: skills a feed viewer might offer, from their own pitch industry + stage.
 * Used when the card founder lists skill_seeking (e.g. "Engineer").
 */
function inferViewerLikelySkills(viewerPitch: ViewerPitch | null): Set<string> {
  const out = new Set<string>();
  if (!viewerPitch) return out;

  const ind = (viewerPitch.industry ?? "").trim().toLowerCase();
  const stage = viewerPitch.startup_stage;

  const unspecified = !ind || ind === "unspecified";
  const isConsumer = ind.includes("consumer");
  const isTechy =
    unspecified ||
    /\b(ai|saas|fintech|hardware|health|software|dev|tech|ml|data|machine learning)\b/i.test(ind) ||
    ["saas", "ai", "fintech", "hardware", "healthtech"].some((k) => ind.includes(k));

  if (isTechy && !isConsumer) {
    out.add("engineer");
    out.add("designer");
  }
  if (isConsumer) {
    out.add("designer");
    out.add("marketer");
    out.add("sales");
  }
  if (unspecified) {
    out.add("engineer");
    out.add("designer");
    out.add("marketer");
  }
  if (stage === "idea" || stage === "pre-seed") {
    out.add("engineer");
    out.add("designer");
  }
  if (stage === "seed" || stage === "pre-seed") {
    out.add("marketer");
  }
  if (stage === "series-a" || stage === "series-b") {
    out.add("sales");
    out.add("operations");
  }
  if (ind.includes("health") || ind.includes("bio") || ind.includes("med")) {
    out.add("domain expert");
  }
  if (ind.includes("fintech") || ind.includes("finance") || ind.includes("legal")) {
    out.add("legal");
  }

  return out;
}

function skillSeekingMatchesViewer(cardSkillSeeking: string | null | undefined, viewerPitch: ViewerPitch | null): boolean {
  const sought = normalizeSkillToken(cardSkillSeeking ?? "");
  if (!sought) return false;
  const viewerSkills = inferViewerLikelySkills(viewerPitch);
  for (const skill of viewerSkills) {
    if (sought === skill || sought.includes(skill) || skill.includes(sought)) {
      return true;
    }
  }
  return false;
}

/** 0–5 composite score: industry +2, stage proximity +1, skill complement +2 */
function compatibilityPoints(viewerPitch: ViewerPitch | null, cardPitch: Pitch): number {
  if (!viewerPitch) return 0;
  let pts = 0;

  const vi = viewerPitch.industry?.trim().toLowerCase() ?? "";
  const ci = cardPitch.industry?.trim().toLowerCase() ?? "";
  if (vi && ci && vi === ci) {
    pts += 2;
  }

  const viewerStage = viewerPitch.startup_stage;
  const cardStage = cardPitch.startup_stage;
  if (viewerStage && cardStage) {
    const viewerIdx = STAGE_ORDER.indexOf(viewerStage);
    const cardIdx = STAGE_ORDER.indexOf(cardStage);
    if (viewerIdx >= 0 && cardIdx >= 0 && Math.abs(viewerIdx - cardIdx) <= 1) {
      pts += 1;
    }
  }

  if (skillSeekingMatchesViewer(cardPitch.skill_seeking, viewerPitch)) {
    pts += 2;
  }

  return Math.min(pts, 5);
}

function compatibilityBadgeFromPoints(points: number): MatchBadge {
  if (points >= 4) return "strong";
  if (points >= 2) return "complementary";
  return null;
}

type RequestFormState = { message: string };

export default function FounderExplorePage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [sortByTrending, setSortByTrending] = useState(false);
  const [sortByMatch, setSortByMatch] = useState(false);
  const [likedPitchIds, setLikedPitchIds] = useState<Record<string, boolean>>({});
  const [likingPitchId, setLikingPitchId] = useState<string | null>(null);
  const [openRequestPitchId, setOpenRequestPitchId] = useState<string | null>(null);
  const [requestingPitchId, setRequestingPitchId] = useState<string | null>(null);
  const [requestForms, setRequestForms] = useState<Record<string, RequestFormState>>({});
  const [matchExplainLoading, setMatchExplainLoading] = useState<Record<string, boolean>>({});
  const [matchExplainText, setMatchExplainText] = useState<Record<string, string>>({});
  const [matchExplainError, setMatchExplainError] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [hooksByPitchId, setHooksByPitchId] = useState<Record<string, string>>({});
  const [viewerPitch, setViewerPitch] = useState<ViewerPitch | null>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [unmutedPitchId, setUnmutedPitchId] = useState<string | null>(null);
  const [proBoostPitchIds, setProBoostPitchIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError(null);
      setSchemaWarning(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/founder/login");
        return;
      }

      let pitchRows: Pitch[] | null = null;
      let pitchError: { message: string } | null = null;

      const listQuery = (select: string) =>
        supabase
          .from("pitches")
          .select(select)
          .eq("is_active", true)
          .order("created_at", { ascending: false });

      {
        let first = await listQuery(PITCHES_SELECT_WITH_SOCIAL);
        if (
          first.error &&
          (/university_email_verified|pitches\.university\b/i.test(first.error.message) ||
            (first.error.message.includes("university") && first.error.message.includes("does not exist")))
        ) {
          first = await listQuery(PITCHES_SELECT_WITHOUT_UNIV);
        }
        const rawRows = first.data as Pitch[] | null;
        pitchRows =
          rawRows?.map((r) => ({
            ...r,
            skill_seeking: r.skill_seeking ?? null,
            university: r.university ?? null,
            university_email_verified: r.university_email_verified ?? false,
          })) ?? null;
        pitchError = first.error;

        if (pitchError && isMissingOptionalFeedColumns(pitchError.message)) {
          const second = await listQuery(PITCHES_SELECT_LEGACY);
          pitchRows =
            (second.data as Omit<
              Pitch,
              "startup_stage" | "public_likes_count" | "skill_seeking" | "university" | "university_email_verified"
            >[] | null)?.map((row) => ({
              ...row,
              startup_stage: null,
              public_likes_count: 0,
              skill_seeking: null,
              university: null,
              university_email_verified: false,
            })) ?? null;
          pitchError = second.error;
          if (!pitchError) {
            setSchemaWarning(
              [
                "Your Supabase database is missing founder feed columns (startup_stage, public_likes_count, pitch_public_likes, etc.).",
                "1) Point Next.js at your project: copy .env.example to .env.local and set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY (Dashboard → Settings → API).",
                "2) In Supabase → SQL → New query, paste and run the file supabase/apply_founder_feed.sql (same project as the URL above).",
                "3) Restart npm run dev. If likes still fail, Dashboard → Settings → General → Restart project.",
              ].join("\n")
            );
          }
        }
      }

      if (pitchError) {
        setError(pitchError.message);
        setPitches([]);
        setIsLoading(false);
        return;
      }

      const emailMatch = (a: string | null | undefined, b: string | null | undefined) =>
        Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

      const loadViewerPitch = async (): Promise<ViewerPitch | null> => {
        const tryWithStage = async (col: "founder_id" | "founder_email", val: string) => {
          const res = await supabase
            .from("pitches")
            .select(
              "startup_name, industry, startup_stage, video_caption, traction_metric:traction_notes, the_ask"
            )
            .eq("is_active", true)
            .eq(col, val)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (res.error && isMissingOptionalFeedColumns(res.error.message)) {
            const legacy = await supabase
              .from("pitches")
              .select(
                "startup_name, industry, startup_stage, video_caption, traction_metric:traction_notes, the_ask"
              )
              .eq("is_active", true)
              .eq(col, val)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            if (legacy.error && isMissingOptionalFeedColumns(legacy.error.message)) {
              const minimal = await supabase
                .from("pitches")
                .select("startup_name, industry, video_caption, traction_metric:traction_notes, the_ask")
                .eq("is_active", true)
                .eq(col, val)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();
              if (minimal.error) return null;
              const row = minimal.data as {
                startup_name?: string | null;
                industry: string | null;
                video_caption?: string | null;
                traction_metric?: string | null;
                the_ask?: string | null;
              } | null;
              return row
                ? rowToViewerPitch({
                    ...row,
                    startup_stage: null,
                    skill_seeking: null,
                  })
                : null;
            }
            if (legacy.error) return null;
            const row = legacy.data as {
              startup_name?: string | null;
              industry: string | null;
              startup_stage: StartupStage | null;
              video_caption?: string | null;
              traction_metric?: string | null;
              the_ask?: string | null;
            } | null;
            return row ? rowToViewerPitch({ ...row, skill_seeking: null }) : null;
          }
          if (res.error) return null;
          return rowToViewerPitch(
            res.data as {
              startup_name?: string | null;
              industry: string | null;
              startup_stage: StartupStage | null;
              video_caption?: string | null;
              traction_metric?: string | null;
              the_ask?: string | null;
            }
          );
        };

        const ownById = await tryWithStage("founder_id", user.id);
        if (ownById) return ownById;
        if (user.email) return tryWithStage("founder_email", user.email);
        return null;
      };

      setViewerPitch(await loadViewerPitch());

      const allPitches = ((pitchRows as Pitch[]) ?? []).filter((p) => {
        if (p.founder_id && p.founder_id === user.id) return false;
        if (emailMatch(p.founder_email, user.email)) return false;
        return true;
      });
      setPitches(allPitches);
      if (allPitches.length === 0) {
        setHooksByPitchId({});
        setProBoostPitchIds({});
      }

      if (allPitches.length > 0) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const tok = session?.access_token;
        if (tok) {
          const proRes = await fetch("/api/founder/pitch-owner-pro-status", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${tok}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ pitchIds: allPitches.map((p) => p.id) }),
          });
          const proPayload = (await proRes.json()) as { isProByPitchId?: Record<string, boolean> };
          setProBoostPitchIds(proPayload.isProByPitchId ?? {});
        } else {
          setProBoostPitchIds({});
        }
      }

      if (allPitches.length > 0) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;
        const pitchesForHooks = allPitches.filter((p) => !p.video_caption?.trim()).slice(0, 10);
        if (token && pitchesForHooks.length > 0) {
          const hookRes = await fetch("/api/founder/pitch-hooks", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              pitches: pitchesForHooks.map((p) => ({
                id: p.id,
                startup_name: p.startup_name,
                industry: p.industry,
                startup_stage: p.startup_stage,
                traction_metric: p.traction_metric,
                deep_dive_traction: p.deep_dive_traction,
                the_ask: p.the_ask,
              })),
            }),
          });
          const hookPayload = (await hookRes.json()) as {
            hooks?: Array<{ id?: string; hook?: string }>;
          };
          if (hookRes.ok) {
            const next: Record<string, string> = {};
            for (const item of hookPayload.hooks ?? []) {
              if (item.id && typeof item.hook === "string") next[item.id] = item.hook;
            }
            setHooksByPitchId(next);
          } else {
            setHooksByPitchId({});
          }
        } else {
          setHooksByPitchId({});
        }
      }

      if (allPitches.length > 0) {
        const { data: likes, error: likesError } = await supabase
          .from("pitch_public_likes")
          .select("pitch_id")
          .in(
            "pitch_id",
            allPitches.map((p) => p.id)
          );
        if (!likesError) {
          const likedMap: Record<string, boolean> = {};
          (likes ?? []).forEach((row: { pitch_id: string }) => {
            likedMap[row.pitch_id] = true;
          });
          setLikedPitchIds(likedMap);
        } else {
          setLikedPitchIds({});
        }
      }

      setIsLoading(false);
    };

    void load();
  }, [router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("quick_pitch") !== "1") return;

    setToast("Your idea is live. Start exploring other builders.");
    const dismiss = setTimeout(() => setToast(null), 5000);

    params.delete("quick_pitch");
    const qs = params.toString();
    router.replace(qs ? `/founder/explore?${qs}` : "/founder/explore");

    return () => clearTimeout(dismiss);
  }, [router]);

  const filteredPitches = useMemo(() => {
    const filtered =
      stageFilter === "all"
        ? [...pitches]
        : pitches.filter((pitch) => (pitch.startup_stage ?? "idea") === stageFilter);

    if (sortByMatch) {
      filtered.sort((a, b) => {
        const pa = compatibilityPoints(viewerPitch, a);
        const pb = compatibilityPoints(viewerPitch, b);
        if (pb !== pa) return pb - pa;
        const ta = new Date(a.created_at ?? 0).getTime();
        const tb = new Date(b.created_at ?? 0).getTime();
        return tb - ta;
      });
    } else if (sortByTrending) {
      filtered.sort((a, b) => (b.public_likes_count ?? 0) - (a.public_likes_count ?? 0));
    } else {
      filtered.sort((a, b) => {
        const ta = new Date(a.created_at ?? 0).getTime();
        const tb = new Date(b.created_at ?? 0).getTime();
        return tb - ta;
      });
    }

    const proBoosted = filtered.filter((p) => proBoostPitchIds[p.id]);
    const notBoosted = filtered.filter((p) => !proBoostPitchIds[p.id]);
    return [...proBoosted.slice(0, 6), ...proBoosted.slice(6), ...notBoosted];
  }, [pitches, stageFilter, sortByTrending, sortByMatch, viewerPitch, proBoostPitchIds]);

  const featuredPitchIds = useMemo(() => {
    const set = new Set<string>();
    let n = 0;
    for (const p of filteredPitches) {
      if (!proBoostPitchIds[p.id]) continue;
      set.add(p.id);
      n += 1;
      if (n >= 6) break;
    }
    return set;
  }, [filteredPitches, proBoostPitchIds]);

  useEffect(() => {
    if (unmutedPitchId && unmutedPitchId !== activeVideoId) {
      setUnmutedPitchId(null);
    }
  }, [activeVideoId, unmutedPitchId]);

  useEffect(() => {
    if (isLoading || filteredPitches.length === 0) {
      setActiveVideoId(null);
      return;
    }

    const nodes = feedScrollRef.current?.querySelectorAll<HTMLElement>("[data-feed-pitch-id]");
    if (!nodes?.length) return;

    // IO only reports *changed* entries per callback — keep running ratios for all observed cards.
    const visibility = new Map<string, number>();

    const pickBestFromMap = () => {
      let bestId: string | null = null;
      let bestR = 0;
      visibility.forEach((r, id) => {
        if (r > bestR) {
          bestR = r;
          bestId = id;
        }
      });
      if (bestId && bestR > 0.06) {
        setActiveVideoId(bestId);
      }
    };

    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.feedPitchId;
          if (!id) continue;
          if (e.isIntersecting && e.intersectionRatio > 0) {
            visibility.set(id, e.intersectionRatio);
          } else {
            visibility.delete(id);
          }
        }
        pickBestFromMap();
      },
      {
        root: null,
        threshold: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.35, 0.5, 0.65, 0.8, 1],
        rootMargin: "-10% 0px -16% 0px",
      }
    );

    nodes.forEach((n) => obs.observe(n));
    return () => {
      obs.disconnect();
      visibility.clear();
    };
  }, [isLoading, filteredPitches]);

  useEffect(() => {
    if (isLoading || filteredPitches.length === 0) return;
    setActiveVideoId((prev) => {
      if (prev && filteredPitches.some((p) => p.id === prev)) return prev;
      return filteredPitches[0]?.id ?? null;
    });
  }, [isLoading, filteredPitches]);

  const hookForOpenRequest = openRequestPitchId ? hooksByPitchId[openRequestPitchId] : undefined;

  useEffect(() => {
    const id = openRequestPitchId;
    if (!id) return;

    const target = pitches.find((p) => p.id === id);
    if (!target) return;

    const ac = new AbortController();

    setMatchExplainLoading((prev) => ({ ...prev, [id]: true }));
    setMatchExplainError((prev) => ({ ...prev, [id]: false }));

    void (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token || ac.signal.aborted) return;

        const res = await fetch("/api/ai/match-explanation", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            viewerPitch: viewerToMatchPayload(viewerPitch),
            targetPitch: toMatchPayload(target, hookForOpenRequest),
          }),
          signal: ac.signal,
        });

        const payload = (await res.json()) as { explanation?: string; error?: string };
        if (ac.signal.aborted) return;
        if (!res.ok) throw new Error(payload.error ?? "Could not load match explanation.");

        const explanation = payload.explanation?.trim() ?? "";
        setMatchExplainText((prev) => ({ ...prev, [id]: explanation }));
      } catch (e) {
        if (ac.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
        setMatchExplainError((prev) => ({ ...prev, [id]: true }));
      } finally {
        if (!ac.signal.aborted) {
          setMatchExplainLoading((prev) => ({ ...prev, [id]: false }));
        }
      }
    })();

    return () => ac.abort();
  }, [openRequestPitchId, pitches, viewerPitch, hookForOpenRequest]);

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
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <FounderDashboardSidebar />
      <main className="flex h-[100dvh] min-h-0 flex-col overflow-hidden pl-[17rem]">
        {toast ? (
          <div className="fixed right-5 top-5 z-50 max-w-sm rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-lg">
            {toast}
          </div>
        ) : null}

        <header className="z-30 shrink-0 border-b border-zinc-200/90 bg-white/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-lg flex-col gap-2.5 lg:max-w-md">
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Founder feed</h1>
              <p className="text-xs text-zinc-500">
                Instagram-style scroll — videos autoplay when centered. Tap the speaker to unmute.
              </p>
            </div>
            {schemaWarning ? (
              <p className="whitespace-pre-line rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                {schemaWarning}
              </p>
            ) : null}
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Stage & sort</p>
              <div className="flex flex-wrap items-center gap-2">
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
                <span className="mx-0.5 hidden h-4 w-px bg-zinc-200 sm:inline" aria-hidden />
                <button
                  type="button"
                  onClick={() => {
                    setSortByTrending((v) => !v);
                    if (!sortByTrending) setSortByMatch(false);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    sortByTrending
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  Trending
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSortByMatch((v) => !v);
                    if (!sortByMatch) setSortByTrending(false);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    sortByMatch
                      ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                      : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  Matches Me
                </button>
              </div>
              <p className="mt-1 text-[10px] text-zinc-500">
                {sortByMatch
                  ? "Sorted by fit: industry, stage, and skills they need vs. your profile."
                  : sortByTrending
                    ? "Sorted by public likes (highest first)."
                    : "Sorted by newest first."}
              </p>
            </div>
          </div>
        </header>

        {isLoading ? (
          <div className="mx-auto w-full max-w-lg flex-1 space-y-3 px-1 py-3 lg:max-w-md">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="animate-pulse overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                <div className="aspect-[9/14] max-h-[62vh] bg-zinc-200" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-2/5 rounded bg-zinc-200" />
                  <div className="h-3 w-full rounded bg-zinc-100" />
                  <div className="h-3 w-4/5 rounded bg-zinc-100" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredPitches.length === 0 ? (
          <section className="mx-auto flex max-w-lg flex-1 flex-col justify-center px-6 py-16 text-center lg:max-w-md">
            <p className="text-lg font-medium text-zinc-900">No pitches in this feed.</p>
            <p className="mt-2 text-sm text-zinc-500">
              Try another stage filter, turn off Matches Me / Trending, or check back later.
            </p>
            <p className="mt-3 text-sm text-zinc-500">
              Your own pitch is hidden here. Use a second founder account (or incognito) to see others&apos; videos after
              onboarding.
            </p>
          </section>
        ) : (
          <div
            ref={feedScrollRef}
            className="mx-auto min-h-0 w-full max-w-lg flex-1 snap-y snap-mandatory overflow-y-auto overscroll-y-contain scroll-smooth lg:max-w-md"
          >
            {filteredPitches.map((pitch) => {
              const stage = pitch.startup_stage ?? "idea";
              const isLiked = Boolean(likedPitchIds[pitch.id]);
              const form = requestForms[pitch.id] ?? { message: "" };
              const requestOpen = openRequestPitchId === pitch.id;
              const matchPts = compatibilityPoints(viewerPitch, pitch);
              const matchBadge = compatibilityBadgeFromPoints(matchPts);
              const skillSeekingTrim = pitch.skill_seeking?.trim() ?? "";
              const likeCount = pitch.public_likes_count ?? 0;
              const trendingBadge = likeCount >= 10 ? "🚀 Hot" : likeCount >= 3 ? "🔥 Trending" : null;
              const caption =
                pitch.video_caption?.trim() ||
                hooksByPitchId[pitch.id]?.trim() ||
                pitch.traction_metric?.trim() ||
                "";
              const isActive = activeVideoId === pitch.id;
              const isUnmuted = isActive && unmutedPitchId === pitch.id;

              return (
                <article
                  key={pitch.id}
                  data-feed-pitch-id={pitch.id}
                  className="snap-start snap-always flex min-h-[calc(100dvh-7rem)] flex-col border-b border-zinc-300/80 bg-white"
                >
                  <div className="relative flex min-h-0 flex-1 flex-col">
                    <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
                      {featuredPitchIds.has(pitch.id) ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white/90 px-2 py-0.5 text-[10px] font-medium tracking-tight text-zinc-400 shadow-sm backdrop-blur-sm">
                          <Star className="h-3 w-3 fill-zinc-300 text-zinc-300" aria-hidden />
                          Featured
                        </span>
                      ) : null}
                      {trendingBadge ? (
                        <span className="rounded-full border border-amber-200/90 bg-zinc-50/95 px-2.5 py-1 text-[10px] font-semibold tracking-tight text-amber-900 shadow-md backdrop-blur-sm">
                          {trendingBadge}
                        </span>
                      ) : null}
                    </div>
                    {pitch.video_url ? (
                      <FeedAutoplayVideo
                        src={pitch.video_url}
                        isActive={isActive}
                        isUnmuted={isUnmuted}
                        onToggleMute={() =>
                          setUnmutedPitchId((prev) => (prev === pitch.id ? null : pitch.id))
                        }
                      />
                    ) : (
                      <div className="flex min-h-[220px] flex-1 items-center justify-center bg-zinc-950 text-sm text-zinc-500">
                        No video for this pitch
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 space-y-3 border-t border-zinc-200 bg-white px-4 pb-5 pt-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-base font-semibold leading-snug text-zinc-900">
                        {pitch.startup_name ?? "Untitled startup"}
                      </h2>
                      <div className="flex max-w-[55%] flex-wrap justify-end gap-1">
                        {matchBadge === "strong" ? (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Strong Match
                          </span>
                        ) : matchBadge === "complementary" ? (
                          <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                            Complementary
                          </span>
                        ) : null}
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STAGE_BADGE_CLASS[stage]}`}>
                          {STAGE_LABEL[stage]}
                        </span>
                      </div>
                    </div>

                    {caption ? (
                      <p className="text-[15px] leading-snug text-zinc-800">{caption}</p>
                    ) : (
                      <p className="text-sm italic text-zinc-400">No one-liner yet for this pitch.</p>
                    )}

                    <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-600">
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
                        {pitch.industry ?? "Industry"}
                      </span>
                      {pitch.university?.trim() ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
                          {pitch.university_email_verified ? (
                            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-pitch-blue" aria-hidden />
                          ) : null}
                          {pitch.university.trim()}
                        </span>
                      ) : null}
                      {skillSeekingTrim ? (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                          Needs: {skillSeekingTrim}
                        </span>
                      ) : null}
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5">
                        {(pitch.views_count ?? 0).toLocaleString()} views
                      </span>
                    </div>

                    <details className="group rounded-xl border border-zinc-200 bg-zinc-50/90 text-sm">
                      <summary className="cursor-pointer list-none px-3 py-2.5 font-medium text-zinc-800 marker:content-none [&::-webkit-details-marker]:hidden">
                        <span className="flex items-center justify-between gap-2">
                          Company snapshot
                          <span className="text-xs font-normal text-zinc-500 group-open:hidden">Show</span>
                          <span className="hidden text-xs font-normal text-zinc-500 group-open:inline">Hide</span>
                        </span>
                      </summary>
                      <div className="space-y-2 border-t border-zinc-200/80 px-3 py-3 text-zinc-600">
                        <p>
                          <span className="font-semibold text-zinc-800">Traction — </span>
                          {pitch.traction_metric?.trim() || "—"}
                        </p>
                        <p>
                          <span className="font-semibold text-zinc-800">The ask — </span>
                          {pitch.the_ask?.trim() || "—"}
                        </p>
                        {pitch.deep_dive_traction?.trim() ? (
                          <p>
                            <span className="font-semibold text-zinc-800">Deep dive — </span>
                            {pitch.deep_dive_traction.trim()}
                          </p>
                        ) : null}
                      </div>
                    </details>

                    <div className="flex flex-col gap-2">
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
                        onClick={() => {
                          if (openRequestPitchId === pitch.id) {
                            setOpenRequestPitchId(null);
                          } else {
                            const msg = buildSuggestedCoFounderMessage(
                              viewerPitch,
                              pitch,
                              hooksByPitchId[pitch.id]
                            );
                            setRequestForms((prev) => ({ ...prev, [pitch.id]: { message: msg } }));
                            setOpenRequestPitchId(pitch.id);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
                      >
                        <Users className="h-4 w-4" />
                        I want to build this
                      </button>
                    </div>

                    {requestOpen ? (
                      <form
                        className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3"
                        onSubmit={(e) => void submitCoFounderRequest(e, pitch.id)}
                      >
                        {skillSeekingTrim ? (
                          <p className="text-xs text-zinc-500">
                            They&apos;re looking for:{" "}
                            <span className="font-medium text-zinc-700">{skillSeekingTrim}</span>
                          </p>
                        ) : null}

                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                            Why you might be a great match
                          </p>
                          {matchExplainLoading[pitch.id] ? (
                            <div
                              className="rounded-xl border border-blue-100 bg-blue-50/90 px-3 py-3"
                              aria-busy
                              aria-label="Loading match insight"
                            >
                              <div className="space-y-2">
                                <div className="h-3.5 animate-pulse rounded-md bg-blue-100/90" />
                                <div className="h-3.5 w-[92%] animate-pulse rounded-md bg-blue-100/70" />
                                <div className="h-3.5 w-[70%] animate-pulse rounded-md bg-blue-100/50" />
                              </div>
                            </div>
                          ) : matchExplainError[pitch.id] ? (
                            <p className="text-xs text-zinc-400">
                              Couldn&apos;t load a match insight. You can still send your note.
                            </p>
                          ) : matchExplainText[pitch.id] ? (
                            <div className="rounded-xl border border-blue-100 bg-blue-50/90 px-3 py-2.5">
                              <p className="text-sm italic leading-relaxed text-zinc-800">
                                <span aria-hidden>✨ </span>
                                {matchExplainText[pitch.id]}
                              </p>
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-1">
                          <label htmlFor={`co-founder-msg-${pitch.id}`} className="text-xs font-medium text-zinc-600">
                            Your message
                          </label>
                          <textarea
                            id={`co-founder-msg-${pitch.id}`}
                            value={form.message}
                            onChange={(e) =>
                              setRequestForms((prev) => ({
                                ...prev,
                                [pitch.id]: { ...form, message: e.target.value },
                              }))
                            }
                            placeholder="Edit your intro before sending…"
                            rows={4}
                            className="w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
                            required
                          />
                        </div>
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
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
