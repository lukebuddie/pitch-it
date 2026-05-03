"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import DealRoom, { type CofounderDealContext } from "@/components/DealRoom";
import Logo from "@/components/ui/Logo";
import { supabase } from "@/lib/supabase";
import { Briefcase, Download, Users } from "lucide-react";

type InboxTab = "investor" | "builder";

type InvestorInboxRow = {
  connection: {
    id: string;
    pitch_id: string | null;
    vc_id: string | null;
    status: string | null;
    created_at: string | null;
    channel_type: string | null;
  };
  investor: {
    id: string;
    full_name: string | null;
    vc_firm_name: string | null;
    calendly_url?: string | null;
    linkedin_url?: string | null;
  } | null;
  lastMessage: { body: string; created_at: string } | null;
  pitch: {
    id: string;
    founder_id: string | null;
    startup_name: string | null;
    video_url: string | null;
    funding_goal: string | null;
    the_ask: string | null;
    calendly_url: string | null;
    pitch_deck_url: string | null;
  } | null;
};

type CofounderInboxRow = {
  connection: {
    id: string;
    pitch_id: string | null;
    vc_id: string | null;
    status: string | null;
    created_at: string | null;
    channel_type: string | null;
  };
  partnerName: string;
  partnerEmail: string | null;
  lastMessage: { body: string; created_at: string } | null;
  listingStartupName: string;
  cofounderContext: CofounderDealContext;
};

