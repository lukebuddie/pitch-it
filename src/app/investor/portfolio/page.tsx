"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, LayoutGrid, MessageCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PitchDossier, { type PitchDossierPitch } from "@/components/PitchDossier";
import CalendlyInlineModal from "@/components/CalendlyInlineModal";

type Pitch = {
  id: string;
  startup_name?: string | null;
  industry?: string | null;
  funding_goal?: string | null;
  video_url?: string | null;
  created_at?: string | null;
  the_ask?: string | null;
  pitch_deck_url?: string | null;
  traction_notes?: string | null;
  founder_background?: string | null;
  previous_companies?: string | null;
  education?: string | null;
  calendly_url?: string | null;
};

type ConnectionRow = {
  id: string;
  pitch_id: string | null;
  status: string | null;
  created_at: string | null;
  vc_id: string | null;
};

type DealCard = {
  connectionId: string;
  pitchId: string;
  status: string;
  createdAt: string | null;
  pitch: Pitch;
  messageCount: number;
};

const KANBAN_COLUMNS = [
  { id: "matched", label: "Matched" },
  { id: "scheduled", label: "Scheduled" },
  { id: "diligence", label: "Diligence" },
  { id: "passed", label: "Passed" },
] as const;

function columnForStatus(status: string | null | undefined): (typeof KANBAN_COLUMNS)[number]["id"] {
  const s = (status ?? "").toLowerCase();
  if (s.includes("schedule")) return "scheduled";
  if (s.includes("diligence")) return "diligence";
  if (s.includes("pass")) return "passed";
  return "matched";
}

