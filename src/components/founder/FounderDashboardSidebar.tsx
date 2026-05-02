"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Compass, FileSearch, Gauge, LogOut, MessageCircle, Radar } from "lucide-react";
import { supabase } from "@/lib/supabase";
import Logo from "@/components/ui/Logo";

const NAV = [
  { href: "/dashboard", label: "My Pitch Analytics", icon: Gauge },
  { href: "/founder/messages", label: "Messaging & Matches", icon: MessageCircle },
  { href: "/founder/research", label: "Investor Activity + VC Research", icon: Radar },
  { href: "/founder/explore", label: "Explore Ideas", icon: Compass },
  { href: "/founder/term-sheet", label: "Term Sheet Analyzer", icon: FileSearch },
] as const;

export default function FounderDashboardSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  return (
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
  );
}
