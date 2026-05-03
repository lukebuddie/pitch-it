"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import DealRoom from "@/components/DealRoom";
import { supabase } from "@/lib/supabase";

type Pitch = {
  id: string;
  founder_id?: string | null;
  startup_name?: string | null;
  founder_email?: string | null;
  funding_goal?: string | null;
  video_url?: string | null;
  calendly_url?: string | null;
  pitch_deck_url?: string | null;
  the_ask?: string | null;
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

export default function InvestorMessagesPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allPitches, setAllPitches] = useState<Pitch[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);
  const [openConversationId, setOpenConversationId] = useState<string | null>(null);
  const [lastMessageByConnection, setLastMessageByConnection] = useState<Record<string, MessageSummary>>({});
  const [messageCountByConnection, setMessageCountByConnection] = useState<Record<string, number>>({});

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError(null);

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = "/investor/login";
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
        connections?: Connection[];
        pitches?: Pitch[];
        messageCounts?: Record<string, number>;
        lastMessageByConnection?: Record<string, MessageSummary>;
      };

      if (!res.ok) {
        setError(payload.error ?? "Could not load messages.");
        setIsLoading(false);
        return;
      }

      if (payload.isVerified === false) {
        window.location.href = "/investor/pending";
        return;
      }

      const rows = (payload.connections as Connection[]) ?? [];
      setAllPitches((payload.pitches as Pitch[]) ?? []);
      setConnections(rows);
      setActiveConnectionId(rows[0]?.id ?? null);
      setOpenConversationId(null);
      setMessageCountByConnection(payload.messageCounts ?? {});
      const latest = payload.lastMessageByConnection ?? {};
      setLastMessageByConnection(latest as Record<string, MessageSummary>);
      setIsLoading(false);
    };

    void load();
  }, []);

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

  if (isLoading) {
    return <main className="flex min-h-screen items-center justify-center bg-white text-zinc-500">Loading messages...</main>;
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-zinc-900">
      <section className="mx-auto w-full max-w-7xl space-y-4">
        <div>
          <h1 className="text-3xl font-semibold">Messages</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Checkmark in Feed creates a match, then appears here as a conversation channel.
          </p>
          {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
        </div>

        {connections.length === 0 ? (
          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
            <p className="text-sm text-zinc-500">No matches yet. Go to Feed and hit checkmark to match.</p>
            <Link
              href="/feed"
              className="mt-3 inline-flex rounded-2xl bg-pitch-blue px-3 py-2 text-xs font-semibold text-white"
            >
              Open Feed
            </Link>
          </div>
        ) : (
          <div className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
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
                    className={`min-w-[250px] rounded-2xl border px-3 py-2 text-left text-sm transition ${
                      active
                        ? "border-pitch-blue bg-pitch-blue/10 text-zinc-900 shadow-sm"
                        : "border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300"
                    }`}
                  >
                    <p className="text-base font-semibold text-zinc-900">{connPitch?.startup_name ?? "Matched startup"}</p>
                    <p className="mt-1 text-xs font-medium text-zinc-600">{connPitch?.founder_email?.trim() || "Founder email pending"}</p>
                    <p className="mt-1 text-xs font-medium text-zinc-600">
                      {count} messages
                      {last?.created_at ? ` · ${new Date(last.created_at).toLocaleDateString()}` : ""}
                    </p>
                    {last?.body ? (
                      <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-zinc-800">
                        {last.sender_role === "founder"
                          ? `*new message from ${connPitch?.startup_name ?? "founder"}: `
                          : "Last: "}
                        {last.body}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {activeConnection && activeConnectionPitch ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 shadow-sm">
                  <span className="font-medium text-zinc-600">Channel:</span>{" "}
                  <Link href="/investor/portfolio" className="font-semibold text-zinc-900 underline underline-offset-2">
                    {activeConnectionPitch.startup_name ?? "Startup"}
                  </Link>
                  {activeConnectionPitch.founder_email ? ` · ${activeConnectionPitch.founder_email}` : ""}
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-white p-3 text-sm font-medium leading-relaxed text-zinc-900">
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
                <button
                  type="button"
                  onClick={() =>
                    setOpenConversationId((prev) => (prev === activeConnection.id ? null : activeConnection.id))
                  }
                  className="rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:border-zinc-300"
                >
                  {openConversationId === activeConnection.id ? "Hide Conversation" : "Open Conversation"}
                </button>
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
    </main>
  );
}

