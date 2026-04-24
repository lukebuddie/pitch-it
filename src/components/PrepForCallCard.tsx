"use client";

import { CalendarClock, Sparkles } from "lucide-react";

/** Tips rotate by week so the list feels fresh without changing copy. */
const DEAL_MEMO_TIPS = [
  "Profitability is the new Growth: Be ready to discuss your path to break-even.",
  "The AI Moat: How is your data unique compared to a wrapper?",
  "The Calendly Hook: 40% of deals move faster when a 15-min intro is booked immediately.",
] as const;

function weekIndex() {
  const start = Date.UTC(2026, 0, 1);
  const now = Date.now();
  return Math.floor((now - start) / (7 * 24 * 60 * 60 * 1000));
}

export default function PrepForCallCard() {
  const rotation = weekIndex() % 3;
  const orderedTips = [
    ...DEAL_MEMO_TIPS.slice(rotation),
    ...DEAL_MEMO_TIPS.slice(0, rotation),
  ];

  return (
    <section
      className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful"
      aria-labelledby="prep-deal-memo-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-emerald-600">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Prep for the Call
          </p>
          <h2 id="prep-deal-memo-title" className="mt-3 text-lg font-semibold leading-snug text-zinc-900 sm:text-xl">
            The 2026 Deal Memo: What VCs are asking today.
          </h2>
        </div>
      </div>

      <ul className="mt-5 space-y-3 border-t border-zinc-200 pt-5">
        {orderedTips.map((tip, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed text-zinc-700">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
            <span>{tip}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6">
        <a
          href="#founder-profile"
          className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#4A90E2] bg-[#4A90E2] px-4 py-2.5 text-sm font-semibold text-white shadow-playful transition hover:brightness-95"
        >
          <CalendarClock className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
          Refine My Calendly Settings
        </a>
        <p className="mt-2 text-xs text-zinc-500">
          Opens your founder profile — add or update your scheduling link where you manage pitch details.
        </p>
      </div>
    </section>
  );
}
