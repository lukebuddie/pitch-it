"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import DealRoom from "@/components/DealRoom";
import Logo from "@/components/ui/Logo";
import { supabase } from "@/lib/supabase";

type Pitch = {
  id: string;
  startup_name?: string | null;
  funding_goal?: string | null;
  video_url?: string | null;
};

type FounderConnection = {
  id: string;
  pitch_id?: string | null;
  vc_id?: string | null;
  status?: string | null;
  created_at?: string | null;
};

type InvestorIdentity = {
  id: string;
  full_name?: string | null;
  vc_firm_name?: string | null;
};

type MessageRow = {
  id: string;
  connection_id: string;
  body: string;
  created_at: string;
};

export default function FounderMessagesPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pitches, setPitches] = useState<Pitch[]>([]);
  const [connections, setConnections] = useState<FounderConnection[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);
  const [investorById, setInvestorById] = useState<Record<string, InvestorIdentity>>({});
  const [lastMessageByConnection, setLastMessageByConnection] = useState<Record<string, MessageRow>>({});
  const [messageCountByConnection, setMessageCountByConnection] = useState<Record<string, number>>({});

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

      let list: Pitch[] = [];
      const { data: byFounder, error: errFounder } = await supabase
        .from("pitches")
        .select("id, startup_name, funding_goal, video_url")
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
          .select("id, startup_name, funding_goal, video_url")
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

      const pitchIds = list.map((p) => p.id);
      if (pitchIds.length === 0) {
        setConnections([]);
        setIsLoading(false);
        return;
      }

      const { data: connRows, error: connError } = await supabase
        .from("connections")
        .select("id, pitch_id, vc_id, status, created_at")
        .in("pitch_id", pitchIds)
        .order("created_at", { ascending: false });
      if (connError) {
        setError(connError.message);
        setIsLoading(false);
        return;
      }
      const rows = (connRows as FounderConnection[]) ?? [];
      setConnections(rows);
      setActiveConnectionId(rows[0]?.id ?? null);

      const vcIds = Array.from(new Set(rows.map((r) => r.vc_id).filter((v): v is string => Boolean(v))));
      if (vcIds.length > 0) {
        const { data: investorRows } = await supabase
          .from("investor_profiles")
          .select("id, full_name, vc_firm_name")
          .in("id", vcIds);
        const map: Record<string, InvestorIdentity> = {};
        for (const row of (investorRows as InvestorIdentity[] | null) ?? []) {
          if (row.id) map[row.id] = row;
        }
        setInvestorById(map);
      }

      const connectionIds = rows.map((r) => r.id);
      const { data: messageRows } = await supabase
        .from("messages")
        .select("id, connection_id, body, created_at")
        .in("connection_id", connectionIds)
        .order("created_at", { ascending: false })
        .limit(1000);
      const latestMap: Record<string, MessageRow> = {};
      const countMap: Record<string, number> = {};
      for (const row of (messageRows as MessageRow[] | null) ?? []) {
        countMap[row.connection_id] = (countMap[row.connection_id] ?? 0) + 1;
        if (!latestMap[row.connection_id]) latestMap[row.connection_id] = row;
      }
      setLastMessageByConnection(latestMap);
      setMessageCountByConnection(countMap);
      setIsLoading(false);
    };

    void load();
  }, [router]);

  const pitchById = useMemo(() => new Map(pitches.map((p) => [p.id, p])), [pitches]);
  const activeConnection = useMemo(
    () => connections.find((c) => c.id === activeConnectionId) ?? null,
    [connections, activeConnectionId]
  );
  const activeConnectionPitch = activeConnection?.pitch_id ? pitchById.get(activeConnection.pitch_id) ?? null : null;
  const activeInvestor = activeConnection?.vc_id ? investorById[activeConnection.vc_id] : null;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white">
        <FounderDashboardSidebar />
        <main className="flex min-h-screen items-center justify-center pl-64 text-zinc-500">Loading matches...</main>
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
            <p className="mt-1 text-sm text-zinc-500">Investor identity, firm, and latest communication in one place.</p>
            {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
          </header>

          <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
            {connections.length === 0 ? (
              <p className="text-sm text-zinc-500">No investor matches yet.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                <div className="space-y-2">
                  {connections.map((conn) => {
                    const investor = conn.vc_id ? investorById[conn.vc_id] : null;
                    const connPitch = conn.pitch_id ? pitchById.get(conn.pitch_id) ?? null : null;
                    const last = lastMessageByConnection[conn.id];
                    const count = messageCountByConnection[conn.id] ?? 0;
                    const isActive = conn.id === activeConnectionId;
                    return (
                      <button
                        key={conn.id}
                        type="button"
                        onClick={() => setActiveConnectionId(conn.id)}
                        className={`w-full rounded-2xl border px-3 py-2 text-left text-sm transition ${
                          isActive
                            ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900"
                            : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300"
                        }`}
                      >
                        <p className="font-semibold text-zinc-900">{investor?.full_name?.trim() || "Matched investor"}</p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {investor?.vc_firm_name?.trim() || "VC firm pending"} · {conn.status ?? "matched"}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {connPitch?.startup_name ?? "Your pitch"} · {count} messages
                          {last?.created_at ? ` · ${new Date(last.created_at).toLocaleDateString()}` : ""}
                        </p>
                        {last?.body ? <p className="mt-1 line-clamp-1 text-xs text-zinc-500">Last: {last.body}</p> : null}
                      </button>
                    );
                  })}
                </div>

                {activeConnection && activeConnectionPitch ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
                      Chatting with{" "}
                      <span className="font-semibold text-zinc-900">
                        {activeInvestor?.full_name?.trim() || "Matched investor"}
                      </span>
                      {activeInvestor?.vc_firm_name ? ` · ${activeInvestor.vc_firm_name}` : ""}
                    </div>
                    <DealRoom
                      connectionId={activeConnection.id}
                      startupName={activeConnectionPitch.startup_name ?? "Startup"}
                      videoUrl={activeConnectionPitch.video_url}
                      theAsk={activeConnectionPitch.funding_goal}
                      viewerRole="founder"
                    />
                  </div>
                ) : (
                  <p className="text-sm text-zinc-500">Select a matched connection to open chat.</p>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

