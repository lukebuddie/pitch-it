"use client";

import Link from "next/link";
import Logo from "@/components/ui/Logo";

type NavbarProps = {
  className?: string;
};

export default function Navbar({ className }: NavbarProps) {
  return (
    <header className={className}>
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Link href="/" className="inline-flex items-center">
          <Logo variant="standard" background="transparent" className="h-12 w-[176px] sm:h-14 sm:min-h-[3.5rem] sm:w-[200px]" />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/investor/login"
            className="rounded-2xl bg-pitch-blue px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 hover:text-white"
          >
            Investor Login
          </Link>
          <Link
            href="/founder/login"
            className="rounded-2xl border border-[#4A90E2] bg-[#4A90E2] px-3 py-2 text-xs font-semibold text-white shadow-playful transition hover:brightness-95"
          >
            Founder Login
          </Link>
        </div>
      </nav>
    </header>
  );
}