export default function InvestorPortfolioPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cards, setCards] = useState<DealCard[]>([]);

  const [selected, setSelected] = useState<DealCard | null>(null);
  const [selectedPitch, setSelectedPitch] = useState<Pitch | null>(null);

  const [isBookingIntro, setIsBookingIntro] = useState(false);
  const [introSuccess, setIntroSuccess] = useState<string | null>(null);
  const [calendlyModalOpen, setCalendlyModalOpen] = useState(false);
  const [calendlyModalUrl, setCalendlyModalUrl] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIntroSuccess(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push("/investor/login");
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      setError("Please sign in again.");
      setIsLoading(false);
      return;
    }

    const res = await fetch("/api/investor/connections", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = (await res.json()) as {
      error?: string;
      isVerified?: boolean | null;
      connections?: ConnectionRow[];
      pitches?: Pitch[];
      messageCounts?: Record<string, number>;
    };

    if (!res.ok) {
      setError(payload.error ?? "Could not load portfolio.");
      setIsLoading(false);
      return;
    }

    if (payload.isVerified === false) {
      router.push("/investor/pending");
      setIsLoading(false);
      return;
    }

    const connections = (payload.connections as ConnectionRow[]) ?? [];
    const pitchById = new Map(((payload.pitches as Pitch[]) ?? []).map((p) => [p.id, p]));
    const counts = new Map<string, number>();
    for (const [cid, n] of Object.entries(payload.messageCounts ?? {})) {
      counts.set(cid, n);
    }

    const placeholderPitch = (pid: string): Pitch => ({
      id: pid,
      startup_name: null,
      industry: null,
      funding_goal: null,
      video_url: null,
      created_at: null,
      the_ask: null,
      pitch_deck_url: null,
      traction_notes: null,
      founder_background: null,
      previous_companies: null,
      education: null,
      calendly_url: null,
    });

    const nextCards: DealCard[] = connections
      .map((c) => {
        const pid = c.pitch_id;
        if (!pid) return null;
        const pitch = pitchById.get(pid) ?? placeholderPitch(pid);
        return {
          connectionId: c.id,
          pitchId: pid,
          status: c.status ?? "matched",
          createdAt: c.created_at ?? null,
          pitch,
          messageCount: counts.get(c.id) ?? 0,
        };
      })
      .filter((v): v is DealCard => Boolean(v));

    setCards(nextCards);
    setIsLoading(false);
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);

  const grouped = useMemo(() => {
    const map: Record<string, DealCard[]> = { matched: [], scheduled: [], diligence: [], passed: [] };
    for (const c of cards) map[columnForStatus(c.status)].push(c);
    return map as Record<(typeof KANBAN_COLUMNS)[number]["id"], DealCard[]>;
  }, [cards]);

  const openCard = useCallback((card: DealCard) => {
    setSelected(card);
    setSelectedPitch(card.pitch);
    setIntroSuccess(null);
  }, []);

  const closeModal = () => {
    setSelected(null);
    setSelectedPitch(null);
    setIntroSuccess(null);
  };

  const onBookIntro = useCallback(async () => {
    if (!selected) return;
    setIsBookingIntro(true);
    setError(null);
    setIntroSuccess(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Please sign in again.");

      const res = await fetch("/api/investor/schedule-intro", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ pitchId: selected.pitchId }),
      });
      const data = (await res.json()) as { error?: string; connectionId?: string | null; calendlyUrl?: string | null };
      if (!res.ok) throw new Error(data.error ?? "Could not start scheduling.");

      if (data.calendlyUrl) {
        setCalendlyModalUrl(data.calendlyUrl);
        setCalendlyModalOpen(true);
        setIntroSuccess("Scheduling opened.");
      } else {
        setIntroSuccess("Request to schedule sent to the founder.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not book intro.");
    } finally {
      setIsBookingIntro(false);
    }
  }, [selected]);

  const dossierPitch = useMemo((): PitchDossierPitch | null => {
    if (!selectedPitch) return null;
    const p = selectedPitch;
    const startupName = p.startup_name?.trim() || "Startup";
    return {
      id: p.id,
      startup_name: startupName,
      video_url: p.video_url ?? null,
      industry: p.industry ?? null,
      funding_goal: p.funding_goal ?? null,
      the_ask: p.the_ask ?? null,
      pitch_deck_url: p.pitch_deck_url ?? null,
      traction_notes: p.traction_notes ?? null,
      ai_summary: null,
      founder_background: p.founder_background ?? null,
      previous_companies: p.previous_companies ?? null,
      education: p.education ?? null,
      calendly_url: p.calendly_url ?? null,
    };
  }, [selectedPitch]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-4 text-zinc-500">
        Loading portfolio...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white px-4 py-10 text-zinc-900">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-zinc-500">Investor</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Portfolio</h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-500">
              Your matched deals, organized like a kanban board. Click a card to reopen the dossier and see how much
              communication has happened.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/feed"
              className="inline-flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 shadow-playful transition hover:border-zinc-300"
            >
              <LayoutGrid className="h-4 w-4" />
              Swipe Feed
            </Link>
          </div>
        </header>

        {error ? <p className="text-sm text-rose-400">{error}</p> : null}

        {cards.length === 0 ? (
          <section className="rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-playful">
            <Building2 className="mx-auto h-6 w-6 text-zinc-400" />
            <h2 className="mt-3 text-lg font-semibold">No matched deals yet</h2>
            <p className="mt-1 text-sm text-zinc-500">Go to the feed and hit the checkmark to match.</p>
            <Link
              href="/feed"
              className="mt-5 inline-flex items-center justify-center rounded-2xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white"
            >
              Open the Feed
            </Link>
          </section>
        ) : (
          <section className="grid gap-4 lg:grid-cols-4">
            {KANBAN_COLUMNS.map((col) => (
              <div key={col.id} className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-playful">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-900">{col.label}</h2>
                  <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                    {grouped[col.id].length}
                  </span>
                </div>
                <div className="mt-3 space-y-3">
                  {grouped[col.id].map((card) => {
                    const pitch = card.pitch;
                    return (
                      <button
                        key={card.connectionId}
                        type="button"
                        onClick={() => openCard(card)}
                        className="w-full overflow-hidden rounded-2xl border border-zinc-200 bg-white text-left transition hover:border-zinc-300 hover:bg-zinc-50"
                      >
                        <div className="flex gap-3 p-3">
                          <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
                            {pitch.video_url ? (
                              <video
                                src={pitch.video_url}
                                className="h-full w-full object-cover"
                                muted
                                playsInline
                                preload="metadata"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-[10px] text-zinc-600">
                                No video
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-zinc-900">
                              {pitch.startup_name ?? "Startup"}
                            </p>
                            <p className="mt-1 truncate text-xs text-zinc-500">
                              {(pitch.industry ?? "—") + (pitch.funding_goal ? ` · ${pitch.funding_goal}` : "")}
                            </p>
                            <div className="mt-2 flex items-center gap-2 text-[11px] text-zinc-500">
                              <span className="inline-flex items-center gap-1">
                                <MessageCircle className="h-3.5 w-3.5 text-zinc-400" />
                                {card.messageCount}
                              </span>
                              <span className="text-zinc-300">•</span>
                              <span className="truncate">{card.status}</span>
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>

      {selected && dossierPitch ? (
        <PitchDossier
          pitch={dossierPitch}
          onClose={closeModal}
          generatedSummary={null}
          onGenerateBrief={() => {}}
          onSaveForLater={() => setIntroSuccess("Saved in your portfolio.")}
          onBookIntro={() => void onBookIntro()}
          isBookingIntro={isBookingIntro}
          error={error}
          savedSuccess={null}
          introSuccess={introSuccess}
        />
      ) : null}

      <CalendlyInlineModal
        url={calendlyModalUrl}
        isOpen={calendlyModalOpen && Boolean(calendlyModalUrl)}
        onClose={() => {
          setCalendlyModalOpen(false);
          setCalendlyModalUrl("");
        }}
        onEventScheduled={() => {
          // keep lightweight for now
          setIntroSuccess("Meeting booked.");
        }}
      />
    </main>
  );
}

