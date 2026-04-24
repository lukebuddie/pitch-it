"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { FolderOpen, Loader2, Phone, Send, Share2 } from "lucide-react";

export type DealRoomMessage = {
  id: string;
  connection_id: string;
  sender_id: string | null;
  sender_role: "investor" | "founder";
  body: string;
  created_at: string;
};

export type DealRoomProps = {
  /** Row id from `public.connections` — required to load and send messages. */
  connectionId: string;
  startupName: string;
  videoUrl?: string | null;
  theAsk?: string | null;
  /** Who is viewing the room — controls quick actions (investor-only). */
  viewerRole: "investor" | "founder";
  className?: string;
};

const QUICK_ACTIONS = [
  { id: "data_room", label: "Request Data Room", icon: FolderOpen, body: "Quick action: Request Data Room access." },
  { id: "schedule", label: "Schedule Call", icon: Phone, body: "Quick action: Schedule a call." },
  { id: "partner", label: "Share with Partner", icon: Share2, body: "Quick action: Share this deal with a partner." },
] as const;

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function DealRoom({
  connectionId,
  startupName,
  videoUrl,
  theAsk,
  viewerRole,
  className = "",
}: DealRoomProps) {
  const [messages, setMessages] = useState<DealRoomMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const loadMessages = useCallback(async () => {
    setError(null);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      setError("Sign in to use the deal room.");
      setIsLoading(false);
      return;
    }

    const res = await fetch(`/api/deal-room/messages?connectionId=${encodeURIComponent(connectionId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = (await res.json()) as { messages?: DealRoomMessage[]; error?: string };
    if (!res.ok) {
      setError(payload.error ?? "Could not load messages.");
      setIsLoading(false);
      return;
    }
    setMessages(payload.messages ?? []);
    setIsLoading(false);
  }, [connectionId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    const channel = supabase
      .channel(`deal-room:${connectionId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `connection_id=eq.${connectionId}`,
        },
        (payload) => {
          const row = payload.new as DealRoomMessage;
          if (row?.id) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === row.id)) return prev;
              return [...prev, row].sort(
                (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
              );
            });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [connectionId]);

  const sendText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      setError("Session expired. Sign in again.");
      return;
    }

    setIsSending(true);
    setError(null);
    try {
      const res = await fetch("/api/deal-room/messages", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ connectionId, body: trimmed }),
      });
      const payload = (await res.json()) as { message?: DealRoomMessage; error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Send failed.");
      }
      if (payload.message) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message!.id)) return prev;
          return [...prev, payload.message!];
        });
      } else {
        await loadMessages();
      }
      setInput("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setIsSending(false);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await sendText(input);
  };

  const askPreview = useMemo(() => {
    const raw = theAsk?.trim();
    if (!raw) return "—";
    return raw.length > 160 ? `${raw.slice(0, 157)}…` : raw;
  }, [theAsk]);

  return (
    <div
      className={`flex h-full min-h-[420px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white ${className}`}
    >
      {/* Context header */}
      <header className="shrink-0 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div className="flex gap-3">
          <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-white border border-zinc-200">
            {videoUrl ? (
              <video
                src={videoUrl}
                className="h-full w-full object-cover"
                muted
                playsInline
                preload="metadata"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-[10px] text-zinc-600">No video</div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-zinc-900">{startupName}</h2>
            <p className="mt-1 text-[11px] leading-snug text-zinc-500">
              <span className="font-medium text-zinc-500">The Ask · </span>
              {askPreview}
            </p>
          </div>
        </div>
      </header>

      {/* Smart actions */}
      {viewerRole === "investor" ? (
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                disabled={isSending}
                onClick={() => void sendText(action.body)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-800 shadow-sm transition hover:border-pitch-blue/40 hover:bg-pitch-blue/5 disabled:opacity-50"
              >
                <Icon className="h-3.5 w-3.5 text-pitch-blue" />
                {action.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Messages */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-zinc-50/80 px-4 py-4">
        {isLoading ? (
          <div className="flex justify-center py-8 text-sm text-zinc-600">
            <Loader2 className="h-5 w-5 animate-spin text-pitch-blue" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-sm font-medium text-zinc-600">No messages yet. Send the first message below.</p>
        ) : (
          messages.map((m) => {
            const mine =
              viewerRole === "investor" ? m.sender_role === "investor" : m.sender_role === "founder";
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className="max-w-[85%] rounded-2xl bg-pitch-blue px-3.5 py-2.5 text-sm font-medium leading-relaxed text-white shadow-sm">
                  <p className="whitespace-pre-wrap break-words text-white">{m.body}</p>
                  <p className="mt-1.5 text-[10px] font-semibold text-white/95">
                    {m.sender_role === "investor" ? "Investor" : "Founder"} · {formatTime(m.created_at)}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {error ? <p className="shrink-0 px-4 pb-1 text-xs font-medium text-rose-600">{error}</p> : null}

      <form onSubmit={onSubmit} className="shrink-0 border-t border-zinc-200 bg-white p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Write a message…"
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-pitch-blue/30"
            disabled={isSending}
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            className="flex shrink-0 items-center justify-center rounded-2xl bg-pitch-blue px-4 py-2 font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
            aria-label="Send"
          >
            {isSending ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <Send className="h-4 w-4 text-white" />}
          </button>
        </div>
      </form>
    </div>
  );
}
