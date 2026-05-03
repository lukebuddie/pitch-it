"use client";

import { useState } from "react";

type Props = {
  shareUrl: string;
  startupName: string;
};

export default function ShareYourIdeaCard({ shareUrl, startupName }: Props) {
  const [copied, setCopied] = useState(false);

  const tweetText = `I'm building ${startupName} — who wants to join? ${shareUrl}`;
  const linkedInUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(tweetText)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-playful">
      <h2 className="text-lg font-semibold text-zinc-900">Share Your Idea</h2>
      <p className="mt-1 text-sm font-medium text-zinc-700">Your idea is public — invite believers</p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <input
          readOnly
          value={shareUrl}
          className="min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-800"
          aria-label="Public pitch link"
        />
        <button
          type="button"
          onClick={() => void copy()}
          className="shrink-0 rounded-2xl bg-pitch-blue px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
        >
          {copied ? "Copied!" : "Copy Link"}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={twitterUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
        >
          Share on X
        </a>
        <a
          href={linkedInUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
        >
          LinkedIn
        </a>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
        >
          WhatsApp
        </a>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-zinc-500">
        Anyone who clicks this link can see your pitch and signal support — no account required to believe in it
      </p>
    </section>
  );
}
