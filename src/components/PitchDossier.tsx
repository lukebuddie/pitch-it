"use client";

import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { parseStartupStage, STAGE_PILL_CLASS, STAGE_SHORT_LABEL } from "@/lib/startupStageUi";

export type PitchDossierPitch = {
  id: string;
  startup_name: string;
  video_url?: string | null;
  video_caption?: string | null;
  industry?: string | null;
  startup_stage?: string | null;
  mrr?: number | null;
  linkedin_url?: string | null;
  pitch_deck_url?: string | null;
  resume_url?: string | null;
  traction_notes?: string | null;
  funding_goal?: string | null;
  the_ask?: string | null;
  deep_dive_traction?: string | null;
  past_funding?: string | null;
  ai_summary?: string | null;
  founder_background?: string | null;
  previous_companies?: string | null;
  education?: string | null;
  calendly_url?: string | null;
};

const MONEY_TOKEN = /\$[\d,.]+[kKmMbB]?/g;

function parseRoundDisplay(pitch: PitchDossierPitch): { raise: string; valuation: string; rawLine: string } {
  const ask = pitch.the_ask?.trim() ?? "";
  const matches = ask.match(MONEY_TOKEN) ?? [];
  const raise = matches[0] ?? "—";
  const valuation = matches[1] ?? "—";
  const rawLine =
    ask ||
    [pitch.funding_goal ? `Target raise ${pitch.funding_goal}` : null].filter(Boolean).join(" · ") ||
    "—";
  return { raise, valuation, rawLine };
}

function stageLabel(pitch: PitchDossierPitch): string {
  const slug = parseStartupStage(pitch.startup_stage);
  if (slug) return STAGE_SHORT_LABEL[slug];
  const past = pitch.past_funding?.trim();
  if (past) return past;
  if (pitch.funding_goal?.toLowerCase().includes("seed")) return "Seed";
  return "—";
}

function tractionDisplay(pitch: PitchDossierPitch): string {
  return (
    pitch.deep_dive_traction?.trim() ||
    pitch.traction_notes?.trim() ||
    (typeof pitch.mrr === "number" && pitch.mrr > 0 ? `MRR $${pitch.mrr.toLocaleString()}` : "") ||
    "—"
  );
}

/** Magazine-style spotlight copy from available fields. */
function buildSpotlightNarrative(pitch: PitchDossierPitch): { lead: string; secondary: string; pullQuote: string | null } {
  const bg = pitch.founder_background?.trim();
  const prior = pitch.previous_companies?.trim();
  const edu = pitch.education?.trim();

  let lead =
    bg?.split(/(?<=[.!?])\s+/)[0]?.trim() ||
    prior ||
    `Building ${pitch.startup_name} in ${pitch.industry ?? "their market"} with a focus on disciplined execution and capital efficiency.`;

  if (lead.length > 220) lead = `${lead.slice(0, 217)}…`;

  const secondaryParts: string[] = [];
  if (prior && !lead.includes(prior.slice(0, 20))) secondaryParts.push(prior);
  if (edu) secondaryParts.push(edu);
  const secondary =
    secondaryParts.join(" · ") ||
    (pitch.resume_url ? "Full founder materials on file." : "Additional pedigree details to follow in diligence.");

  const pullQuote =
    edu && edu.length > 12
      ? edu
      : bg && bg.length > 24 && bg !== lead
        ? bg.split(/(?<=[.!?])\s+/)[1]?.trim() ?? null
        : null;

  return { lead, secondary, pullQuote };
}

const sectionGlow = "border border-zinc-200 bg-white shadow-md";

const videoGlow = "border border-zinc-200 shadow-lg";

type PitchDossierProps = {
  pitch: PitchDossierPitch;
  onClose: () => void;
  generatedSummary: string | null;
  onGenerateBrief: () => void;
  onSaveForLater: () => void;
  onBookIntro: () => void;
  isBookingIntro: boolean;
  error: string | null;
  savedSuccess: string | null;
  introSuccess: string | null;
  saveLabel?: string;
  bookLabel?: string;
  showScheduleOptions?: boolean;
  onScheduleNow?: () => void;
  onScheduleLater?: () => void;
};

