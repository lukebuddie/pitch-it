"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { normalizeCalendlyUrl } from "@/lib/calendly";
import { effectiveSenderRoleForInvestorThread } from "@/lib/dealRoom/normalizeSenderRole";
import {
  Briefcase,
  CalendarClock,
  FolderOpen,
  GitBranch,
  Layers,
  Loader2,
  Phone,
  Send,
  Users,
} from "lucide-react";

export type DealRoomMessage = {
  id: string;
  connection_id: string;
  sender_id: string | null;
  sender_role: "investor" | "founder";
  body: string;
  created_at: string;
  read_at?: string | null;
};

export type CofounderDealContext = {
  listingStartupName: string;
  yourOneLiner: string | null;
  theirOneLiner: string | null;
  yourSkillSeeking: string | null;
  theirSkillSeeking: string | null;
  yourStage: string | null;
  theirStage: string | null;
};

export type DealRoomProps = {
  connectionId: string;
  startupName: string;
  videoUrl?: string | null;
  theAsk?: string | null;
  viewerRole: "investor" | "founder";
  channelType?: "investor" | "cofounder";
  cofounderContext?: CofounderDealContext;
  pitchDeckUrl?: string | null;
  /** Founder's Calendly on the pitch (used when the viewer is the investor). */
  calendlyUrl?: string | null;
  /** Investor's Calendly from `investor_profiles` (used when the viewer is the founder). */
  investorCalendlyUrl?: string | null;
  investorLinkedinUrl?: string | null;
  /** When the viewer is the founder, show this investor in the channel header and on their messages. */
  investorName?: string | null;
  investorFirmName?: string | null;
  /** VC auth user id on this connection — fixes labels when `sender_role` in DB is wrong. */
  threadVcUserId?: string | null;
  /** Pitch founder auth user id — paired with `threadVcUserId` for role normalization. */
  threadFounderUserId?: string | null;
  /** Investor portal: label for the founder's messages (e.g. first name from email). */
  founderThreadLabel?: string | null;
  className?: string;
};

type LucideIcon = typeof Phone;

