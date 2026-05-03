"use client";

import { FormEvent, useMemo, useState } from "react";
import { isValidCalendlyUrl } from "@/lib/calendly";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { generateAISummary } from "@/lib/generateAISummary";

const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;

const TRACTION_OPTIONS = [
  { value: "idea-only", label: "This is just an idea" },
  { value: "mvp-no-customers", label: "I have an MVP but no customers yet" },
  {
    value: "product-some-customers",
    label: "I have a product/service, and a few customers",
  },
  {
    value: "50plus-customers",
    label: "I have over 50 customers and have been building this for a while",
  },
] as const;

function tractionLabelForValue(value: string): string {
  const row = TRACTION_OPTIONS.find((o) => o.value === value);
  return row?.label ?? value;
}

export default function FounderOnboardingPage() {
  const router = useRouter();
  const [startupName, setStartupName] = useState("");
  const [oneLiner, setOneLiner] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [pitchDeckFile, setPitchDeckFile] = useState<File | null>(null);
  const [industry, setIndustry] = useState("");
  const [startupStage, setStartupStage] = useState("");
  const [tractionLevel, setTractionLevel] = useState("");
  const [pastFunding, setPastFunding] = useState("");
  const [calendlyUrl, setCalendlyUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignupStep, setShowSignupStep] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [submittedPitchId, setSubmittedPitchId] = useState<string | null>(null);
  const [pitchId] = useState(() => crypto.randomUUID());

  const isSubmitDisabled = useMemo(() => {
    return (
      !startupName.trim() ||
      !oneLiner.trim() ||
      !industry.trim() ||
      !startupStage.trim() ||
      !tractionLevel.trim() ||
      !pastFunding.trim() ||
      !videoFile ||
      isLoading
    );
  }, [startupName, oneLiner, industry, startupStage, tractionLevel, pastFunding, videoFile, isLoading]);

  const handleSubmitPitch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (!videoFile) {
        throw new Error("Please upload a pitch video.");
      }

      if (videoFile.size > MAX_VIDEO_SIZE_BYTES) {
        alert("Video must be under 50MB");
        throw new Error("Video must be under 50MB.");
      }

      if (pitchDeckFile && pitchDeckFile.type !== "application/pdf") {
        throw new Error("Pitch deck must be a PDF file.");
      }

      if (oneLiner.trim().length < 12) {
        throw new Error("One liner must be at least 12 characters.");
      }
      if (oneLiner.trim().length > 280) {
        throw new Error("One liner must be 280 characters or fewer.");
      }

      if (calendlyUrl.trim() && !isValidCalendlyUrl(calendlyUrl)) {
        throw new Error("Please provide a valid Calendly URL (e.g. https://calendly.com/your-handle).");
      }

      const payload = new FormData();
      payload.append("pitchId", pitchId);
      payload.append("startupName", startupName.trim());
      payload.append("oneLiner", oneLiner.trim());
      payload.append("industry", industry.trim());
      payload.append("startupStage", startupStage.trim());
      payload.append("tractionMetric", tractionLabelForValue(tractionLevel));
      payload.append("pastFunding", pastFunding.trim());
      payload.append("videoFile", videoFile);
      if (pitchDeckFile && pitchDeckFile.size > 0) {
        payload.append("pitchDeckFile", pitchDeckFile);
      }
      payload.append("calendlyUrl", calendlyUrl.trim());

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        payload.append("founderEmail", user.email);
      }
      if (user?.id) {
        payload.append("founderId", user.id);
      }

      const response = await fetch("/api/onboarding/submit", {
        method: "POST",
        body: payload,
      });

      const responsePayload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !responsePayload.success) {
        throw new Error(responsePayload.error ?? "Failed to submit onboarding.");
      }

      void generateAISummary({
        resumeText: null,
        pitchDeckPublicUrl: null,
        resumePublicUrl: null,
      }).catch(() => {});

      if (!user) {
        setShowSignupStep(true);
        setSubmittedPitchId(pitchId);
        setIsLoading(false);
        return;
      }

      router.push("/onboarding/success");
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Something went wrong submitting your pitch."
      );
      setIsLoading(false);
    }
  };

  const handleFounderSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: signupEmail.trim(),
        password: signupPassword,
        options: {
          data: {
            role: "founder",
            full_name: signupName.trim(),
          },
        },
      });

      if (signUpError) {
        throw new Error(signUpError.message);
      }

      if (submittedPitchId && data.user?.email) {
        await fetch("/api/onboarding/link-founder", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            pitchId: submittedPitchId,
            founderEmail: data.user.email,
            founderId: data.user.id,
          }),
        });
      }

      router.push("/onboarding/success");
    } catch (signUpError) {
      setError(signUpError instanceof Error ? signUpError.message : "Could not create founder account.");
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-12 text-zinc-900">
      <section className="w-full max-w-lg rounded-3xl border border-zinc-200 bg-white p-6 shadow-playful">
        <div className="mb-4 flex items-center justify-end gap-3 text-xs">
          <Link className="text-zinc-500 transition hover:text-zinc-900" href="/founder/login">
            Founder Login
          </Link>
          <span className="text-zinc-600">|</span>
          <Link className="text-zinc-500 transition hover:text-zinc-900" href="/investor/login">
            Investor Login
          </Link>
        </div>
        <h1 className="text-2xl font-semibold">Submit your pitch</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Short idea pitch: video, basics, and traction — so founders and investors can discover you.
        </p>

        {!showSignupStep ? (
          <form className="mt-6 space-y-5" onSubmit={(e) => void handleSubmitPitch(e)}>
            <div className="space-y-2">
              <label htmlFor="startupName" className="text-sm font-medium text-zinc-900">
                Startup name
              </label>
              <input
                id="startupName"
                name="startupName"
                value={startupName}
                onChange={(event) => setStartupName(event.target.value)}
                placeholder="Acme AI"
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="oneLiner" className="text-sm font-medium text-zinc-900">
                One liner (elevator pitch)
              </label>
              <p className="text-xs text-zinc-500">
                Shown under your video in the founder feed — one sharp sentence.
              </p>
              <textarea
                id="oneLiner"
                name="oneLiner"
                value={oneLiner}
                onChange={(event) => setOneLiner(event.target.value)}
                rows={2}
                maxLength={280}
                placeholder='e.g. Offensive security for the teams that are 100x outnumbered.'
                className="w-full resize-y rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />
              <p className="text-right text-xs text-zinc-400">{oneLiner.length}/280</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="videoUpload" className="text-sm font-medium text-zinc-900">
                Pitch video
              </label>
              <label
                htmlFor="videoUpload"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-5 text-sm text-zinc-500 transition hover:border-zinc-300"
              >
                <Upload className="h-4 w-4" />
                {videoFile ? videoFile.name : "Select video (max 50MB)"}
              </label>
              <input
                id="videoUpload"
                name="videoUpload"
                type="file"
                accept="video/*"
                onChange={(event) => {
                  const selectedFile = event.target.files?.[0] ?? null;
                  if (selectedFile && selectedFile.size > MAX_VIDEO_SIZE_BYTES) {
                    alert("Video must be under 50MB");
                    event.target.value = "";
                    setVideoFile(null);
                    return;
                  }
                  setVideoFile(selectedFile);
                }}
                className="hidden"
                required
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="pitchDeckUpload" className="text-sm font-medium text-zinc-900">
                Pitch deck <span className="font-normal text-zinc-500">(optional)</span>
              </label>
              <p className="text-xs text-zinc-500">
                PDF optional — adding one helps VCs and co-founders go deeper after your video.
              </p>
              <label
                htmlFor="pitchDeckUpload"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-5 text-sm text-zinc-500 transition hover:border-zinc-300"
              >
                <Upload className="h-4 w-4" />
                {pitchDeckFile ? pitchDeckFile.name : "Select pitch deck PDF (optional)"}
              </label>
              <input
                id="pitchDeckUpload"
                name="pitchDeckUpload"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => setPitchDeckFile(event.target.files?.[0] ?? null)}
                className="hidden"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="industry" className="text-sm font-medium text-zinc-900">
                Industry
              </label>
              <select
                id="industry"
                name="industry"
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              >
                <option value="">Select industry</option>
                <option value="SaaS">SaaS</option>
                <option value="FinTech">FinTech</option>
                <option value="AI">AI</option>
                <option value="Consumer">Consumer</option>
                <option value="HealthTech">HealthTech</option>
                <option value="Hardware">Hardware</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="startupStage" className="text-sm font-medium text-zinc-900">
                Stage
              </label>
              <select
                id="startupStage"
                name="startupStage"
                value={startupStage}
                onChange={(event) => setStartupStage(event.target.value)}
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              >
                <option value="">Select startup stage</option>
                <option value="idea">Idea — concept, no product yet</option>
                <option value="pre-seed">Pre-seed — MVP or early prototype</option>
                <option value="seed">Seed — product exists, finding PMF</option>
                <option value="series-a">Series A — scaling a proven model</option>
                <option value="series-b">Series B — expanding at scale</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="tractionLevel" className="text-sm font-medium text-zinc-900">
                Product & traction
              </label>
              <p className="text-xs text-zinc-500">Where you are today — not revenue numbers, just stage of the business.</p>
              <select
                id="tractionLevel"
                name="tractionLevel"
                value={tractionLevel}
                onChange={(event) => setTractionLevel(event.target.value)}
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              >
                <option value="">Select one</option>
                {TRACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="pastFunding" className="text-sm font-medium text-zinc-900">
                Past funding
              </label>
              <p className="text-xs text-zinc-500">
                VCs and co-founders want to know if you&apos;ve raised before — rounds, amounts, SAFEs, or &quot;bootstrapped
                only / none&quot;.
              </p>
              <textarea
                id="pastFunding"
                name="pastFunding"
                value={pastFunding}
                onChange={(event) => setPastFunding(event.target.value)}
                rows={3}
                placeholder="e.g. Bootstrapped only. / Raised $400k pre-seed in 2024 from angels."
                className="w-full resize-y rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                required
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="calendlyUrl" className="text-sm font-medium text-zinc-900">
                Calendly <span className="font-normal text-zinc-500">(optional)</span>
              </label>
              <input
                id="calendlyUrl"
                name="calendlyUrl"
                type="url"
                value={calendlyUrl}
                onChange={(event) => setCalendlyUrl(event.target.value)}
                placeholder="https://calendly.com/your-handle"
                className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              />
            </div>

            {error ? <p className="text-sm text-rose-400">{error}</p> : null}

            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-pitch-blue px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Submit pitch
            </button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={(e) => void handleFounderSignup(e)}>
            <h2 className="text-lg font-semibold">Create account to track matches</h2>
            <p className="text-sm text-zinc-500">
              Your pitch is uploaded. Create your founder account to access the dashboard.
            </p>

            <input
              type="text"
              value={signupName}
              onChange={(event) => setSignupName(event.target.value)}
              placeholder="Full Name"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              required
            />
            <input
              type="email"
              value={signupEmail}
              onChange={(event) => setSignupEmail(event.target.value)}
              placeholder="founder@startup.com"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              required
            />
            <input
              type="password"
              value={signupPassword}
              onChange={(event) => setSignupPassword(event.target.value)}
              placeholder="Create Password"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              required
            />

            {error ? <p className="text-sm text-rose-400">{error}</p> : null}

            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-pitch-blue px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create founder account
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