function formatPreviewTime(iso: string) {
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    }
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function FounderMessagesPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<InboxTab>("investor");
  const [investorRows, setInvestorRows] = useState<InvestorInboxRow[]>([]);
  const [cofounderRows, setCofounderRows] = useState<CofounderInboxRow[]>([]);
  const [activeInvestorConnectionId, setActiveInvestorConnectionId] = useState<string | null>(null);
  const [activeBuilderConnectionId, setActiveBuilderConnectionId] = useState<string | null>(null);
  const [canExportConnections, setCanExportConnections] = useState(false);
  const [tierReady, setTierReady] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportGateModalOpen, setExportGateModalOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;
      const res = await fetch("/api/founder/me-tier", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const j = (await res.json()) as { exportConnections?: boolean };
      setCanExportConnections(Boolean(j.exportConnections));
      setTierReady(true);
    })();
  }, []);

  useEffect(() => {
    const load = async () => {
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

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        setError("Please sign in again.");
        setIsLoading(false);
        return;
      }

      const res = await fetch("/api/founder/messaging-inbox", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await res.json()) as {
        investor?: InvestorInboxRow[];
        cofounder?: CofounderInboxRow[];
        error?: string;
      };

      if (!res.ok) {
        setError(payload.error ?? "Could not load conversations.");
        setIsLoading(false);
        return;
      }

      const inv = payload.investor ?? [];
      const cof = payload.cofounder ?? [];
      setInvestorRows(inv);
      setCofounderRows(cof);
      setActiveInvestorConnectionId(inv[0]?.connection.id ?? null);
      setActiveBuilderConnectionId(cof[0]?.connection.id ?? null);
      setIsLoading(false);
    };

    void load();
  }, [router]);

  const activeInvestorRow = useMemo(
    () => investorRows.find((r) => r.connection.id === activeInvestorConnectionId) ?? null,
    [investorRows, activeInvestorConnectionId]
  );

  const activeBuilderRow = useMemo(
    () => cofounderRows.find((r) => r.connection.id === activeBuilderConnectionId) ?? null,
    [cofounderRows, activeBuilderConnectionId]
  );

  const totalThreads = investorRows.length + cofounderRows.length;

  const runExportCsv = async () => {
    if (!tierReady || exportBusy) return;
    if (!canExportConnections) {
      setExportGateModalOpen(true);
      return;
    }
    setExportBusy(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        router.push("/founder/login");
        return;
      }
      const res = await fetch("/api/founder/export-connections", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await res.json()) as { csv?: string; error?: string; code?: string };
      if (!res.ok) {
        if (payload.code === "PRO_REQUIRED" || res.status === 403) {
          setExportGateModalOpen(true);
        }
        return;
      }
      const csv = payload.csv ?? "";
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pitch-it-connections.csv";
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportBusy(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white">
        <FounderDashboardSidebar />
        <main className="flex min-h-screen items-center justify-center pl-[17rem] text-zinc-500">Loading inbox…</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <FounderDashboardSidebar />
      <main className="min-h-screen pl-[17rem] pr-6 pt-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <header>
            <Logo variant="standard" className="h-12 w-[160px] sm:h-14 sm:w-[176px]" />
            <h1 className="text-3xl font-semibold">Messaging & Matches</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Separate inboxes for investor introductions and co-founder builders.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                title={
                  canExportConnections
                    ? "Download CSV of investor matches and co-founder connections"
                    : "Export is a Founder Pro feature"
                }
                disabled={!tierReady || exportBusy}
                onClick={() => void runExportCsv()}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                  canExportConnections
                    ? "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-300"
                    : "border-zinc-100 bg-zinc-50 text-zinc-400 hover:bg-zinc-100"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden />
                {exportBusy ? "Exporting…" : "Export CSV"}
              </button>
              {!tierReady ? <span className="text-xs text-zinc-400">Checking plan…</span> : null}
            </div>
            {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
          </header>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-zinc-200 bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setTab("investor")}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  tab === "investor"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <Briefcase className="h-4 w-4" aria-hidden />
                Investor Conversations
                {investorRows.length > 0 ? (
                  <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700">
                    {investorRows.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setTab("builder")}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  tab === "builder"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <Users className="h-4 w-4" aria-hidden />
                Builder Conversations
                {cofounderRows.length > 0 ? (
                  <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700">
                    {cofounderRows.length}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
            {totalThreads === 0 ? (
              <p className="text-sm text-zinc-500">No conversations yet. Investor matches and accepted co-founder requests appear here.</p>
            ) : tab === "investor" ? (
              investorRows.length === 0 ? (
                <p className="text-sm text-zinc-500">No investor conversations yet.</p>
              ) : (
                <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
                  <div className="space-y-2">
                    {investorRows.map((row) => {
                      const conn = row.connection;
                      const inv = row.investor;
                      const last = row.lastMessage;
                      const isActive = conn.id === activeInvestorConnectionId;
                      return (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => setActiveInvestorConnectionId(conn.id)}
                          className={`w-full rounded-2xl border px-3 py-3 text-left text-sm transition ${
                            isActive
                              ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold leading-snug text-zinc-900">
                                {inv?.full_name?.trim() || "Investor"}
                              </p>
                              {inv?.vc_firm_name?.trim() ? (
                                <p className="mt-0.5 text-xs text-zinc-600">{inv.vc_firm_name.trim()}</p>
                              ) : null}
                              {last ? (
                                <p className="mt-2 line-clamp-2 text-xs text-zinc-600">{last.body}</p>
                              ) : (
                                <p className="mt-2 text-xs italic text-zinc-400">No messages yet</p>
                              )}
                              {last ? (
                                <p className="mt-1 text-[11px] text-zinc-400">{formatPreviewTime(last.created_at)}</p>
                              ) : null}
                              <span className="mt-2 inline-flex rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-600">
                                {conn.status ?? "matched"}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-full bg-pitch-blue/15 px-2.5 py-1 text-[10px] font-semibold text-pitch-blue">
                              Investment Discussion
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {activeInvestorRow?.pitch ? (
                    <DealRoom
                      channelType="investor"
                      connectionId={activeInvestorRow.connection.id}
                      startupName={activeInvestorRow.pitch.startup_name ?? "Startup"}
                      videoUrl={activeInvestorRow.pitch.video_url}
                      theAsk={activeInvestorRow.pitch.the_ask ?? activeInvestorRow.pitch.funding_goal}
                      pitchDeckUrl={activeInvestorRow.pitch.pitch_deck_url}
                      calendlyUrl={activeInvestorRow.pitch.calendly_url}
                      investorCalendlyUrl={activeInvestorRow.investor?.calendly_url ?? null}
                      investorLinkedinUrl={activeInvestorRow.investor?.linkedin_url ?? null}
                      investorName={activeInvestorRow.investor?.full_name ?? null}
                      investorFirmName={activeInvestorRow.investor?.vc_firm_name ?? null}
                      threadVcUserId={activeInvestorRow.connection.vc_id}
                      threadFounderUserId={activeInvestorRow.pitch.founder_id}
                      viewerRole="founder"
                    />
                  ) : (
                    <p className="text-sm text-zinc-500">Select a conversation.</p>
                  )}
                </div>
              )
            ) : cofounderRows.length === 0 ? (
              <p className="text-sm text-zinc-500">No builder conversations yet.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
                <div className="space-y-2">
                  {cofounderRows.map((row) => {
                    const conn = row.connection;
                    const last = row.lastMessage;
                    const isActive = conn.id === activeBuilderConnectionId;
                    return (
                      <button
                        key={conn.id}
                        type="button"
                        onClick={() => setActiveBuilderConnectionId(conn.id)}
                        className={`w-full rounded-2xl border px-3 py-3 text-left text-sm transition ${
                          isActive
                            ? "border-emerald-500 bg-emerald-50/80 text-zinc-900"
                            : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold leading-snug text-zinc-900">{row.partnerName}</p>
                            <p className="mt-1 text-xs text-zinc-600">Pitch: {row.listingStartupName}</p>
                            {last ? (
                              <p className="mt-2 line-clamp-2 text-xs text-zinc-600">{last.body}</p>
                            ) : (
                              <p className="mt-2 text-xs italic text-zinc-400">No messages yet</p>
                            )}
                            {last ? (
                              <p className="mt-1 text-[11px] text-zinc-400">{formatPreviewTime(last.created_at)}</p>
                            ) : null}
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
                            Building Together
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeBuilderRow ? (
                  <DealRoom
                    channelType="cofounder"
                    connectionId={activeBuilderRow.connection.id}
                    startupName={activeBuilderRow.listingStartupName}
                    videoUrl={null}
                    theAsk={null}
                    cofounderContext={activeBuilderRow.cofounderContext}
                    viewerRole="founder"
                  />
                ) : (
                  <p className="text-sm text-zinc-500">Select a conversation.</p>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {exportGateModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-pro-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <h2 id="export-pro-title" className="text-lg font-semibold text-zinc-900">
              Export is a Founder Pro feature
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              Download a CSV of every investor match and co-founder connection — names, emails, startups, status, and
              dates — with Founder Pro.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href="/upgrade"
                className="inline-flex rounded-xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
              >
                Upgrade to Pro
              </Link>
              <button
                type="button"
                onClick={() => setExportGateModalOpen(false)}
                className="inline-flex rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