const COFOUNDER_QUICK_ACTIONS = [
  { id: "github", label: "Share GitHub", icon: GitBranch, body: "Quick action: Share my GitHub profile." },
  { id: "sync", label: "Schedule Sync", icon: CalendarClock, body: "Quick action: Schedule a sync." },
  { id: "figma", label: "Share Figma", icon: Layers, body: "Quick action: Share Figma files." },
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

function stageLabel(raw: string | null | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  return s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatReadAt(iso: string) {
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

type PortfolioPayload = {
  investorName?: string;
  firmName?: string | null;
  linkedinUrl?: string | null;
  calendlyUrl?: string | null;
  portfolioText?: string | null;
  portfolioSource?: string | null;
  hint?: string | null;
};

export default function DealRoom({
  connectionId,
  startupName,
  videoUrl,
  theAsk,
  viewerRole,
  channelType = "investor",
  cofounderContext,
  pitchDeckUrl,
  calendlyUrl,
  investorCalendlyUrl,
  investorLinkedinUrl,
  investorName,
  investorFirmName,
  threadVcUserId,
  threadFounderUserId,
  founderThreadLabel,
  className = "",
}: DealRoomProps) {
  const [messages, setMessages] = useState<DealRoomMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewerUserId, setViewerUserId] = useState<string | null>(null);
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(false);
  const markedReadForConnectionRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioData, setPortfolioData] = useState<PortfolioPayload | null>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const applyThreadSenderRole = useCallback(
    (m: DealRoomMessage): DealRoomMessage => {
      if (channelType !== "investor") return m;
      const vc = threadVcUserId?.trim() || null;
      const fd = threadFounderUserId?.trim() || null;
      if (!vc && !fd) return m;
      return {
        ...m,
        sender_role: effectiveSenderRoleForInvestorThread(m, vc, fd),
      };
    },
    [channelType, threadVcUserId, threadFounderUserId]
  );

  const loadMessages = useCallback(async () => {
    setError(null);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    setViewerUserId(session?.user?.id ?? null);
    if (!token) {
      setError("Sign in to use the deal room.");
      setIsLoading(false);
      return;
    }

    if (channelType === "cofounder") {
      const res = await fetch(
        `/api/founder/cofounder-messages?connectionId=${encodeURIComponent(connectionId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const payload = (await res.json()) as {
        messages?: Array<{
          id: string;
          connection_id: string;
          sender_id: string | null;
          content: string;
          created_at: string;
          read_at?: string | null;
        }>;
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Could not load messages.");
        setIsLoading(false);
        return;
      }
      const normalized: DealRoomMessage[] = (payload.messages ?? []).map((m) => ({
        id: m.id,
        connection_id: m.connection_id,
        sender_id: m.sender_id,
        sender_role: "founder",
        body: m.content,
        created_at: m.created_at,
        read_at: m.read_at ?? null,
      }));
      setMessages(normalized);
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
    const raw = payload.messages ?? [];
    setMessages(
      raw.map((m) =>
        applyThreadSenderRole({
          ...m,
          sender_role: m.sender_role === "founder" ? "founder" : "investor",
          read_at: m.read_at ?? null,
        })
      )
    );
    setIsLoading(false);
  }, [connectionId, channelType, applyThreadSenderRole]);

  const loadInvestorPortfolio = useCallback(async () => {
    setPortfolioLoading(true);
    setPortfolioData(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;
      const res = await fetch(
        `/api/deal-room/investor-portfolio?connectionId=${encodeURIComponent(connectionId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = (await res.json()) as PortfolioPayload & { error?: string };
      if (!res.ok) {
        setPortfolioData({ hint: data.error ?? "Could not load investor context." });
        return;
      }
      setPortfolioData(data);
    } finally {
      setPortfolioLoading(false);
    }
  }, [connectionId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token || cancelled) return;
      const res = await fetch("/api/founder/me-tier", { headers: { Authorization: `Bearer ${token}` } });
      const payload = (await res.json()) as { readReceipts?: boolean };
      if (!cancelled) setReadReceiptsEnabled(Boolean(payload.readReceipts));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    markedReadForConnectionRef.current = null;
  }, [connectionId, channelType]);

  useEffect(() => {
    if (isLoading) return;
    if (markedReadForConnectionRef.current === connectionId) return;
    markedReadForConnectionRef.current = connectionId;

    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return;
      await fetch("/api/deal-room/mark-read", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          connectionId,
          channel: channelType === "cofounder" ? "cofounder" : "investor",
        }),
      });
      await loadMessages();
    })();
  }, [isLoading, connectionId, channelType, loadMessages]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (channelType !== "investor") return;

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
          const row = payload.new as Record<string, unknown>;
          if (!row?.id) return;
          const dm: DealRoomMessage = applyThreadSenderRole({
            id: String(row.id),
            connection_id: String(row.connection_id ?? connectionId),
            sender_id: (row.sender_id as string | null) ?? null,
            sender_role: row.sender_role === "founder" ? "founder" : "investor",
            body: String(row.body ?? ""),
            created_at: String(row.created_at ?? new Date().toISOString()),
            read_at: row.read_at != null ? String(row.read_at) : null,
          });
          setMessages((prev) => {
            if (prev.some((m) => m.id === dm.id)) return prev;
            return [...prev, dm].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
          });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [connectionId, channelType, applyThreadSenderRole]);

  const openScheduleUrl = useCallback(() => {
    const raw = viewerRole === "founder" ? investorCalendlyUrl : calendlyUrl;
    const normalized = raw?.trim() ? normalizeCalendlyUrl(raw) : null;
    if (!normalized) {
      setError(
        viewerRole === "founder"
          ? "This investor has not added a Calendly link to their profile yet."
          : "The founder has not added Calendly on this pitch yet."
      );
      return;
    }
    window.open(normalized, "_blank", "noopener,noreferrer");
  }, [viewerRole, investorCalendlyUrl, calendlyUrl]);

  const openPitchDeck = useCallback(() => {
    const u = pitchDeckUrl?.trim();
    if (!u) {
      setError("No pitch deck link on file.");
      return;
    }
    window.open(u, "_blank", "noopener,noreferrer");
  }, [pitchDeckUrl]);

  const openInvestorDataRoom = useCallback(() => {
    setPortfolioOpen(true);
    void loadInvestorPortfolio();
  }, [loadInvestorPortfolio]);

  const investorChannelQuickActions = useMemo(() => {
    if (channelType !== "investor") return [];
    if (viewerRole === "founder") {
      return [
        { id: "data_room" as const, label: "Investor data room", icon: FolderOpen },
        { id: "schedule" as const, label: "Schedule call", icon: Phone },
      ];
    }
    return [
      { id: "schedule" as const, label: "Schedule with founder", icon: Phone },
      { id: "open_deck" as const, label: "Open pitch deck", icon: FolderOpen },
    ];
  }, [channelType, viewerRole]);

  const onInvestorQuickAction = (id: "data_room" | "schedule" | "open_deck") => {
    setError(null);
    if (id === "schedule") {
      openScheduleUrl();
      return;
    }
    if (id === "data_room") {
      openInvestorDataRoom();
      return;
    }
    if (id === "open_deck") {
      openPitchDeck();
    }
  };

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
      if (channelType === "cofounder") {
        const res = await fetch("/api/founder/cofounder-messages", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ connectionId, content: trimmed }),
        });
        const payload = (await res.json()) as {
          message?: {
            id: string;
            connection_id: string;
            sender_id: string | null;
            content: string;
            created_at: string;
            read_at?: string | null;
          };
          error?: string;
        };
        if (!res.ok) {
          throw new Error(payload.error ?? "Send failed.");
        }
        if (payload.message) {
          const row: DealRoomMessage = {
            id: payload.message.id,
            connection_id: payload.message.connection_id,
            sender_id: payload.message.sender_id,
            sender_role: "founder",
            body: payload.message.content,
            created_at: payload.message.created_at,
            read_at: payload.message.read_at ?? null,
          };
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [...prev, row];
          });
        } else {
          await loadMessages();
        }
      } else {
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
          const msg = payload.message;
          const normalized = applyThreadSenderRole({
            ...msg,
            sender_role: msg.sender_role === "founder" ? "founder" : "investor",
            read_at: msg.read_at ?? null,
          });
          setMessages((prev) => {
            if (prev.some((m) => m.id === normalized.id)) return prev;
            return [...prev, normalized];
          });
        } else {
          await loadMessages();
        }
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

  const cofounderQuickActions = COFOUNDER_QUICK_ACTIONS;

  const ctx = cofounderContext;

  const messageMine = (m: DealRoomMessage) => {
    if (channelType === "cofounder") {
      return Boolean(viewerUserId && m.sender_id === viewerUserId);
    }
    /** Prefer auth id over `sender_role` so UI stays correct if role was stored wrong. */
    if (viewerUserId && m.sender_id) {
      return m.sender_id === viewerUserId;
    }
    const vc = threadVcUserId?.trim() || null;
    const fd = threadFounderUserId?.trim() || null;
    if (channelType === "investor" && (vc || fd)) {
      const role = effectiveSenderRoleForInvestorThread(m, vc, fd);
      return viewerRole === "investor" ? role === "investor" : role === "founder";
    }
    return viewerRole === "investor" ? m.sender_role === "investor" : m.sender_role === "founder";
  };

  const investorDisplayName = investorName?.trim() || null;
  const investorDisplayFirm = investorFirmName?.trim() || null;

  const messageEffectiveRole = (m: DealRoomMessage): "founder" | "investor" => {
    if (channelType !== "investor") return m.sender_role;
    const vc = threadVcUserId?.trim() || null;
    const fd = threadFounderUserId?.trim() || null;
    if (!vc && !fd) return m.sender_role;
    return effectiveSenderRoleForInvestorThread(m, vc, fd);
  };

  const messageLabel = (m: DealRoomMessage) => {
    if (channelType === "cofounder") {
      return messageMine(m) ? "You" : "Co-founder";
    }
    if (messageMine(m)) return "You";
    const role = messageEffectiveRole(m);
    if (role === "investor") {
      return viewerRole === "founder" ? (investorDisplayName ?? "Investor") : "Investor";
    }
    return viewerRole === "investor" ? (founderThreadLabel?.trim() || "Founder") : "Founder";
  };

  const showInvestorIdentityHeader =
    channelType === "investor" && viewerRole === "founder" && (investorDisplayName || investorDisplayFirm);

  const channelTitle =
    channelType === "cofounder" ? (
      <>
        <Users className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
        <span>Builder Conversation</span>
      </>
    ) : (
      <>
        <Briefcase className="h-4 w-4 shrink-0 text-pitch-blue" aria-hidden />
        <span>Investment Discussion</span>
      </>
    );

  const founderCalendly = calendlyUrl?.trim() ? normalizeCalendlyUrl(calendlyUrl) : null;
  const investorCal = investorCalendlyUrl?.trim() ? normalizeCalendlyUrl(investorCalendlyUrl) : null;

  return (
    <div
      className={`flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:flex-row ${className}`}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col border-zinc-200 lg:border-r">
        <header className="flex shrink-0 items-start gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
          {showInvestorIdentityHeader ? (
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-pitch-blue" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-zinc-900">
                  {investorDisplayName ?? "Investor"}
                </p>
                {investorDisplayFirm ? (
                  <p className="mt-0.5 truncate text-xs font-medium text-zinc-600">{investorDisplayFirm}</p>
                ) : null}
                <p className="mt-1 truncate text-[11px] font-medium text-zinc-500">
                  Investment discussion · {startupName}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-zinc-900">
                {channelTitle}
              </div>
              <span className="shrink-0 truncate text-xs font-medium text-zinc-500">· {startupName}</span>
            </>
          )}
        </header>

        <div className="flex shrink-0 flex-wrap gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2">
          {channelType === "cofounder"
            ? cofounderQuickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    type="button"
                    disabled={isSending}
                    onClick={() => void sendText(action.body)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/80 disabled:opacity-50"
                  >
                    <Icon className="h-3.5 w-3.5 text-emerald-600" />
                    {action.label}
                  </button>
                );
              })
            : investorChannelQuickActions.map((action) => {
                const Icon = action.icon as LucideIcon;
                return (
                  <button
                    key={action.id}
                    type="button"
                    disabled={isSending}
                    onClick={() => onInvestorQuickAction(action.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-800 shadow-sm transition hover:border-pitch-blue/40 hover:bg-pitch-blue/5 disabled:opacity-50"
                  >
                    <Icon className="h-3.5 w-3.5 text-pitch-blue" />
                    {action.label}
                  </button>
                );
              })}
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-zinc-50/80 px-4 py-4">
          {isLoading ? (
            <div className="flex justify-center py-8 text-sm text-zinc-600">
              <Loader2 className="h-5 w-5 animate-spin text-pitch-blue" />
            </div>
          ) : messages.length === 0 ? (
            <p className="py-6 text-center text-sm font-medium text-zinc-600">
              No messages yet. Send the first message below.
            </p>
          ) : (
            messages.map((m) => {
              const mine = messageMine(m);
              const showRead =
                readReceiptsEnabled && mine && m.read_at && viewerUserId && m.sender_id === viewerUserId;
              return (
                <div key={m.id} className={`flex flex-col gap-0.5 ${mine ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm font-medium leading-relaxed shadow-sm ${
                      mine
                        ? "bg-pitch-blue text-white"
                        : channelType === "cofounder"
                          ? "border border-zinc-200 bg-white text-zinc-900"
                          : "border border-zinc-200 bg-white text-zinc-900"
                    }`}
                  >
                    <p
                      className={`whitespace-pre-wrap break-words ${mine && channelType === "investor" ? "text-white" : mine ? "text-white" : "text-zinc-900"}`}
                    >
                      {m.body}
                    </p>
                    <p
                      className={`mt-1.5 text-[10px] font-semibold ${
                        mine ? "text-white/95" : "text-zinc-500"
                      }`}
                    >
                      {messageLabel(m)} · {formatTime(m.created_at)}
                    </p>
                  </div>
                  {showRead ? (
                    <p className="max-w-[85%] text-[10px] text-zinc-400">
                      Read {formatReadAt(m.read_at!)}
                    </p>
                  ) : null}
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

      <aside className="w-full shrink-0 border-t border-zinc-200 bg-zinc-50 lg:w-80 lg:border-t-0 lg:border-l lg:border-zinc-200">
        {channelType === "investor" ? (
          <div className="space-y-4 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Deal context</h3>
            <div>
              <p className="text-[11px] font-semibold uppercase text-zinc-500">The Ask</p>
              <p className="mt-1 text-sm leading-snug text-zinc-800">{askPreview}</p>
            </div>
            {pitchDeckUrl?.trim() ? (
              <a
                href={pitchDeckUrl.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full justify-center rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-pitch-blue shadow-sm transition hover:bg-zinc-50"
              >
                Open pitch deck
              </a>
            ) : (
              <p className="text-xs text-zinc-500">No pitch deck link on file.</p>
            )}

            {viewerRole === "founder" ? (
              <>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-zinc-500">Book with investor</p>
                  {investorCal ? (
                    <a
                      href={investorCal}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex w-full justify-center rounded-xl bg-pitch-blue px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
                    >
                      Investor Calendly
                    </a>
                  ) : (
                    <p className="mt-1 text-xs text-zinc-500">Investor has not added Calendly to their profile.</p>
                  )}
                </div>
                {investorLinkedinUrl?.trim() ? (
                  <a
                    href={
                      investorLinkedinUrl.trim().startsWith("http")
                        ? investorLinkedinUrl.trim()
                        : `https://${investorLinkedinUrl.trim()}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full justify-center rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 shadow-sm transition hover:bg-zinc-100"
                  >
                    Investor LinkedIn
                  </a>
                ) : null}
              </>
            ) : (
              <div>
                <p className="text-[11px] font-semibold uppercase text-zinc-500">Book with founder</p>
                {founderCalendly ? (
                  <a
                    href={founderCalendly}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex w-full justify-center rounded-xl bg-pitch-blue px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
                  >
                    Founder Calendly
                  </a>
                ) : (
                  <p className="mt-1 text-xs text-zinc-500">Founder has not added Calendly on this pitch.</p>
                )}
              </div>
            )}

            <div>
              <p className="text-[11px] font-semibold uppercase text-zinc-500">Pitch video</p>
              <div className="mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white">
                {videoUrl ? (
                  <video src={videoUrl} className="aspect-video w-full object-cover" muted playsInline controls preload="metadata" />
                ) : (
                  <div className="flex aspect-video items-center justify-center text-xs text-zinc-500">No video</div>
                )}
              </div>
            </div>
          </div>
        ) : ctx ? (
          <div className="space-y-4 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Builder context</h3>
            <p className="text-sm font-semibold text-zinc-900">{ctx.listingStartupName}</p>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-[11px] font-semibold text-zinc-500">Your one-liner</p>
                <p className="mt-0.5 leading-snug text-zinc-800">{ctx.yourOneLiner?.trim() || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-zinc-500">Their one-liner</p>
                <p className="mt-0.5 leading-snug text-zinc-800">{ctx.theirOneLiner?.trim() || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-emerald-800">You bring</p>
                <p className="mt-0.5 leading-snug text-zinc-800">{ctx.yourSkillSeeking?.trim() || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-emerald-800">They bring</p>
                <p className="mt-0.5 leading-snug text-zinc-800">{ctx.theirSkillSeeking?.trim() || "—"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {stageLabel(ctx.yourStage) ? (
                  <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-800">
                    You: {stageLabel(ctx.yourStage)}
                  </span>
                ) : null}
                {stageLabel(ctx.theirStage) ? (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                    Them: {stageLabel(ctx.theirStage)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 text-sm text-zinc-500">Loading builder context…</div>
        )}
      </aside>

      {portfolioOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="investor-data-room-title"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
              <h2 id="investor-data-room-title" className="text-sm font-semibold text-zinc-900">
                Investor data room
              </h2>
              <button
                type="button"
                onClick={() => setPortfolioOpen(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-zinc-500 hover:bg-zinc-100"
              >
                Close
              </button>
            </div>
            <div className="max-h-[calc(85vh-3.5rem)] overflow-y-auto px-4 py-3 text-sm text-zinc-800">
              {portfolioLoading ? (
                <div className="flex justify-center py-8 text-zinc-500">
                  <Loader2 className="h-6 w-6 animate-spin text-pitch-blue" />
                </div>
              ) : portfolioData ? (
                <div className="space-y-3">
                  <p className="font-semibold text-zinc-900">
                    {portfolioData.investorName ?? "Investor"}
                    {portfolioData.firmName ? (
                      <span className="block text-xs font-normal text-zinc-600">{portfolioData.firmName}</span>
                    ) : null}
                  </p>
                  {portfolioData.hint ? <p className="text-xs text-amber-800">{portfolioData.hint}</p> : null}
                  {portfolioData.portfolioSource ? (
                    <p className="text-[11px] text-zinc-500">
                      Source:{" "}
                      <a href={portfolioData.portfolioSource} className="text-pitch-blue underline" target="_blank" rel="noreferrer">
                        {portfolioData.portfolioSource}
                      </a>
                    </p>
                  ) : null}
                  {portfolioData.portfolioText ? (
                    <pre className="whitespace-pre-wrap break-words rounded-lg border border-zinc-100 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-800">
                      {portfolioData.portfolioText}
                    </pre>
                  ) : (
                    <p className="text-xs text-zinc-600">
                      No auto-generated portfolio text yet. Use LinkedIn or firm links from the deal context panel when
                      available.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {portfolioData.linkedinUrl?.trim() ? (
                      <a
                        href={
                          portfolioData.linkedinUrl.trim().startsWith("http")
                            ? portfolioData.linkedinUrl.trim()
                            : `https://${portfolioData.linkedinUrl.trim()}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                      >
                        LinkedIn
                      </a>
                    ) : null}
                    {portfolioData.calendlyUrl?.trim() && normalizeCalendlyUrl(portfolioData.calendlyUrl) ? (
                      <a
                        href={normalizeCalendlyUrl(portfolioData.calendlyUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex rounded-lg bg-pitch-blue px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                      >
                        Calendly
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-zinc-500">Nothing to show.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
