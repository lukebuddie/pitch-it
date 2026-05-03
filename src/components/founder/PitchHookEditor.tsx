"use client";

import { FormEvent, useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabase";

type PitchHookEditorProps = {
  pitchId: string | null;
  founderEmail: string | null;
  initialCaption: string | null;
  onSaved?: (caption: string) => void;
};

export default function PitchHookEditor({
  pitchId,
  founderEmail,
  initialCaption,
  onSaved,
}: PitchHookEditorProps) {
  const [caption, setCaption] = useState(initialCaption ?? "");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setCaption(initialCaption ?? "");
  }, [initialCaption]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pitchId && !founderEmail) {
      setError("No pitch linked to your account yet.");
      return;
    }

    setIsSaving(true);
    setError(null);
    setMessage(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const payload = new FormData();
      if (founderEmail) payload.append("founderEmail", founderEmail);
      payload.append("videoCaption", caption.trim());

      const headers: HeadersInit = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch("/api/founder/profile", {
        method: "POST",
        headers,
        body: payload,
      });

      const body = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !body.success) {
        throw new Error(body.error ?? "Could not save pitch hook.");
      }

      setMessage("Pitch hook saved.");
      onSaved?.(caption.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/5">
          <Sparkles className="h-5 w-5 text-amber-400/90" aria-hidden />
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-zinc-500">The swagger editor</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-zinc-900">Pitch hook</h2>
          <p className="mt-1 text-sm text-zinc-500">
            One line that sells the meeting — same field as onboarding &quot;one liner&quot;, shown under your video in the
            founder feed.
          </p>
        </div>
      </div>

      <form className="mt-6 space-y-4" onSubmit={(e) => void handleSubmit(e)}>
        <label htmlFor="video-caption" className="sr-only">
          Video caption
        </label>
        <textarea
          id="video-caption"
          name="videoCaption"
          rows={4}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="e.g. Offensive security for the teams that are 100x outnumbered."
          className="w-full resize-y rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-500 outline-none ring-0 transition focus:border-pitch-blue/50 focus:shadow-[0_0_0_3px_rgba(74,144,226,0.18)]"
        />

        {error ? <p className="text-sm text-rose-400">{error}</p> : null}
        {message ? <p className="text-sm text-emerald-400/90">{message}</p> : null}

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-2 rounded-2xl bg-pitch-blue px-4 py-2.5 text-sm font-semibold text-white shadow-playful transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
        >
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save pitch hook
        </button>
      </form>
    </section>
  );
}
