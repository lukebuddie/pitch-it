"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Logo from "@/components/ui/Logo";
import {
  MessageCircle,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Radio,
} from "lucide-react";

const NAV = [
  { href: "/investor", label: "Home", icon: LayoutGrid, match: (p: string) => p === "/investor" },
  { href: "/feed", label: "Feed", icon: Radio, match: (p: string) => p === "/feed" || p.startsWith("/feed/") },
  { href: "/investor/portfolio", label: "Portfolio", icon: FolderKanban, match: (p: string) => p.startsWith("/investor/portfolio") },
  { href: "/investor/messages", label: "Messages", icon: MessageCircle, match: (p: string) => p.startsWith("/investor/messages") },
] as const;

export default function InvestorNav() {
  const pathname = usePathname() ?? "";
  const router = useRouter();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/investor" className="inline-flex min-w-0 max-w-[min(160px,48vw)] shrink-0 items-center">
            <Logo variant="standard" background="transparent" className="h-12 w-full max-w-[180px] sm:h-14 sm:max-w-[200px]" />
          </Link>
          <span className="hidden rounded-2xl bg-pitch-blue px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white shadow-sm sm:inline">
            Investor
          </span>
        </div>

        <nav className="flex flex-wrap items-center gap-1 sm:gap-0">
          {NAV.map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-semibold transition sm:px-3 ${
                  active
                    ? "bg-pitch-blue text-white shadow-sm"
                    : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-white" : "opacity-90"}`} />
                {label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="ml-auto flex items-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-semibold text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-900 sm:ml-2"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Log out</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
