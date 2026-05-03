"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import DealRoom from "@/components/DealRoom";
import CalendlyInlineModal from "@/components/CalendlyInlineModal";
import { supabase } from "@/lib/supabase";
import { Command, GaugeCircle, Radar, RefreshCw, Search, Sparkles, Star } from "lucide-react";

type Pitch = {
  id: string;
  founder_id?: string | null;
  startup_name?: string | null;
  industry?: string | null;
  funding_goal?: string | null;
  video_url?: string | null;
  linkedin_url?: string | null;
  pitch_deck_url?: string | null;
  calendly_url?: string | null;
  the_ask?: string | null;
  founder_email?: string | null;
  created_at?: string | null;
};

type Interaction = {
  id: string;
  pitch_id?: string | null;
  created_at?: string | null;
};

type InvestorProfile = {
  id?: string | null;
  user_id?: string | null;
  full_name?: string | null;
  vc_firm_name?: string | null;
  investment_focus?: string[] | string | null;
  is_verified?: boolean | null;
};

type Connection = {
  id: string;
  pitch_id?: string | null;
  vc_id?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type MessageSummary = {
  id: string;
  connection_id: string;
  body: string;
  created_at: string;
  sender_role?: "investor" | "founder";
  sender_id?: string | null;
};

type VettingReportRow = {
  auth_user_id: string;
  investment_thesis?: string | null;
  preferred_stage?: string | null;
  habits_and_red_flags?: unknown;
  updated_at?: string | null;
};

const formatDate = (value?: string | null) => {
  if (!value) return "—";
  return new Date(value).toLocaleDateString();
};

const isVettedData = (pitch: Pitch) => Boolean(pitch.video_url && pitch.linkedin_url && pitch.pitch_deck_url);

export default function InvestorDashboardPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allPitches, setAllPitches] = useState<Pitch[]>([]);
  const [watchlistPitches, setWatchlistPitches] = useState<(Pitch & { swiped_at?: string | null })[]>([]);
  const [recommended, setRecommended] = useState<Pitch[]>([]);
  const [activePitchIndex, setActivePitchIndex] = useState(0);
  const [searchValue, setSearchValue] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [investorProfile, setInvestorProfile] = useState<InvestorProfile | null>(null);
  const [requestingIntroPitchId, setRequestingIntroPitchId] = useState<string | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);
  const [lastMessageByConnection, setLastMessageByConnection] = useState<Record<string, MessageSummary>>({});
  const [messageCountByConnection, setMessageCountByConnection] = useState<Record<string, number>>({});
  const [openConversationId, setOpenConversationId] = useState<string | null>(null);
  const [calendlyModalOpen, setCalendlyModalOpen] = useState(false);
  const [calendlyModalUrl, setCalendlyModalUrl] = useState("");
  const [vettingReport, setVettingReport] = useState<VettingReportRow | null>(null);
  const [vettingActionLoading, setVettingActionLoading] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const onCommandK = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onCommandK);
    return () => window.removeEventListener("keydown", onCommandK);
  }, []);

  useEffect(() => {
    const onVideoShortcut = (event: KeyboardEvent) => {
      const video = videoRef.current;
      if (!video) return;

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (tagName === "input" || tagName === "textarea" || target?.isContentEditable) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (video.paused) {
          void video.play().catch(() => {});
        } else {
          video.pause();
        }
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        setActivePitchIndex((prev) => (recommended.length === 0 ? prev : (prev + 1) % recommended.length));
      }
    };

    window.addEventListener("keydown", onVideoShortcut);
    return () => window.removeEventListener("keydown", onVideoShortcut);
  }, [recommended.length]);

  const refreshVettingReport = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return;
    const res = await fetch("/api/investor/vetting-report", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = (await res.json()) as { report?: VettingReportRow | null };
    if (res.ok) {
      setVettingReport(payload.report ?? null);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/investor/login");
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from("investor_profiles")
        .select("*")
        .eq("id", user.id)
        .limit(1)
        .maybeSingle();

      if (profileError) {
        setError(profileError.message);
        setIsLoading(false);
        return;
      }

      const profile = (profileData as InvestorProfile | null) ?? null;
      setInvestorProfile(profile);

      if (profile && profile.is_verified === false) {
        router.push("/investor/pending");
        return;
      }

      const { data: pitchData, error: pitchError } = await supabase
        .from("pitches")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (pitchError) {
        setError(pitchError.message);
        setIsLoading(false);
        return;
      }

      const pitches = (pitchData as Pitch[]) ?? [];
      setAllPitches(pitches);

      const focusRaw = profile?.investment_focus;
      const focusArray =
        Array.isArray(focusRaw) ? focusRaw : typeof focusRaw === "string" ? focusRaw.split(",").map((v) => v.trim()) : [];
      const normalizedFocus = focusArray.filter(Boolean).map((v) => v.toLowerCase());

      const topRecommended = pitches
        .filter((pitch) => normalizedFocus.includes((pitch.industry ?? "").toLowerCase()))
        .slice(0, 3);
      setRecommended(topRecommended);
      setActivePitchIndex(0);

      const { data: interactionData, error: interactionError } = await supabase
        .from("interactions")
        .select("id, pitch_id, created_at")
        .order("created_at", { ascending: false });

      if (interactionError) {
        setError(interactionError.message);
        setIsLoading(false);
        return;
      }

      const interactions = (interactionData as Interaction[]) ?? [];
      const byPitchId = new Map(pitches.map((pitch) => [pitch.id, pitch]));
      const mappedWatchlist = interactions
        .filter((item) => Boolean(item.pitch_id) && byPitchId.has(item.pitch_id as string))
        .map((item) => ({
          ...(byPitchId.get(item.pitch_id as string) as Pitch),
          swiped_at: item.created_at,
        }));

      setWatchlistPitches(mappedWatchlist);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (token) {
        const connRes = await fetch("/api/investor/connections", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = (await connRes.json()) as {
          connections?: Connection[];
          messageCounts?: Record<string, number>;
          lastMessageByConnection?: Record<string, MessageSummary>;
        };
        if (connRes.ok) {
          const rows = (payload.connections as Connection[]) ?? [];
          setConnections(rows);
          setActiveConnectionId(rows[0]?.id ?? null);
          setMessageCountByConnection(payload.messageCounts ?? {});
          setLastMessageByConnection((payload.lastMessageByConnection as Record<string, MessageSummary>) ?? {});
        } else {
          setConnections([]);
          setLastMessageByConnection({});
          setMessageCountByConnection({});
        }
      } else {
        setConnections([]);
        setLastMessageByConnection({});
        setMessageCountByConnection({});
      }

      if (token) {
        const vetRes = await fetch("/api/investor/vetting-report", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const vetPayload = (await vetRes.json()) as { report?: VettingReportRow | null };
        if (vetRes.ok) {
          setVettingReport(vetPayload.report ?? null);
        }
      }

      setIsLoading(false);
    };

    void load();
  }, [router]);

  const filteredPitches = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    if (!query) return allPitches;
    return allPitches.filter((pitch) => {
      const haystack = `${pitch.startup_name ?? ""} ${pitch.industry ?? ""} ${pitch.funding_goal ?? ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [allPitches, searchValue]);

  const marketPulse = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pitch of filteredPitches) {
      const key = pitch.industry || "Unknown";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([sector, count]) => ({ sector, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filteredPitches]);

  const activePitch = recommended[activePitchIndex] ?? null;

  const requestIntro = async (pitch: Pitch) => {
    setRequestingIntroPitchId(pitch.id);
    setToast(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error("Sign in again to request intros.");
      }

      const res = await fetch("/api/investor/schedule-intro", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pitchId: pitch.id, action: "match" }),
      });
      const payload = (await res.json()) as {
        error?: string;
        connectionId?: string | null;
        calendlyUrl?: string | null;
      };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not create match.");
      }
      const connectionId = payload.connectionId ?? null;
      if (connectionId) {
        setConnections((prev) => {
          if (prev.some((c) => c.id === connectionId)) return prev;
          return [
            { id: connectionId, pitch_id: pitch.id, status: "matched", created_at: new Date().toISOString() },
            ...prev,
          ];
        });
        setLastMessageByConnection((prev) => {
          if (prev[connectionId]) return prev;
          return prev;
        });
        setMessageCountByConnection((prev) => ({ ...prev, [connectionId]: prev[connectionId] ?? 0 }));
        setActiveConnectionId(connectionId);
        setOpenConversationId(null);
      }
      if (payload.calendlyUrl) {
        setCalendlyModalUrl(payload.calendlyUrl);
        setCalendlyModalOpen(true);
      }
      setToast(`Matched with ${pitch.startup_name ?? "this founder"} — channel opened.`);
      setTimeout(() => setToast(null), 2400);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not request intro.");
    } finally {
      setRequestingIntroPitchId(null);
    }
  };

  const pitchById = useMemo(() => new Map(allPitches.map((p) => [p.id, p])), [allPitches]);
  const activeConnection = useMemo(
    () => connections.find((c) => c.id === activeConnectionId) ?? null,
    [connections, activeConnectionId]
  );
  const activeConnectionPitch = activeConnection?.pitch_id ? pitchById.get(activeConnection.pitch_id) ?? null : null;

  const founderThreadLabel = useMemo(() => {
    const e = activeConnectionPitch?.founder_email?.trim();
    if (!e?.includes("@")) return null;
    const local = e.split("@")[0]?.replace(/[._]+/g, " ").trim();
    if (!local) return null;
    return local.replace(/\b\w/g, (c) => c.toUpperCase());
  }, [activeConnectionPitch]);

  const vettingHabits = useMemo(() => {
    const raw = vettingReport?.habits_and_red_flags;
    if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === "string");
    if (typeof raw === "string") return [raw];
    return [];
  }, [vettingReport]);

  const requestVetting = async (forceAiRegenerate: boolean) => {
    setVettingActionLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Sign in again.");
      const res = await fetch("/api/investor/enrichment/trigger", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ forceAiRegenerate }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not start vetting.");
      setToast(
        forceAiRegenerate
          ? "Regenerating AI analysis… check back shortly."
          : "Enrichment started in the background… this can take up to a minute."
      );
      setTimeout(() => setToast(null), 5000);
      [5000, 15000, 35000].forEach((ms) => setTimeout(() => void refreshVettingReport(), ms));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vetting request failed.");
    } finally {
      setVettingActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white text-zinc-500">
        Loading Investor Intelligence Dashboard...
      </main>
    );
  }

  return (
    <main id="top" className="min-h-screen bg-white px-4 py-8 text-zinc-900">
      {toast ? (
        <div className="fixed left-1/2 top-4 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-2xl border border-zinc-200 bg-pitch-green/10 p-3 text-sm text-zinc-900 shadow-playful backdrop-blur">
          {toast}
        </div>
      ) : null}

      <section className="mx-auto w-full max-w-7xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold">Investor Intelligence Dashboard</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Welcome {investorProfile?.full_name ?? "Investor"} {investorProfile?.vc_firm_name ? `· ${investorProfile.vc_firm_name}` : ""}
            </p>
            {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
          </div>
          <Link
            href="/feed"
            className="rounded-2xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 shadow-playful transition hover:border-zinc-300"
          >
            Open Swipe Feed
          </Link>
        </div>

        <section className="rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 to-white p-5 shadow-playful backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="inline-flex rounded-lg bg-indigo-500/15 p-2 text-indigo-600">
                <Sparkles className="h-5 w-5" aria-hidden />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">LinkedIn vetting report</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  AI summary from profile enrichment (Proxycurl + OpenAI). Processing runs in the background so the UI
                  stays responsive.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!vettingReport ? (
                <button
                  type="button"
                  disabled={vettingActionLoading}
                  onClick={() => void requestVetting(false)}
                  className="inline-flex items-center gap-2 rounded-2xl border border-indigo-300 bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${vettingActionLoading ? "animate-spin" : ""}`} aria-hidden />
                  Run vetting
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={vettingActionLoading}
                    onClick={() => void refreshVettingReport()}
                    className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-800 transition hover:border-zinc-300"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    disabled={vettingActionLoading}
                    onClick={() => void requestVetting(true)}
                    className="rounded-2xl border border-indigo-200 bg-white px-3 py-2 text-sm font-medium text-indigo-800 transition hover:bg-indigo-50"
                  >
                    Re-run AI only
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-4 text-sm">
            {!vettingReport ? (
              <p className="text-zinc-600">
                No report yet. Add a LinkedIn URL to your investor profile (settings/onboarding), then run vetting.
                Enrichment is cached per profile URL to limit API usage.
              </p>
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Investment thesis</p>
                  <p className="mt-1 text-zinc-800">{vettingReport.investment_thesis ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Preferred stage</p>
                  <p className="mt-1 text-zinc-800">{vettingReport.preferred_stage ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Habits & red flags</p>
                  {vettingHabits.length === 0 ? (
                    <p className="mt-1 text-zinc-600">—</p>
                  ) : (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-800">
                      {vettingHabits.map((line, i) => (
                        <li key={`${i}-${line.slice(0, 48)}`}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
                {vettingReport.updated_at ? (
                  <p className="text-xs text-zinc-400">Updated {formatDate(vettingReport.updated_at)}</p>
                ) : null}
              </>
            )}
          </div>
        </section>

        <div className="rounded-3xl border border-zinc-200 bg-white p-3 shadow-playful backdrop-blur">
          <label className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm text-zinc-500">
            <Command className="h-4 w-4 text-zinc-500" />
            <Search className="h-4 w-4 text-zinc-500" />
            <input
              ref={searchInputRef}
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="Command+K · Filter by industry or funding goal ($500k - $5M)"
              className="w-full bg-transparent outline-none placeholder:text-zinc-500"
            />
          </label>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful backdrop-blur">
              <div className="mb-3 inline-flex rounded-lg bg-cyan-500/20 p-2 text-cyan-300">
                <Radar className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold">Deal Flow Radar</h2>
              <p className="mt-1 text-sm text-zinc-500">Market Pulse</p>
              <div className="mt-4 space-y-2">
                {marketPulse.length === 0 ? (
                  <p className="text-sm text-zinc-500">No pitches match your current filter.</p>
                ) : (
                  marketPulse.map((item) => (
                    <div
                      key={item.sector}
                      className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm"
                    >
                      <span className="text-zinc-900">{item.sector}</span>
                      <span className="text-zinc-500">{item.count} new pitches</span>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-950">
                <span className="inline-flex items-center gap-2">
                  <GaugeCircle className="h-4 w-4" />
                  Velocity: Average pitch length this week: 72 seconds.
                </span>
              </div>
            </section>

            <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful backdrop-blur">
              <h2 className="text-xl font-semibold">Saved Pitches</h2>
              <p className="mt-1 text-sm text-zinc-500">Founders you swiped right on.</p>
              <div className="mt-4 space-y-3">
                {watchlistPitches.length === 0 ? (
                  <p className="text-sm text-zinc-500">No saved pitches yet.</p>
                ) : (
                  watchlistPitches.map((pitch) => (
                    <div
                      key={`${pitch.id}-${pitch.swiped_at}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3"
                    >
                      <div>
                        <p className="font-medium text-zinc-900">{pitch.startup_name ?? "Startup"}</p>
                        <p className="text-xs text-zinc-500">
                          {pitch.industry ?? "Unknown Industry"} · Swiped {formatDate(pitch.swiped_at)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void requestIntro(pitch)}
                        disabled={requestingIntroPitchId === pitch.id}
                        className="rounded-2xl bg-pitch-blue px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
                      >
                        {requestingIntroPitchId === pitch.id ? "Requesting..." : "Request Intro"}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section id="messages" className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful backdrop-blur">
              <h2 className="text-xl font-semibold">Matches & Messaging</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Checkmark in Feed = Match. Pick a channel below to open the full conversation.
              </p>
              {connections.length === 0 ? (
                <p className="mt-3 text-sm text-zinc-500">No matched channels yet. Swipe right or request an intro.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {connections.map((conn) => {
                      const connPitch = conn.pitch_id ? pitchById.get(conn.pitch_id) ?? null : null;
                      const last = lastMessageByConnection[conn.id];
                      const count = messageCountByConnection[conn.id] ?? 0;
                      const active = conn.id === activeConnectionId;
                      return (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => {
                            setActiveConnectionId(conn.id);
                            setOpenConversationId(null);
                          }}
                          className={`min-w-[230px] rounded-2xl border px-3 py-2 text-left text-sm transition ${
                            active
                              ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                          }`}
                        >
                          <p className="font-semibold text-zinc-900">{connPitch?.startup_name ?? "Matched founder"}</p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {connPitch?.founder_email?.trim() || "Founder email pending"} · {conn.status ?? "matched"}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {count} messages
                            {last?.created_at ? ` · ${new Date(last.created_at).toLocaleDateString()}` : ""}
                          </p>
                          {last?.body ? (
                            <p className="mt-1 line-clamp-1 text-xs text-zinc-500">
                              {last.sender_role === "founder" ? `*new message from ${connPitch?.startup_name ?? "founder"}:` : "Last:"}{" "}
                              {last.body}
                            </p>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {activeConnection && activeConnectionPitch ? (
                    <div className="space-y-3">
                      <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
                        <span className="text-zinc-500">Channel:</span>{" "}
                        <Link href="/investor/portfolio" className="font-semibold text-zinc-900 underline underline-offset-2">
                          {activeConnectionPitch.startup_name ?? "Matched founder"}
                        </Link>
                        {activeConnectionPitch.founder_email ? ` · ${activeConnectionPitch.founder_email}` : ""}
                      </div>
                      <div className="rounded-2xl border border-zinc-200 bg-white p-3 text-sm text-zinc-600">
                        {(() => {
                          const last = lastMessageByConnection[activeConnection.id];
                          if (!last) return "No messages yet. Open conversation to send the first message.";
                          const prefix =
                            last.sender_role === "founder"
                              ? `*new message from ${activeConnectionPitch.startup_name ?? "founder"}: `
                              : "Last message: ";
                          return `${prefix}${last.body}`;
                        })()}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenConversationId((prev) => (prev === activeConnection.id ? null : activeConnection.id))
                          }
                          className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:border-zinc-300"
                        >
                          {openConversationId === activeConnection.id ? "Hide Conversation" : "Open Conversation"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const url = activeConnectionPitch.calendly_url?.trim();
                            if (url) {
                              setCalendlyModalUrl(url);
                              setCalendlyModalOpen(true);
                            }
                          }}
                          className="rounded-2xl bg-pitch-blue px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                        >
                          Open Calendly
                        </button>
                      </div>
                      {openConversationId === activeConnection.id ? (
                        <DealRoom
                          channelType="investor"
                          connectionId={activeConnection.id}
                          startupName={activeConnectionPitch.startup_name ?? "Startup"}
                          videoUrl={activeConnectionPitch.video_url}
                          theAsk={activeConnectionPitch.the_ask ?? activeConnectionPitch.funding_goal}
                          pitchDeckUrl={activeConnectionPitch.pitch_deck_url ?? null}
                          calendlyUrl={activeConnectionPitch.calendly_url ?? null}
                          threadVcUserId={activeConnection.vc_id ?? null}
                          threadFounderUserId={
                            typeof activeConnectionPitch.founder_id === "string"
                              ? activeConnectionPitch.founder_id
                              : null
                          }
                          founderThreadLabel={founderThreadLabel}
                          viewerRole="investor"
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful backdrop-blur">
              <div className="mb-3 inline-flex rounded-lg bg-fuchsia-500/20 p-2 text-fuchsia-300">
                <Star className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold">High-Signal Sidebar</h2>
              <p className="mt-1 text-sm text-zinc-500">Recommended for Your Thesis</p>
              <div className="mt-4 space-y-3">
                {recommended.length === 0 ? (
                  <p className="text-sm text-zinc-500">No exact matches yet. Expand your thesis filters.</p>
                ) : (
                  recommended.map((pitch, index) => (
                    <button
                      type="button"
                      key={pitch.id}
                      onClick={() => setActivePitchIndex(index)}
                      className={`w-full rounded-2xl border p-3 text-left transition ${
                        activePitchIndex === index
                          ? "border-pitch-blue bg-pitch-blue/10"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-zinc-900">{pitch.startup_name ?? "Startup"}</p>
                        {isVettedData(pitch) ? (
                          <span className="rounded-full border border-pitch-green/40 bg-pitch-green/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-pitch-green">
                            Vetted Data
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {pitch.industry ?? "Unknown"} · {pitch.funding_goal ?? "Funding goal not set"}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful backdrop-blur">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">Preview Player</h3>
              <p className="mt-1 text-xs text-zinc-500">Keyboard: Space play/pause, Right Arrow skip recommendation.</p>
              <div className="mt-3 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50">
                {activePitch?.video_url ? (
                  <video
                    ref={videoRef}
                    src={activePitch.video_url}
                    className="h-56 w-full object-cover"
                    controls
                    muted
                    playsInline
                    preload="metadata"
                  />
                ) : (
                  <div className="flex h-56 items-center justify-center text-sm text-zinc-500">No video available</div>
                )}
              </div>
              {activePitch ? (
                <div className="mt-2 text-sm text-zinc-500">
                  <p className="font-medium text-zinc-900">{activePitch.startup_name}</p>
                  <p className="text-zinc-500">
                    {activePitch.industry ?? "Unknown"} · {activePitch.funding_goal ?? "Funding goal not set"}
                  </p>
                </div>
              ) : null}
            </section>
          </aside>
        </div>
      </section>
      <CalendlyInlineModal
        url={calendlyModalUrl}
        isOpen={calendlyModalOpen && Boolean(calendlyModalUrl)}
        onClose={() => {
          setCalendlyModalOpen(false);
          setCalendlyModalUrl("");
        }}
      />
    </main>
  );
}

