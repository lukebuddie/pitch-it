"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import PitchCard from "@/components/PitchCard";
import CalendlyInlineModal from "@/components/CalendlyInlineModal";
import InvestorNav from "@/components/InvestorNav";
import PitchDossier from "@/components/PitchDossier";
import { supabase } from "@/lib/supabase";
import { industryToTags, mergeUniqueTags, parseUnknownTagArray } from "@/lib/tagging";
import {
  parseStartupStage,
  STARTUP_STAGE_SLUGS,
  STAGE_SHORT_LABEL,
  type StartupStageSlug,
} from "@/lib/startupStageUi";

type Pitch = {
  id: string;
  startup_name: string;
  video_url?: string | null;
  industry?: string | null;
  mrr?: number | null;
  linkedin_url?: string | null;
  pitch_deck_url?: string | null;
  resume_url?: string | null;
  traction_notes?: string | null;
  funding_goal?: string | null;
  the_ask?: string | null;
  deep_dive_traction?: string | null;
  fund_primary_use?: string | null;
  past_funding?: string | null;
  ai_summary?: string | null;
  founder_background?: string | null;
  previous_companies?: string | null;
  education?: string | null;
  calendly_url?: string | null;
  founder_email?: string | null;
  startup_stage?: string | null;
  video_caption?: string | null;
  is_active: boolean;
  video_tags?: unknown;
  pitch_deck_tags?: unknown;
};

const DEMO_VC_ID = process.env.NEXT_PUBLIC_DEMO_VC_ID;
const INDUSTRY_PILLS = ["all", "SaaS", "FinTech", "AI", "Consumer", "HealthTech", "Hardware"] as const;
const STAGE_PILLS = ["all", ...STARTUP_STAGE_SLUGS] as const;
type StagePill = (typeof STAGE_PILLS)[number];
const FILTER_TAGS: Record<(typeof INDUSTRY_PILLS)[number], string[]> = {
  all: [],
  SaaS: industryToTags("saas"),
  FinTech: industryToTags("fintech"),
  AI: industryToTags("ai"),
  Consumer: industryToTags("consumer"),
  HealthTech: industryToTags("healthtech"),
  Hardware: industryToTags("hardware"),
};

const pitchTagSet = (pitch: Pitch): Set<string> => {
  const mediaTags = mergeUniqueTags(
    parseUnknownTagArray(pitch.video_tags),
    parseUnknownTagArray(pitch.pitch_deck_tags)
  );
  const fallbackIndustry = pitch.industry ? industryToTags(pitch.industry) : [];
  return new Set(mergeUniqueTags(mediaTags, fallbackIndustry));
};

