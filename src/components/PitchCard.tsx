"use client";

import { Check, X } from "lucide-react";
import { motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { parseStartupStage, STAGE_PILL_CLASS, STAGE_SHORT_LABEL } from "@/lib/startupStageUi";

type PitchCardProps = {
  startupName?: string;
  /** Founder one-liner / elevator pitch (same as onboarding). */
  videoCaption?: string | null;
  industry?: string | null;
  startupStage?: string | null;
  videoUrl?: string | null;
  pitchId?: string | null;
  registerVideoRef?: (element: HTMLVideoElement | null) => void;
  onApprove?: () => void;
  onReject?: () => void;
  /** Opens the split-screen dossier without recording a swipe interaction. */
  onOpenDossier?: () => void;
};

const SWIPE_THRESHOLD = 120;

const VIEW_THRESHOLD_SEC = 3;

const sessionViewKey = (id: string) => `vd:metric:view:${id}`;
const sessionLikeKey = (id: string) => `vd:metric:like:${id}`;

export default function PitchCard({
  startupName = "Startup Name",
  videoCaption,
  industry,
  startupStage,
  videoUrl,
  pitchId,
  registerVideoRef,
  onApprove,
  onReject,
  onOpenDossier,
}: PitchCardProps) {
  const [isLeaving, setIsLeaving] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const viewRpcSentRef = useRef(false);
  const likeRpcSentForPitchRef = useRef<string | null>(null);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-250, 0, 250], [-12, 0, 12]);
  const approveOpacity = useTransform(x, [20, 120], [0, 1]);
  const rejectOpacity = useTransform(x, [-120, -20], [1, 0]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageSlug = parseStartupStage(startupStage);

  /** Ensure the next card plays after swipe (new mount); avoids relying only on IO initial callback. */
  useEffect(() => {
    const video = localVideoRef.current;
    if (!video || !videoUrl) return;
    void video.play().catch(() => {});
  }, [videoUrl]);

  useEffect(() => {
    // Reset per-card dedupe trackers when pitch changes.
    likeRpcSentForPitchRef.current = null;
    if (pitchId && typeof window !== "undefined") {
      viewRpcSentRef.current = sessionStorage.getItem(sessionViewKey(pitchId)) === "1";
    } else {
      viewRpcSentRef.current = false;
    }
  }, [pitchId]);

  const recordMetric = useCallback(
    async (metric: "views" | "likes") => {
      if (!pitchId) return { ok: false as const, error: new Error("missing pitch") };
      const { data, error } = await supabase.rpc("increment_pitch_metric", {
        p_pitch_id: pitchId,
        p_metric: metric,
      });
      if (error) {
        console.warn("increment_pitch_metric", error.message);
        return { ok: false as const, error };
      }
      const payload = data as { ok?: boolean; counted?: boolean } | null;
      return { ok: payload?.ok !== false, counted: Boolean(payload?.counted) };
    },
    [pitchId]
  );

  const ensureLikeMetricSent = useCallback(async () => {
    if (!pitchId) return;
    if (likeRpcSentForPitchRef.current === pitchId) return;

    // Use sessionStorage to avoid double-counting likes across rerenders/navigation.
    if (typeof window !== "undefined") {
      if (sessionStorage.getItem(sessionLikeKey(pitchId)) === "1") {
        likeRpcSentForPitchRef.current = pitchId;
        return;
      }
      sessionStorage.setItem(sessionLikeKey(pitchId), "1");
    }

    likeRpcSentForPitchRef.current = pitchId;
    const result = await recordMetric("likes");
    if (!result.ok) {
      likeRpcSentForPitchRef.current = null;
      if (typeof window !== "undefined") {
        sessionStorage.removeItem(sessionLikeKey(pitchId));
      }
    }
  }, [pitchId, recordMetric]);

  /** Watch timer: track currentTime; once > 3s, fire RPC once per browser session per pitch. */
  useEffect(() => {
    const video = localVideoRef.current;
    if (!video || !pitchId || !videoUrl) return;

    const onTimeUpdate = () => {
      if (viewRpcSentRef.current) return;
      if (video.currentTime < VIEW_THRESHOLD_SEC) return;

      viewRpcSentRef.current = true;
      if (typeof window !== "undefined") {
        sessionStorage.setItem(sessionViewKey(pitchId), "1");
      }

      void recordMetric("views");
    };

    video.addEventListener("timeupdate", onTimeUpdate);
    return () => video.removeEventListener("timeupdate", onTimeUpdate);
  }, [pitchId, videoUrl, recordMetric]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        const video = localVideoRef.current;
        if (!video) return;

        if (entry?.isIntersecting) {
          void video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      {
        threshold: 0.5,
      }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      localVideoRef.current?.pause();
    };
  }, []);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isLeaving) return;

    if (info.offset.x > SWIPE_THRESHOLD) {
      setIsLeaving(true);
      void ensureLikeMetricSent().finally(() => {
        onApprove?.();
      });
      x.set(450);
      return;
    }

    if (info.offset.x < -SWIPE_THRESHOLD) {
      setIsLeaving(true);
      onReject?.();
      x.set(-450);
      return;
    }
  };

  const triggerApprove = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    void ensureLikeMetricSent().finally(() => {
      onApprove?.();
    });
  };

  const triggerReject = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    onReject?.();
  };

  return (
    <div className="mx-auto w-full max-w-sm px-4">
      <motion.div
        ref={containerRef}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.2}
        style={{ x, rotate }}
        onDragEnd={handleDragEnd}
        animate={isLeaving ? { opacity: 0 } : { opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-white text-zinc-900 shadow-playful"
      >
        <div className="relative h-[560px] w-full bg-gradient-to-b from-zinc-100 to-zinc-50">
          {videoUrl ? (
            <video
              ref={(element) => {
                localVideoRef.current = element;
                registerVideoRef?.(element);
              }}
              src={videoUrl}
              className="h-full w-full object-cover"
              autoPlay
              loop
              muted={isMuted}
              playsInline
              preload="metadata"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-zinc-500">
              <div className="rounded-2xl border border-dashed border-zinc-200 px-6 py-4 text-sm">
                Video Placeholder
              </div>
            </div>
          )}

          <motion.div
            style={{ opacity: approveOpacity }}
            className="absolute left-4 top-4 rounded-lg border-2 border-pitch-green bg-pitch-green/15 px-3 py-1 text-sm font-semibold text-pitch-green"
          >
            APPROVE
          </motion.div>
          <motion.div
            style={{ opacity: rejectOpacity }}
            className="absolute right-4 top-4 rounded-lg border-2 border-pitch-blue bg-pitch-blue/15 px-3 py-1 text-sm font-semibold text-pitch-blue"
          >
            PASS
          </motion.div>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-white/95 via-white/55 to-transparent p-5">
            <h2 className="text-2xl font-bold drop-shadow-sm">{startupName}</h2>
            {(industry?.trim() || stageSlug) ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {industry?.trim() ? (
                  <span className="inline-flex rounded-full border border-zinc-200 bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-700 backdrop-blur">
                    {industry.trim()}
                  </span>
                ) : null}
                {stageSlug ? (
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur ${STAGE_PILL_CLASS[stageSlug]}`}
                  >
                    {STAGE_SHORT_LABEL[stageSlug]}
                  </span>
                ) : null}
              </div>
            ) : null}
            {videoCaption?.trim() ? (
              <p className="mt-3 text-[15px] font-normal leading-[1.55] tracking-normal text-zinc-900 antialiased [text-shadow:0_1px_2px_rgba(255,255,255,0.9)]">
                {videoCaption.trim()}
              </p>
            ) : null}
            {onOpenDossier ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDossier();
                }}
                className="mt-3 w-full rounded-2xl border border-pitch-blue/50 bg-pitch-blue px-3 py-2 text-center font-mono text-[10px] font-semibold uppercase tracking-widest text-white backdrop-blur transition hover:opacity-90"
              >
                View dossier
              </button>
            ) : null}
          </div>

          {videoUrl ? (
            <div className="absolute bottom-4 right-4 z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                className="rounded-full border border-zinc-200 bg-white p-2 text-zinc-700 transition hover:bg-zinc-50"
                aria-label={isMuted ? "Unmute video" : "Mute video"}
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-center gap-6 p-4">
          <button
            type="button"
            onClick={triggerReject}
            className="flex h-14 w-14 items-center justify-center rounded-full border border-pitch-blue/40 bg-pitch-blue/15 text-pitch-blue transition hover:scale-105 hover:bg-pitch-blue/25"
            aria-label="Reject pitch"
          >
            <X className="h-7 w-7" />
          </button>
          <button
            type="button"
            onClick={triggerApprove}
            className="flex h-14 w-14 items-center justify-center rounded-full border border-pitch-green/40 bg-pitch-green/15 text-pitch-green transition hover:scale-105 hover:bg-pitch-green/25"
            aria-label="Approve pitch"
          >
            <Check className="h-7 w-7" />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
