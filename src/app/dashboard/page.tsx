"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PitchPerformanceCard from "@/components/founder/PitchPerformanceCard";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import Logo from "@/components/ui/Logo";
import { supabase } from "@/lib/supabase";
import { ChevronDown, ChevronUp, LogOut } from "lucide-react";

type Pitch = {
  id: string;
  startup_name?: string | null;
  founder_email?: string | null;
  funding_goal?: string | null;
  linkedin_url?: string | null;
  pitch_deck_url?: string | null;
  video_url?: string | null;
  average_watch_time?: number | null;
  average_watch_time_seconds?: number | null;
  total_vc_views?: number | null;
  view_count?: number | null;
  views_count?: number | null;
  likes_count?: number | null;
  public_likes_count?: number | null;
  calendly_url?: string | null;
  created_at?: string | null;
};

type FounderConnection = {
  id: string;
  pitch_id?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type CoFounderRequestRow = {
  id: string;
  requester_name?: string | null;
  requester_email?: string | null;
  message?: string | null;
  status?: string | null;
  created_at?: string | null;
};

export default function FounderDashboardPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [activePitchId, setActivePitchId] = useState<string | null>(null);
  const [matches, setMatches] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [calendlyUrl, setCalendlyUrl] = useState("");
  const [pitchDeckFile, setPitchDeckFile] = useState<File | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [connections, setConnections] = useState<FounderConnection[]>([]);
  const [pendingCoFounderRequests, setPendingCoFounderRequests] = useState<CoFounderRequestRow[]>([]);
  const [coFounderExpanded, setCoFounderExpanded] = useState(false);
  const [coFounderActionId, setCoFounderActionId] = useState<string | null>(null);

  const pitch = useMemo(
    () => pitches.find((p) => p.id === activePitchId) ?? null,
    [pitches, activePitchId]
  );

  useEffect(() => {
    const loadDashboard = async () => {
      setIsLoading(true);
      setError(null);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user?.email) {
        router.push("/founder/login");
        return;
      }

      let list: Pitch[] = [];

      const { data: byFounder, error: errFounder } = await supabase
        .from("pitches")
        .select("*")
        .eq("founder_id", user.id)
        .order("created_at", { ascending: false });

      if (!errFounder && byFounder?.length) {
        list = byFounder as Pitch[];
      } else if (errFounder && !/founder_id|column/i.test(errFounder.message)) {
        setError(errFounder.message);
        setIsLoading(false);
        return;
      }

      if (!list.length) {
        const { data: byEmail, error: pitchError } = await supabase
          .from("pitches")
          .select("*")
          .eq("founder_email", user.email)
          .order("created_at", { ascending: false });

        if (pitchError) {
          setError(pitchError.message);
          setIsLoading(false);
          return;
        }

        list = (byEmail as Pitch[]) ?? [];
      }

      setPitches(list);
      setActivePitchId(list[0]?.id ?? null);
      setIsLoading(false);
    };

    void loadDashboard();
  }, [router]);

  useEffect(() => {
    setLinkedinUrl(pitch?.linkedin_url ?? "");
    setCalendlyUrl(pitch?.calendly_url ?? "");
  }, [pitch?.id, pitch?.linkedin_url, pitch?.calendly_url]);

  useEffect(() => {
    const loadConnections = async () => {
      if (pitches.length === 0) {
        setConnections([]);
        return;
      }
      const pitchIds = pitches.map((p) => p.id);
      const { data, error: connError } = await supabase
        .from("connections")
        .select("id, pitch_id, status, created_at")
        .in("pitch_id", pitchIds)
        .order("created_at", { ascending: false });

      if (connError) {
        return;
      }
      const rows = (data as FounderConnection[]) ?? [];
      setConnections(rows);
    };

    void loadConnections();
  }, [pitches]);

  useEffect(() => {
    const run = async () => {
      if (!activePitchId) {
        setMatches(0);
        return;
      }
      const { count, error: matchCountError } = await supabase
        .from("interactions")
        .select("*", { count: "exact", head: true })
        .eq("pitch_id", activePitchId);

      if (!matchCountError) {
        setMatches(count ?? 0);
      }
    };

    void run();
  }, [activePitchId]);

  useEffect(() => {
    const loadPendingCoFounder = async () => {
      if (!activePitchId) {
        setPendingCoFounderRequests([]);
        return;
      }
      const { data, error: reqError } = await supabase
        .from("co_founder_requests")
        .select("id, requester_name, requester_email, message, status, created_at")
        .eq("pitch_id", activePitchId)
        .eq("status", "pending")
        .order("created_at", { ascending: false });

      if (reqError) {
        setPendingCoFounderRequests([]);
        return;
      }
      setPendingCoFounderRequests((data as CoFounderRequestRow[]) ?? []);
    };

    void loadPendingCoFounder();
  }, [activePitchId]);

  useEffect(() => {
    setCoFounderExpanded(false);
  }, [activePitchId]);

  /** Same source as “My Pitch analytics” — backed by pitch_vc_views + views_count after migration. */
  const trackedViews = useMemo(() => {
    if (!pitch) return 0;
    return pitch.views_count ?? pitch.total_vc_views ?? pitch.view_count ?? 0;
  }, [pitch]);

  const publicLikesCount = pitch?.public_likes_count ?? 0;
  const pendingCoFounderCount = pendingCoFounderRequests.length;

  const respondToCoFounderRequest = async (requestId: string, action: "accept" | "decline") => {
    setCoFounderActionId(requestId);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Please sign in again.");

      const res = await fetch("/api/founder/co-founder-respond", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ request_id: requestId, action }),
      });
      const payload = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not update request.");
      }

      setPendingCoFounderRequests((prev) => prev.filter((r) => r.id !== requestId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update co-founder request.");
    } finally {
      setCoFounderActionId(null);
    }
  };

  const hasWatchTracking = useMemo(() => {
    if (!pitch) return false;
    return (
      pitch.views_count != null ||
      pitch.total_vc_views != null ||
      pitch.view_count != null ||
      pitch.average_watch_time_seconds != null ||
      pitch.average_watch_time != null
    );
  }, [pitch]);

  const handleProfileUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSaveMessage(null);
    setIsSavingProfile(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) {
        throw new Error("Please sign in again.");
      }

      const payload = new FormData();
      payload.append("founderEmail", user.email);
      payload.append("linkedinUrl", linkedinUrl.trim());
      payload.append("calendlyUrl", calendlyUrl.trim());
      if (activePitchId) {
        payload.append("pitchId", activePitchId);
      }
      if (pitchDeckFile) {
        payload.append("pitchDeckFile", pitchDeckFile);
      }

      const response = await fetch("/api/founder/profile", {
        method: "POST",
        body: payload,
      });

      const responsePayload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !responsePayload.success) {
        throw new Error(responsePayload.error ?? "Failed to update profile.");
      }

      setSaveMessage("Founder profile updated.");
      setPitchDeckFile(null);

      const { data: refreshed } = await supabase.from("pitches").select("*").eq("id", activePitchId).maybeSingle();

      if (refreshed) {
        setPitches((prev) =>
          prev.map((p) => (p.id === activePitchId ? { ...p, ...(refreshed as Pitch) } : p))
        );
      }
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : "Could not update profile.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const teamLabel = pitch?.startup_name?.trim() || "Your startup";

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white text-zinc-500">
        Loading dashboard...
      </main>
    );
  }

  if (pitches.length === 0) {
    return (
      <main className="min-h-screen bg-white px-4 py-10 text-zinc-900">
        <div className="mx-auto max-w-lg rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-playful">
          <h1 className="text-xl font-semibold">No pitches yet</h1>
          <p className="mt-2 text-sm text-zinc-500">Submit a pitch to see analytics and profile tools.</p>
          <Link
            href="/onboarding"
            className="mt-6 inline-block rounded-2xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white"
          >
            Go to onboarding
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <FounderDashboardSidebar />
      <main className="min-h-screen pl-[17rem] pr-6 pt-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Logo variant="standard" className="h-12 w-[160px] sm:h-14 sm:w-[176px]" />
              <h1 className="text-3xl font-semibold">Founder Dashboard</h1>
              <p className="mt-1 text-sm text-zinc-500">
                {teamLabel !== "Your startup"
                  ? `Managing ${teamLabel}`
                  : "Manage your pitch performance and profile."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/onboarding"
                className="rounded-2xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
              >
                Submit New Pitch
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#4A90E2] bg-[#4A90E2] px-4 py-2 text-sm font-semibold text-white shadow-playful transition hover:brightness-95"
              >
                <LogOut className="h-4 w-4" />
                Log out
              </button>
            </div>
          </div>

          {pitches.length > 1 ? (
            <div className="flex flex-col gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-zinc-500">Your pitches</p>
              <div className="flex flex-wrap gap-2">
                {pitches.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePitchId(p.id)}
                    className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                      activePitchId === p.id
                        ? "border border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                        : "border border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                    }`}
                  >
                    {p.startup_name?.trim() || `Pitch ${i + 1}`}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <PitchPerformanceCard
            viewsCount={trackedViews}
            matchesCount={matches}
            publicLikesCount={publicLikesCount}
            pendingCoFounderCount={pendingCoFounderCount}
            coFounderPanel={
              pendingCoFounderCount > 0 ? (
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-4">
                  <button
                    type="button"
                    onClick={() => setCoFounderExpanded((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-zinc-900"
                  >
                    <span>
                      Pending co-founder requests ({pendingCoFounderCount})
                    </span>
                    {coFounderExpanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
                    )}
                  </button>
                  {coFounderExpanded ? (
                    <ul className="mt-4 space-y-4">
                      {pendingCoFounderRequests.map((req) => (
                        <li
                          key={req.id}
                          className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
                        >
                          <p className="font-medium text-zinc-900">
                            {req.requester_name?.trim() || "Founder"}
                            {req.requester_email ? (
                              <span className="ml-2 text-sm font-normal text-zinc-500">
                                ({req.requester_email})
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-2 text-sm text-zinc-600">
                            {req.message?.trim() || "—"}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={coFounderActionId === req.id}
                              onClick={() => void respondToCoFounderRequest(req.id, "accept")}
                              className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={coFounderActionId === req.id}
                              onClick={() => void respondToCoFounderRequest(req.id, "decline")}
                              className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Decline
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null
            }
          />
          {!hasWatchTracking ? (
            <p className="text-sm text-zinc-500">
              VC view tracking is not yet configured for this pitch. Set up a database trigger or event write to
              increment `pitches.views_count` (and optionally `average_watch_time_seconds`) whenever an investor watches.
            </p>
          ) : null}
          <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
            <h2 className="text-lg font-semibold">Messaging & Matches</h2>
            <p className="mt-1 text-sm text-zinc-500">
              You have {connections.length} matched {connections.length === 1 ? "channel" : "channels"}.
            </p>
            <Link
              href="/founder/messages"
              className="mt-3 inline-flex rounded-2xl bg-pitch-blue px-3 py-2 text-xs font-semibold text-white"
            >
              Open Messaging & Matches
            </Link>
          </section>

          <section id="founder-profile" className="scroll-mt-8 rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
            <h2 className="text-xl font-semibold">Founder Profile</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Update your LinkedIn or swap your pitch deck without re-uploading your video.
              {pitch ? (
                <span className="block text-zinc-500">
                  Applies to: <span className="text-zinc-300">{pitch.startup_name ?? "this pitch"}</span>
                </span>
              ) : null}
            </p>

            <form className="mt-5 space-y-4" onSubmit={handleProfileUpdate}>
              <div className="space-y-2">
                <label htmlFor="profileLinkedIn" className="text-sm font-medium text-zinc-900">
                  LinkedIn URL
                </label>
                <input
                  id="profileLinkedIn"
                  type="url"
                  value={linkedinUrl}
                  onChange={(event) => setLinkedinUrl(event.target.value)}
                  placeholder="https://www.linkedin.com/in/founder"
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="profileCalendly" className="text-sm font-medium text-zinc-900">
                  Calendly URL
                </label>
                <input
                  id="profileCalendly"
                  type="url"
                  value={calendlyUrl}
                  onChange={(event) => setCalendlyUrl(event.target.value)}
                  placeholder="https://calendly.com/your-handle"
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="profileDeckUpload" className="text-sm font-medium text-zinc-900">
                  Replace Pitch Deck (PDF)
                </label>
                <input
                  id="profileDeckUpload"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(event) => setPitchDeckFile(event.target.files?.[0] ?? null)}
                  className="block w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-zinc-900"
                />
                {pitch?.pitch_deck_url ? (
                  <a
                    href={pitch.pitch_deck_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-emerald-300 hover:text-emerald-200"
                  >
                    View current pitch deck
                  </a>
                ) : null}
              </div>

              {error ? <p className="text-sm text-rose-400">{error}</p> : null}
              {saveMessage ? <p className="text-sm text-emerald-300">{saveMessage}</p> : null}

              <button
                type="submit"
                disabled={isSavingProfile || !pitch}
                className="rounded-2xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
              >
                {isSavingProfile ? "Saving..." : "Save Profile"}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