export function VCFeed() {
  const router = useRouter();
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [industryFilter, setIndustryFilter] = useState<(typeof INDUSTRY_PILLS)[number]>("all");
  const [stageFilter, setStageFilter] = useState<StagePill>("all");
  const [dossierPitch, setDossierPitch] = useState<Pitch | null>(null);
  const [dossierOpenMode, setDossierOpenMode] = useState<"approve" | "preview" | null>(null);
  const [isBookingIntro, setIsBookingIntro] = useState(false);
  const [introSuccess, setIntroSuccess] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);
  const [generatedSummary, setGeneratedSummary] = useState<string | null>(null);
  const [scheduleConnectionId, setScheduleConnectionId] = useState<string | null>(null);
  const [calendlyModalOpen, setCalendlyModalOpen] = useState(false);
  const [calendlyModalUrl, setCalendlyModalUrl] = useState("");
  const [isMatching, setIsMatching] = useState(false);
  const [hasMatchedCurrentPitch, setHasMatchedCurrentPitch] = useState(false);
  const [matchedCalendlyUrl, setMatchedCalendlyUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const filteredPitches = useMemo(() => {
    return pitches.filter((pitch) => {
      const selectedTags = FILTER_TAGS[industryFilter];
      const matchesIndustry =
        industryFilter === "all" ||
        selectedTags.some((selectedTag) => {
          const tags = pitchTagSet(pitch);
          return tags.has(selectedTag);
        });
      const effectiveStage: StartupStageSlug = parseStartupStage(pitch.startup_stage) ?? "idea";
      const matchesStage = stageFilter === "all" || effectiveStage === stageFilter;
      return matchesIndustry && matchesStage;
    });
  }, [pitches, industryFilter, stageFilter]);

  const currentPitch = useMemo(
    () => filteredPitches[currentIndex] ?? null,
    [filteredPitches, currentIndex]
  );

  useEffect(() => {
    const loadPitches = async () => {
      setIsLoading(true);
      setError(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/investor/login");
        return;
      }

      const { data, error: fetchError } = await supabase
        .from("pitches")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (fetchError) {
        setError(fetchError.message);
        setPitches([]);
        setIsLoading(false);
        return;
      }

      setPitches((data as Pitch[]) ?? []);
      setCurrentIndex(0);
      setIsLoading(false);
    };

    void loadPitches();
  }, [router]);

  useEffect(() => {
    setCurrentIndex(0);
  }, [industryFilter, stageFilter]);

  const goToNextPitch = () => {
    setCurrentIndex((prev) => prev + 1);
    videoRef.current?.pause();
  };

  const handleApprove = async () => {
    if (!currentPitch) return;

    setError(null);
    setIntroSuccess(null);
    setSavedSuccess(null);
    setGeneratedSummary(null);
    setScheduleConnectionId(null);
    setCalendlyModalOpen(false);
    setCalendlyModalUrl("");
    setHasMatchedCurrentPitch(false);
    setMatchedCalendlyUrl(null);
    videoRef.current?.pause();
    setDossierOpenMode("approve");
    setDossierPitch(currentPitch);
  };

  const openDossierPreview = () => {
    if (!currentPitch) return;
    setError(null);
    setIntroSuccess(null);
    setSavedSuccess(null);
    setGeneratedSummary(null);
    setScheduleConnectionId(null);
    setCalendlyModalOpen(false);
    setCalendlyModalUrl("");
    setHasMatchedCurrentPitch(false);
    setMatchedCalendlyUrl(null);
    setDossierOpenMode("preview");
    setDossierPitch(currentPitch);
  };

  const handleReject = () => {
    setDossierPitch(null);
    setDossierOpenMode(null);
    setIntroSuccess(null);
    setSavedSuccess(null);
    setGeneratedSummary(null);
    setScheduleConnectionId(null);
    setCalendlyModalOpen(false);
    setCalendlyModalUrl("");
    setHasMatchedCurrentPitch(false);
    setMatchedCalendlyUrl(null);
    goToNextPitch();
  };

  const closeDossier = () => {
    setDossierPitch(null);
    setDossierOpenMode(null);
    setIntroSuccess(null);
    setSavedSuccess(null);
    setGeneratedSummary(null);
    setScheduleConnectionId(null);
    setCalendlyModalOpen(false);
    setCalendlyModalUrl("");
    setHasMatchedCurrentPitch(false);
    setMatchedCalendlyUrl(null);
  };

  const handleMatch = async () => {
    if (!dossierPitch) return;
    if (hasMatchedCurrentPitch || isMatching) return;

    setIsMatching(true);
    setError(null);
    setIntroSuccess(null);
    setSavedSuccess(null);

    try {
      const payload: { pitch_id: string; vc_id?: string } = {
        pitch_id: dossierPitch.id,
      };

      if (DEMO_VC_ID) {
        payload.vc_id = DEMO_VC_ID;
      }

      const { error: insertError } = await supabase.from("interactions").insert(payload);
      if (insertError) {
        throw new Error(insertError.message);
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error("You must be signed in to match.");
      }

      const res = await fetch("/api/investor/schedule-intro", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pitchId: dossierPitch.id, action: "match" }),
      });

      const data = (await res.json()) as {
        error?: string;
        connectionId?: string | null;
        calendlyUrl?: string | null;
        hasCalendly?: boolean;
      };

      if (!res.ok) {
        throw new Error(data.error ?? "Could not create match.");
      }

      setScheduleConnectionId(data.connectionId ?? null);
      setHasMatchedCurrentPitch(true);
      setMatchedCalendlyUrl(data.calendlyUrl ?? null);
      setIntroSuccess("Matched. Schedule now or later.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to create match.");
    } finally {
      setIsMatching(false);
    }
  };

  const handleScheduleNow = async () => {
    if (!dossierPitch) return;
    if (matchedCalendlyUrl) {
      setCalendlyModalUrl(matchedCalendlyUrl);
      setCalendlyModalOpen(true);
      setIntroSuccess("Scheduling opened.");
      return;
    }
    await handleBookIntro();
  };

  const handleScheduleLater = () => {
    setIntroSuccess("Match saved. You can schedule later from Messages or Portfolio.");
    closeDossier();
    goToNextPitch();
  };

  const handleBookIntro = async () => {
    if (!dossierPitch) return;

    setIsBookingIntro(true);
    setError(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error("You must be signed in to book.");
      }

      const res = await fetch("/api/investor/schedule-intro", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pitchId: dossierPitch.id }),
      });

      const data = (await res.json()) as {
        error?: string;
        connectionId?: string | null;
        calendlyUrl?: string | null;
      };

      if (!res.ok) {
        throw new Error(data.error ?? "Could not start scheduling.");
      }

      setScheduleConnectionId(data.connectionId ?? null);

      if (data.calendlyUrl) {
        setCalendlyModalUrl(data.calendlyUrl);
        setCalendlyModalOpen(true);
        setIntroSuccess("Scheduling opened.");
      } else {
        setIntroSuccess("Request to schedule sent to the founder.");
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to book intro.");
    } finally {
      setIsBookingIntro(false);
    }
  };

  const handleCalendlyEventBooked = async () => {
    if (!scheduleConnectionId) return;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;

      await fetch("/api/investor/schedule-intro", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "booked", connectionId: scheduleConnectionId }),
      });
      setIntroSuccess("Meeting booked — you're on the calendar.");
    } catch {
      /* non-fatal */
    }
  };

  const closeCalendlyModal = () => {
    setCalendlyModalOpen(false);
    setCalendlyModalUrl("");
  };

  const buildAiSummary = (pitch: Pitch) => {
    const base = ` ${pitch.startup_name} is building in ${pitch.industry || "an emerging"} market.`;
    const distribution = pitch.linkedin_url
      ? " The founder profile shows clear domain context and credibility."
      : " The founder story appears early-stage and still developing.";
    const traction = pitch.traction_notes
      ? ` Current traction narrative: ${pitch.traction_notes.slice(0, 120)}${pitch.traction_notes.length > 120 ? "..." : ""}.`
      : " Traction data is limited and should be validated in diligence.";
    return `${base}${distribution}${traction}`;
  };

  const handleGenerateAiBrief = () => {
    if (!dossierPitch) return;
    setGeneratedSummary(buildAiSummary(dossierPitch));
    setSavedSuccess(null);
    setError(null);
  };

  const handleSaveForLater = () => {
    if (dossierOpenMode === "approve") {
      closeDossier();
      return;
    }
    if (!dossierPitch) return;
    setSavedSuccess(`Saved ${dossierPitch.startup_name} for later review.`);
    setIntroSuccess(null);
    setError(null);
  };

  if (isLoading) {
    return (
      <>
        <InvestorNav />
        <main className="flex min-h-screen items-center justify-center bg-white px-4 text-zinc-500">
          <p>Loading active pitches...</p>
        </main>
      </>
    );
  }

  if (!currentPitch) {
    return (
      <>
        <InvestorNav />
        <main className="flex min-h-screen items-center justify-center bg-white px-4 text-zinc-500">
          <div className="text-center">
            <h1 className="text-2xl font-semibold text-zinc-900">VC Feed</h1>
            <p className="mt-3 text-zinc-500">
              {filteredPitches.length === 0
                ? "No active pitches found."
                : "You have reviewed all active pitches."}
            </p>
            {error ? <p className="mt-3 text-sm text-rose-400">{error}</p> : null}
            <p className="mt-6 text-sm text-zinc-500">
              <a href="/investor" className="text-pitch-blue hover:opacity-80">
                ← Back to investor portal
              </a>
            </p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <InvestorNav />
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-4 py-8">
      <div className="w-full max-w-3xl rounded-3xl border border-zinc-200 bg-white p-3 text-zinc-500 shadow-playful">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Industry</p>
        <div className="flex flex-wrap gap-2">
          {INDUSTRY_PILLS.map((pill) => {
            const isActive = industryFilter === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setIndustryFilter(pill)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                    : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                {pill === "all" ? "All" : pill}
              </button>
            );
          })}
        </div>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-zinc-500">Stage</p>
        <div className="flex flex-wrap gap-2">
          {STAGE_PILLS.map((pill) => {
            const isActive = stageFilter === pill;
            return (
              <button
                key={pill}
                type="button"
                onClick={() => setStageFilter(pill)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                    : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                {pill === "all" ? "All stages" : STAGE_SHORT_LABEL[pill]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-center text-zinc-500">
        <h1 className="text-2xl font-semibold text-zinc-900">VC Feed</h1>
        <p className="mt-1 text-sm">
          Reviewing {currentIndex + 1} of {filteredPitches.length} active pitches
        </p>
        {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
      </div>

      <div>
        <PitchCard
          key={currentPitch.id}
          pitchId={currentPitch.id}
          startupName={currentPitch.startup_name}
          videoCaption={currentPitch.video_caption}
          industry={currentPitch.industry}
          startupStage={currentPitch.startup_stage}
          videoUrl={currentPitch.video_url}
          registerVideoRef={(element) => {
            videoRef.current = element;
          }}
          onOpenDossier={openDossierPreview}
          onApprove={() => {
            void handleApprove();
          }}
          onReject={handleReject}
        />
      </div>

      <AnimatePresence>
        {dossierPitch ? (
          <PitchDossier
            key={dossierPitch.id}
            pitch={dossierPitch}
            onClose={closeDossier}
            generatedSummary={generatedSummary}
            onGenerateBrief={handleGenerateAiBrief}
            onSaveForLater={handleSaveForLater}
            onBookIntro={() => {
              if (dossierOpenMode === "approve") {
                void handleMatch();
                return;
              }
              void handleBookIntro();
            }}
            isBookingIntro={isBookingIntro || isMatching}
            error={error}
            savedSuccess={savedSuccess}
            introSuccess={introSuccess}
            saveLabel={dossierOpenMode === "approve" ? "Back" : "Save"}
            bookLabel={
              dossierOpenMode === "approve"
                ? hasMatchedCurrentPitch
                  ? "Schedule Now"
                  : "Match"
                : "Book 15min Intro"
            }
            showScheduleOptions={dossierOpenMode === "approve" && hasMatchedCurrentPitch}
            onScheduleNow={() => {
              void handleScheduleNow();
            }}
            onScheduleLater={handleScheduleLater}
          />
        ) : null}
      </AnimatePresence>

      <CalendlyInlineModal
        url={calendlyModalUrl}
        isOpen={calendlyModalOpen && Boolean(calendlyModalUrl)}
        onClose={closeCalendlyModal}
        onEventScheduled={() => {
          void handleCalendlyEventBooked();
        }}
      />
    </main>
    </>
  );
}

export default function FeedPage() {
  return <VCFeed />;
}
