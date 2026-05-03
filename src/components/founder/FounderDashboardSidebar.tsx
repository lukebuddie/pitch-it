"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  Compass,
  FileSearch,
  Gauge,
  Heart,
  LogOut,
  MessageCircle,
  Sparkles,
  Users,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import Logo from "@/components/ui/Logo";

const NAV = [
  { href: "/founder/explore", label: "Explore Ideas", icon: Compass },
  { href: "/dashboard", label: "My Pitch Analytics", icon: Gauge },
  { href: "/founder/messages", label: "Messaging & Matches", icon: MessageCircle },
  { href: "/founder/term-sheet", label: "Term Sheet Analyzer", icon: FileSearch },
] as const;

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  created_at: string;
  pitch_id: string | null;
};

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 45) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function notificationHref(row: Pick<NotificationRow, "type" | "pitch_id">): string {
  switch (row.type) {
    case "vc_match":
      return "/founder/messages";
    case "new_believer":
    case "co_founder_request":
    case "co_founder_accepted":
    default:
      return "/dashboard";
  }
}

function NotificationIcon({ type }: { type: string }) {
  const cls = "h-4 w-4 shrink-0 text-zinc-500";
  if (type === "new_believer") return <Heart className={cls} aria-hidden />;
  if (type === "vc_match") return <Building2 className={cls} aria-hidden />;
  return <Users className={cls} aria-hidden />;
}

export default function FounderDashboardSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [showProUpgrade, setShowProUpgrade] = useState(false);
  const panelOpenRef = useRef(false);
  panelOpenRef.current = panelOpen;

  const fetchUnreadCount = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }
    const { count, error } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("recipient_user_id", user.id)
      .eq("read", false);

    if (!error && typeof count === "number") {
      setUnreadCount(count);
    }
  }, []);

  const fetchRecentList = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id) {
      setNotifications([]);
      return;
    }
    const { data, error } = await supabase
      .from("notifications")
      .select("id, type, title, body, read, created_at, pitch_id")
      .eq("recipient_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (!error && data) {
      setNotifications(data as NotificationRow[]);
    }
  }, []);

  useEffect(() => {
    void fetchUnreadCount();
    const interval = setInterval(() => {
      void fetchUnreadCount();
      if (panelOpenRef.current) void fetchRecentList();
    }, 60_000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount, fetchRecentList]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.id || cancelled) {
        if (!cancelled) setShowProUpgrade(false);
        return;
      }
      const { data, error } = await supabase
        .from("user_tiers")
        .select("tier, tier_expires_at")
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled || error) {
        if (!cancelled) setShowProUpgrade(true);
        return;
      }

      const row = data as { tier?: string | null; tier_expires_at?: string | null } | null;
      let effective: string = row?.tier?.trim() || "free";
      const exp = row?.tier_expires_at;
      if (exp && new Date(exp).getTime() < Date.now()) {
        effective = "free";
      }
      setShowProUpgrade(effective === "free");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!panelOpen) return;
    let cancelled = false;
    setListLoading(true);
    void (async () => {
      await fetchRecentList();
      await fetchUnreadCount();
      if (!cancelled) setListLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [panelOpen, fetchRecentList, fetchUnreadCount]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  const markOneRead = async (row: NotificationRow) => {
    if (!row.read) {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("id", row.id);
      if (error) {
        console.warn("[sidebar] mark read:", error.message);
        return;
      }
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) => prev.map((n) => (n.id === row.id ? { ...n, read: true } : n)));
    }
    setPanelOpen(false);
    router.push(notificationHref(row));
  };

  const markAllRead = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id) return;

    const { error } = await supabase
      .from("notifications")
      .update({ read: true })
      .eq("recipient_user_id", user.id)
      .eq("read", false);

    if (error) {
      console.warn("[sidebar] mark all read:", error.message);
      return;
    }
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <>
      {panelOpen ? (
        <button
          type="button"
          aria-label="Close notifications"
          className="fixed inset-0 z-40 bg-black/30"
          onClick={() => setPanelOpen(false)}
        />
      ) : null}

      <aside className="fixed left-0 top-0 z-50 flex h-screen w-64 flex-col border-r border-zinc-200 bg-white backdrop-blur-xl">
        <div className="border-b border-zinc-200 px-5 py-6">
          <Logo variant="standard" background="transparent" className="h-12 w-[160px] sm:h-14 sm:w-[176px]" />
          <p className="mt-2 text-sm font-medium text-zinc-500">Founder</p>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border border-zinc-200 bg-zinc-50 text-zinc-900 shadow-playful"
                    : "border border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-pitch-blue" : ""}`} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-200 p-3">
          <div className="mb-2">
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              className="flex w-full items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 text-left text-sm font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50"
              aria-expanded={panelOpen}
              aria-label="Notifications"
            >
              <span className="relative inline-flex shrink-0">
                <Bell className="h-4 w-4 text-zinc-600" aria-hidden />
                {unreadCount > 0 ? (
                  <span className="absolute -right-2 -top-2 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </span>
              Notifications
            </button>
          </div>

          {showProUpgrade ? (
            <Link
              href="/upgrade"
              className="mb-2 flex w-full items-center gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-3 py-2.5 text-left text-sm font-semibold text-amber-950 transition hover:bg-amber-100/90"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-amber-700" aria-hidden />
              Upgrade to Pro
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-3 rounded-2xl border border-[#4A90E2] bg-[#4A90E2] px-3 py-2.5 text-left text-sm font-medium text-white shadow-playful transition hover:brightness-95"
          >
            <LogOut className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
            Sign Out
          </button>
        </div>
      </aside>

      {panelOpen ? (
        <div
          className="fixed right-0 top-0 z-50 flex h-screen w-80 flex-col border-l border-zinc-200 bg-white shadow-xl"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-zinc-900">Notifications</h2>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0}
              className="text-xs font-semibold text-pitch-blue hover:underline disabled:cursor-not-allowed disabled:text-zinc-400 disabled:no-underline"
            >
              Mark all read
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {listLoading ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">Loading…</p>
            ) : notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">No notifications yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => void markOneRead(n)}
                      className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-zinc-50 ${
                        !n.read ? "border-l-2 border-pitch-blue bg-pitch-blue/[0.04]" : "border-l-2 border-transparent"
                      }`}
                    >
                      <div className="mt-0.5">
                        <NotificationIcon type={n.type} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-zinc-900">{n.title}</p>
                        <p className="mt-0.5 line-clamp-3 text-xs text-zinc-600">{n.body}</p>
                        <p className="mt-1 text-[11px] text-zinc-400">{timeAgo(n.created_at)}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
