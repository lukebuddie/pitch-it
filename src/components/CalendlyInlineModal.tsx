"use client";

import { InlineWidget, useCalendlyEventListener } from "react-calendly";
import { X } from "lucide-react";

type CalendlyInlineModalProps = {
  url: string;
  isOpen: boolean;
  onClose: () => void;
  onEventScheduled?: () => void;
};

function CalendlyModalInner({
  url,
  onClose,
  onEventScheduled,
}: {
  url: string;
  onClose: () => void;
  onEventScheduled?: () => void;
}) {
  useCalendlyEventListener({
    onEventScheduled: () => onEventScheduled?.(),
  });

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-white/85 p-3 backdrop-blur-sm">
      <div className="flex min-h-[calc(100vh-1.5rem)] items-center justify-center">
      <div
        className="relative flex h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-playful"
        style={{ minHeight: 560 }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">Book 15 min</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-zinc-200 p-1.5 text-zinc-500 transition hover:border-zinc-300 hover:bg-zinc-50"
            aria-label="Close scheduling"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          <InlineWidget
            url={url}
            styles={{ height: "100%", width: "100%", minWidth: "320px" }}
            pageSettings={{
              backgroundColor: "ffffff",
              hideEventTypeDetails: false,
              hideLandingPageDetails: false,
              primaryColor: "4A90E2",
              textColor: "18181b",
            }}
            utm={{ utmCampaign: "venture_discovery", utmSource: "investor_feed" }}
          />
        </div>
      </div>
      </div>
    </div>
  );
}

export default function CalendlyInlineModal({
  url,
  isOpen,
  onClose,
  onEventScheduled,
}: CalendlyInlineModalProps) {
  if (!isOpen) return null;

  return <CalendlyModalInner url={url} onClose={onClose} onEventScheduled={onEventScheduled} />;
}