export default function PitchDossier({
  pitch,
  onClose,
  generatedSummary,
  onGenerateBrief,
  onSaveForLater,
  onBookIntro,
  isBookingIntro,
  error,
  savedSuccess,
  introSuccess,
  saveLabel = "Save",
  bookLabel = "Book 15min Intro",
  showScheduleOptions = false,
  onScheduleNow,
  onScheduleLater,
}: PitchDossierProps) {
  const [isResumeOpen, setIsResumeOpen] = useState(false);
  const spotlight = useMemo(() => buildSpotlightNarrative(pitch), [pitch]);
  const dossierStageSlug = useMemo(() => parseStartupStage(pitch.startup_stage), [pitch.startup_stage]);

  const stagger = (i: number) => ({
    initial: { opacity: 0, y: 28 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.48, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <motion.div
      className="fixed inset-0 z-50 p-2 sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
        <div className="absolute inset-0 bg-zinc-100" aria-hidden />
        <motion.div
          className="relative mx-auto flex h-full max-h-[100dvh] w-full max-w-7xl flex-col overflow-hidden rounded-[2rem] border border-zinc-200 bg-white shadow-2xl md:flex-row md:rounded-[2.25rem]"
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Video column */}
          <aside className="relative flex shrink-0 flex-col justify-center bg-zinc-50 px-4 pb-4 pt-5 md:h-auto md:w-[42%] md:px-6 md:py-8">
            <motion.div {...stagger(0)} className="relative mx-auto w-full max-w-md md:max-w-none">
              <div className={`overflow-hidden rounded-3xl ${videoGlow}`}>
                {pitch.video_url ? (
                  <video
                    src={pitch.video_url}
                    className="aspect-video w-full object-cover md:aspect-auto md:h-[min(72vh,640px)] md:min-h-[280px]"
                    autoPlay
                    loop
                    muted
                    playsInline
                    controls
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center bg-zinc-100 md:aspect-auto md:h-[min(72vh,640px)]">
                    <span className="text-[10px] uppercase tracking-[0.35em] text-zinc-600">No video</span>
                  </div>
                )}
              </div>
            </motion.div>
          </aside>

          <section
            className="relative flex min-h-0 flex-1 flex-col bg-white text-zinc-900"
            style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Dossier</p>
                <h2 className="mt-1.5 truncate text-lg font-medium tracking-[-0.02em] text-zinc-900 sm:text-xl">
                  {pitch.startup_name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-700">
                    {pitch.industry ?? "—"}
                  </span>
                  {dossierStageSlug ? (
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STAGE_PILL_CLASS[dossierStageSlug]}`}
                    >
                      {STAGE_SHORT_LABEL[dossierStageSlug]}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-zinc-500">{pitch.id.slice(0, 8)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                {pitch.resume_url ? (
                  <button
                    type="button"
                    onClick={() => setIsResumeOpen(true)}
                    className="rounded-full border border-zinc-200 bg-white px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-700 shadow-sm transition hover:border-zinc-300"
                  >
                    Resume
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-600 transition hover:bg-zinc-100"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-32 sm:px-6 sm:pb-36">
              {/* Deal sheet */}
              <motion.div {...stagger(1)} className={`rounded-2xl p-4 sm:p-5 ${sectionGlow}`}>
                <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Deal sheet</p>
                <dl className="mt-4 space-y-3 text-sm tracking-tight">
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-600">Round size</dt>
                    <dd className="font-medium tracking-tight text-emerald-700">
                      {(() => {
                        const { raise, valuation, rawLine } = parseRoundDisplay(pitch);
                        const hasPair = raise !== "—" && valuation !== "—";
                        return hasPair ? (
                          <span>
                            {raise} <span className="text-zinc-500">at</span> {valuation}
                          </span>
                        ) : (
                          <span className="text-zinc-800">{rawLine}</span>
                        );
                      })()}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-600">Traction</dt>
                    <dd className="text-zinc-800">{tractionDisplay(pitch)}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                    <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-600">Stage</dt>
                    <dd className="text-sm font-medium uppercase tracking-[0.12em] text-sky-700">
                      {stageLabel(pitch)}
                    </dd>
                  </div>
                </dl>
              </motion.div>

              {/* Founder Spotlight — replaces About + The Why */}
              <motion.article {...stagger(2)} className={`rounded-2xl bg-zinc-50 p-5 sm:p-7 ${sectionGlow}`}>
                <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Founder spotlight</p>
                <p className="mt-3 text-[11px] uppercase tracking-[0.22em] text-zinc-600">{pitch.startup_name}</p>
                <p className="mt-5 text-[17px] font-light leading-[1.65] tracking-[-0.01em] text-zinc-900 sm:text-lg">
                  {spotlight.lead}
                </p>
                {spotlight.pullQuote ? (
                  <blockquote className="mt-6 border-l-2 border-pitch-blue/40 pl-5 text-sm italic leading-relaxed tracking-tight text-zinc-700">
                    {spotlight.pullQuote}
                  </blockquote>
                ) : null}
                <p className="mt-5 text-sm leading-relaxed tracking-tight text-zinc-600">{spotlight.secondary}</p>
                {pitch.linkedin_url ? (
                  <p className="mt-6 text-[10px] uppercase tracking-[0.2em] text-zinc-600">
                    Profile ·{" "}
                    <a
                      href={pitch.linkedin_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-zinc-500 underline-offset-4 transition hover:text-zinc-900"
                    >
                      LinkedIn
                    </a>
                  </p>
                ) : null}
              </motion.article>

              {/* Executive brief */}
              <motion.div {...stagger(3)} className={`rounded-2xl p-4 sm:p-5 ${sectionGlow}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Executive brief</p>
                  <button
                    type="button"
                    onClick={onGenerateBrief}
                    className="text-[10px] font-medium uppercase tracking-[0.22em] text-emerald-700 transition hover:text-emerald-800"
                  >
                    Generate
                  </button>
                </div>
                <p className="mt-4 text-sm leading-relaxed tracking-tight text-zinc-700">
                  {generatedSummary || pitch.ai_summary || "Run generate for a concise live brief."}
                </p>
              </motion.div>

              {/* Materials */}
              <motion.div {...stagger(4)} className={`grid grid-cols-1 gap-4 rounded-2xl p-4 sm:grid-cols-2 sm:p-5 ${sectionGlow}`}>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Pitch deck</p>
                  {pitch.pitch_deck_url ? (
                    <a
                      href={pitch.pitch_deck_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-block text-sm font-medium tracking-tight text-emerald-700 transition hover:text-emerald-800"
                    >
                      Download PDF →
                    </a>
                  ) : (
                    <p className="mt-3 text-sm text-zinc-600">Not provided</p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Traction notes</p>
                  <p className="mt-3 text-sm leading-relaxed tracking-tight text-zinc-700">{pitch.traction_notes ?? "—"}</p>
                </div>
              </motion.div>
            </div>

            <div className="absolute inset-x-0 bottom-0 border-t border-zinc-200 bg-white/95 px-4 py-4 backdrop-blur-md sm:px-6 sm:py-5">
              {error ? <p className="mb-2 text-xs font-medium tracking-tight text-rose-600">{error}</p> : null}
              {savedSuccess ? <p className="mb-2 text-xs font-medium tracking-tight text-sky-700">{savedSuccess}</p> : null}
              {introSuccess ? <p className="mb-2 text-xs font-medium tracking-tight text-emerald-700">{introSuccess}</p> : null}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onSaveForLater}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-6 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-zinc-800 transition hover:bg-zinc-100"
                >
                  {saveLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (showScheduleOptions && onScheduleNow) {
                      void onScheduleNow();
                      return;
                    }
                    void onBookIntro();
                  }}
                  disabled={isBookingIntro}
                  className="rounded-full px-6 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-emerald-950 transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    background: "linear-gradient(135deg, #34d399, #10b981)",
                    boxShadow: "0 0 0 1px rgba(16,185,129,0.4), 0 12px 40px -12px rgba(16,185,129,0.35)",
                  }}
                >
                  {isBookingIntro ? "…" : bookLabel}
                </button>
                {showScheduleOptions ? (
                  <button
                    type="button"
                    onClick={() => onScheduleLater?.()}
                    className="rounded-full border border-zinc-300 bg-white px-6 py-2.5 text-[10px] font-medium uppercase tracking-[0.22em] text-zinc-800 transition hover:bg-zinc-50"
                  >
                    Schedule Later
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        </motion.div>

        {isResumeOpen && pitch.resume_url ? (
          <div
            className="fixed inset-0 z-[55] flex flex-col bg-white/90 p-2 sm:p-6 text-zinc-900"
            role="dialog"
            aria-modal="true"
            aria-label="Founder resume"
          >
            <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
                <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-500">Resume</span>
                <button
                  type="button"
                  onClick={() => setIsResumeOpen(false)}
                  className="rounded-full px-4 py-2 text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-600 transition hover:bg-zinc-100"
                >
                  Close
                </button>
              </div>
              <iframe
                title="Founder resume PDF"
                src={`${pitch.resume_url}#toolbar=1&navpanes=0`}
                className="min-h-0 flex-1 w-full bg-white"
              />
            </div>
          </div>
        ) : null}
    </motion.div>
  );
}
