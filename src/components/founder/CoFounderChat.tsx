"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Send } from "lucide-react";

export type CoFounderChatMessage = {
  id: string;
  connection_id: string;
  sender_id: string | null;
  content: string;
  created_at: string;
};

type Props = {
  connectionId: string;
};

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

export default function CoFounderChat({ connectionId }: Props) {
  const [messages, setMessages] = useState<CoFounderChatMessage[]>([]);
  const [startupName, setStartupName] = useState("Startup");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [theAsk, setTheAsk] = useState<string | null>(null);
  const [viewerUserId, setViewerUserId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const loadThread = useCallback(async () => {
    setError(null);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    const uid = session?.user?.id ?? null;
    setViewerUserId(uid);
    if (!token) {
      setError("Sign in to open this chat.");
      setIsLoading(false);
      return;
    }

    const res = await fetch(
      `/api/founder/cofounder-messages?connectionId=${encodeURIComponent(connectionId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const payload = (await res.json()) as {
      messages?: CoFounderChatMessage[];
      startupName?: string;
      videoUrl?: string | null;
      theAsk?: string | null;
      error?: string;
    };
    if (!res.ok) {
      setError(payload.error ?? "Could not load messages.");
      setIsLoading(false);
      return;
    }
    setMessages(payload.messages ?? []);
    if (payload.startupName) setStartupName(payload.startupName);
    setVideoUrl(payload.videoUrl ?? null);
    setTheAsk(payload.theAsk ?? null);
    setIsLoading(false);
  }, [connectionId]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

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
      const res = await fetch("/api/founder/cofounder-messages", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ connectionId, content: trimmed }),
      });
      const payload = (await res.json()) as { message?: CoFounderChatMessage; error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Send failed.");
      }
      if (payload.message) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message!.id)) return prev;
          return [...prev, payload.message!];
        });
      } else {
        await loadThread();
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

  const askPreview = theAsk?.trim()
    ? theAsk.trim().length > 160
      ? `${theAsk.trim().slice(0, 157)}…`
      : theAsk.trim()
    : "—";

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white">
      <header className="shrink-0 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div className="flex gap-3">
          <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
            {videoUrl ? (
              <video src={videoUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" />
            ) : (
              <div className="flex h-full items-center justify-center text-[10px] text-zinc-600">No video</div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-zinc-900">{startupName}</h2>
            <p className="mt-1 text-[11px] leading-snug text-zinc-500">
              <span className="font-medium text-zinc-500">Co-founder chat · </span>
              {askPreview}
            </p>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-zinc-50/80 px-4 py-4">
        {isLoading ? (
          <div className="flex justify-center py-8 text-sm text-zinc-600">
            <Loader2 className="h-5 w-5 animate-spin text-pitch-blue" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-sm font-medium text-zinc-600">No messages yet.</p>
        ) : (
          messages.map((m) => {
            const mine = Boolean(viewerUserId && m.sender_id === viewerUserId);
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm font-medium leading-relaxed shadow-sm ${
                    mine ? "bg-pitch-blue text-white" : "border border-zinc-200 bg-white text-zinc-900"
                  }`}
                >
                  <p className={`whitespace-pre-wrap break-words ${mine ? "text-white" : ""}`}>{m.content}</p>
                  <p className={`mt-1.5 text-[10px] font-semibold ${mine ? "text-white/95" : "text-zinc-500"}`}>
                    {mine ? "You" : "Co-founder"} · {formatTime(m.created_at)}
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
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin text-white" />
            ) : (
              <Send className="h-4 w-4 text-white" />
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
