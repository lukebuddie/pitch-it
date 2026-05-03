"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Loader2, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Props = {
  pitchId: string;
  shareToken: string;
  startupName: string;
};

export default function PublicPitchActions({ pitchId, shareToken, startupName }: Props) {
  const router = useRouter();
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeError, setLikeError] = useState<string | null>(null);
  const [buildOpen, setBuildOpen] = useState(false);
  const [buildMessage, setBuildMessage] = useState("");
  const [buildBusy, setBuildBusy] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);

  const loginRedirect = `/founder/login?${new URLSearchParams({ redirect: `/p/${shareToken}` }).toString()}`;

  const ensureSession = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      window.location.href = loginRedirect;
      return null;
    }
    return session.access_token;
  };

  const onBelieve = async () => {
    setLikeBusy(true);
    setLikeError(null);
    try {
      const token = await ensureSession();
      if (!token) return;

      const res = await fetch("/api/founder/public-like", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pitch_id: pitchId }),
      });
      const payload = (await res.json()) as { success?: boolean; count?: number; error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not update support.");
      }
      router.refresh();
    } catch (e) {
      setLikeError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLikeBusy(false);
    }
  };

  const onOpenBuild = async () => {
    setBuildError(null);
    const token = await ensureSession();
    if (!token) return;
    setBuildOpen(true);
  };

  const onSubmitBuild = async (e: FormEvent) => {
    e.preventDefault();
    if (!buildMessage.trim()) return;
    setBuildBusy(true);
    setBuildError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        window.location.href = loginRedirect;
        return;
      }

      const res = await fetch("/api/founder/co-founder-request", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pitch_id: pitchId,
          message: buildMessage.trim(),
        }),
      });
      const payload = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not send request.");
      }
      setBuildOpen(false);
      setBuildMessage("");
      alert("Request sent! The founder will see your message.");
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBuildBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          disabled={likeBusy}
          onClick={() => void onBelieve()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-pitch-blue px-4 py-4 text-base font-semibold text-white shadow-playful transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {likeBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Heart className="h-5 w-5" />}
          I believe in this idea
        </button>
        {likeError ? <p className="text-center text-xs text-rose-600">{likeError}</p> : null}

        <button
          type="button"
          onClick={() => void onOpenBuild()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-zinc-200 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 transition hover:border-zinc-300 hover:bg-zinc-50"
        >
          <Users className="h-4 w-4" />I want to build this
        </button>
      </div>

      {buildOpen ? (
        <form
          className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4"
          onSubmit={(e) => void onSubmitBuild(e)}
        >
          <p className="text-xs text-zinc-500">
            Tell {startupName || "this founder"} why you&apos;re a fit to build together.
          </p>
          <textarea
            value={buildMessage}
            onChange={(e) => setBuildMessage(e.target.value)}
            rows={4}
            required
            placeholder="Your background, what you'd bring, and why this mission..."
            className="w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-pitch-blue/20 focus:ring-2"
          />
          {buildError ? <p className="text-xs text-rose-600">{buildError}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={buildBusy}
              className="rounded-xl bg-pitch-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {buildBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send request"}
            </button>
            <button
              type="button"
              onClick={() => {
                setBuildOpen(false);
                setBuildMessage("");
                setBuildError(null);
              }}
              className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
