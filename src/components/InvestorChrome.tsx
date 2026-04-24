"use client";

import { usePathname } from "next/navigation";
import InvestorNav from "@/components/InvestorNav";

const NO_CHROME = ["/investor/login", "/investor/signup", "/investor/auth", "/investor/pending"];

export default function InvestorChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const hideChrome = NO_CHROME.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (hideChrome) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-white">
      <InvestorNav />
      {children}
    </div>
  );
}
