"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import FounderDashboardSidebar from "@/components/founder/FounderDashboardSidebar";
import CoFounderChat from "@/components/founder/CoFounderChat";
import Logo from "@/components/ui/Logo";
import { supabase } from "@/lib/supabase";

export default function CoFounderMessagesPage() {
  const params = useParams();
  const router = useRouter();
  const connectionId = typeof params.connectionId === "string" ? params.connectionId : "";

  useEffect(() => {
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/founder/login");
      }
    })();
  }, [router]);

  if (!connectionId) {
    return (
      <div className="min-h-screen bg-white">
        <FounderDashboardSidebar />
        <main className="flex min-h-screen items-center justify-center pl-[17rem] text-zinc-500">
          Invalid conversation.
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <FounderDashboardSidebar />
      <main className="min-h-screen pl-[17rem] pr-6 pt-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <header>
            <Logo variant="standard" className="h-12 w-[160px] sm:h-14 sm:w-[176px]" />
            <h1 className="text-2xl font-semibold">Co-founder chat</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Build together — messages are only visible to you and your matched co-founder.
            </p>
          </header>
          <CoFounderChat connectionId={connectionId} />
        </div>
      </main>
    </div>
  );
}
