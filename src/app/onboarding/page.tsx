"use client";

import { FormEvent, useMemo, useState } from "react";
import { isValidCalendlyUrl } from "@/lib/calendly";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { generateAISummary } from "@/lib/generateAISummary";
import { parseTagInput } from "@/lib/tagging";

const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;

export default function FounderOnboardingPage() {
  const router = useRouter();
  const [startupName, setStartupName] = useState("");
  const [industry, setIndustry] = useState("");
  const [startupStage, setStartupStage] = useState("");
  const [fundingGoal, setFundingGoal] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [tractionMetric, setTractionMetric] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [pitchDeckFile, setPitchDeckFile] = useState<File | null>(null);
  const [videoTags, setVideoTags] = useState("");
  const [pitchDeckTags, setPitchDeckTags] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [theAsk, setTheAsk] = useState("");
  const [deepDiveTraction, setDeepDiveTraction] = useState("");
  const [fundPrimaryUse, setFundPrimaryUse] = useState("");
  const [pastFunding, setPastFunding] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSignupStep, setShowSignupStep] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupName, setSignupName] = useState("");
  const [submittedPitchId, setSubmittedPitchId] = useState<string | null>(null);
  const [pitchId] = useState(() => crypto.randomUUID());
  const [onboardingStep, setOnboardingStep] = useState<1 | 2>(1);
  const [calendlyUrl, setCalendlyUrl] = useState("");

  const isSubmitDisabled = useMemo(() => {
    return (
      !startupName.trim() ||
      !industry.trim() ||
      !startupStage.trim() ||
      !fundingGoal.trim() ||
      !linkedinUrl.trim() ||
      !tractionMetric.trim() ||
      !theAsk.trim() ||
      !deepDiveTraction.trim() ||
      !fundPrimaryUse.trim() ||
      !pastFunding.trim() ||
      !videoFile ||
      !pitchDeckFile ||
      !resumeFile ||
      isLoading
    );
  }, [
    startupName,
    industry,
    startupStage,
    fundingGoal,
    linkedinUrl,
    tractionMetric,
    theAsk,
    deepDiveTraction,
    fundPrimaryUse,
    pastFunding,
    videoFile,
    pitchDeckFile,
    resumeFile,
    isLoading,
  ]);

  const isStep2SubmitDisabled = useMemo(() => {
    return (
      isLoading ||
      (calendlyUrl.trim().length > 0 && !isValidCalendlyUrl(calendlyUrl))
    );
  }, [isLoading, calendlyUrl]);

  const isValidLinkedInUrl = (value: string) => {
    try {
      const parsed = new URL(value.trim());
      return (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        parsed.hostname.toLowerCase().includes("linkedin.com")
      );
    } catch {
      return false;
    }
  };

  const handlePitchStep1Next = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (isSubmitDisabled) return;
    if (!isValidLinkedInUrl(linkedinUrl)) {
      setError("Please provide a valid LinkedIn URL.");
      return;
    }
    setOnboardingStep(2);
  };

  const handleSubmitPitch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (!videoFile || !pitchDeckFile || !resumeFile) {
        throw new Error("Please upload a pitch video, pitch deck PDF, and founder resume PDF before submitting.");
      }

      if (videoFile.size > MAX_VIDEO_SIZE_BYTES) {
        alert("Video must be under 50MB");
        throw new Error("Video must be under 50MB.");
      }

      if (pitchDeckFile.type !== "application/pdf") {
        throw new Error("Pitch deck must be a PDF file.");
      }

      if (resumeFile.type !== "application/pdf") {
        throw new Error("Resume must be a PDF file.");
      }

      if (!isValidLinkedInUrl(linkedinUrl)) {
        throw new Error("Please provide a valid LinkedIn URL.");
      }

      if (calendlyUrl.trim() && !isValidCalendlyUrl(calendlyUrl)) {
        throw new Error("Please provide a valid Calendly URL (e.g. https://calendly.com/your-handle).");
      }

      const payload = new FormData();
      payload.append("pitchId", pitchId);
      payload.append("startupName", startupName.trim());
      payload.append("industry", industry.trim());
      payload.append("startupStage", startupStage.trim());
      payload.append("fundingGoal", fundingGoal.trim());
      payload.append("linkedinUrl", linkedinUrl.trim());
      payload.append("tractionMetric", tractionMetric.trim());
      payload.append("theAsk", theAsk.trim());
      payload.append("deepDiveTraction", deepDiveTraction.trim());
      payload.append("fundPrimaryUse", fundPrimaryUse.trim());
      payload.append("pastFunding", pastFunding.trim());
      payload.append("videoFile", videoFile);
      payload.append("pitchDeckFile", pitchDeckFile);
      payload.append("videoTags", parseTagInput(videoTags).join(","));
      payload.append("pitchDeckTags", parseTagInput(pitchDeckTags).join(","));
      payload.append("resumeFile", resumeFile);
      payload.append("calendlyUrl", calendlyUrl.trim());

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        payload.append("founderEmail", user.email);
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
        <h1 className="text-2xl font-semibold">Founder Onboarding</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Submit your startup pitch to the VC discovery feed.
        </p>

        {!showSignupStep && onboardingStep === 1 ? (
          <form className="mt-6 space-y-5" onSubmit={handlePitchStep1Next}>
          <div className="space-y-2">
            <label htmlFor="startupName" className="text-sm font-medium text-zinc-900">
              Startup Name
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
            <label htmlFor="linkedinUrl" className="text-sm font-medium text-zinc-900">
              Founder LinkedIn URL
            </label>
            <input
              id="linkedinUrl"
              name="linkedinUrl"
              type="url"
              value={linkedinUrl}
              onChange={(event) => setLinkedinUrl(event.target.value)}
              placeholder="https://www.linkedin.com/in/founder"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              required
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
              Startup Stage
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
              <option value="idea">Idea Stage — I have a concept, no product yet</option>
              <option value="pre-seed">Pre-Seed — Building MVP or early prototype</option>
              <option value="seed">Seed — Product exists, finding product-market fit</option>
              <option value="series-a">Series A — Scaling a proven model</option>
              <option value="series-b">Series B — Expanding at scale</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="fundingGoal" className="text-sm font-medium text-zinc-900">
              Funding Goal
            </label>
            <input
              id="fundingGoal"
              name="fundingGoal"
              value={fundingGoal}
              onChange={(event) => setFundingGoal(event.target.value)}
              placeholder="e.g. $500k or $2M"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="resumeUpload" className="text-sm font-medium text-zinc-900">
              Founder Resume / CV (PDF)
            </label>
            <label
              htmlFor="resumeUpload"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-5 text-sm text-zinc-500 transition hover:border-zinc-300"
            >
              <Upload className="h-4 w-4" />
              {resumeFile ? resumeFile.name : "Select resume PDF"}
            </label>
            <input
              id="resumeUpload"
              name="resumeUpload"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setResumeFile(event.target.files?.[0] ?? null)}
              className="hidden"
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="pitchDeckUpload" className="text-sm font-medium text-zinc-900">
              Pitch Deck (PDF)
            </label>
            <label
              htmlFor="pitchDeckUpload"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-5 text-sm text-zinc-500 transition hover:border-zinc-300"
            >
              <Upload className="h-4 w-4" />
              {pitchDeckFile ? pitchDeckFile.name : "Select pitch deck PDF"}
            </label>
            <input
              id="pitchDeckUpload"
              name="pitchDeckUpload"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => setPitchDeckFile(event.target.files?.[0] ?? null)}
              className="hidden"
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="videoTags" className="text-sm font-medium text-zinc-900">
              Video Tags
            </label>
            <input
              id="videoTags"
              name="videoTags"
              value={videoTags}
              onChange={(event) => setVideoTags(event.target.value)}
              placeholder="e.g. ai, b2b-saas, sales, enterprise"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
            />
            <p className="text-xs text-zinc-500">Comma-separated tags used by investor feed filtering.</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="pitchDeckTags" className="text-sm font-medium text-zinc-900">
              Pitch Deck Tags
            </label>
            <input
              id="pitchDeckTags"
              name="pitchDeckTags"
              value={pitchDeckTags}
              onChange={(event) => setPitchDeckTags(event.target.value)}
              placeholder="e.g. fintech, seed, marketplace, retention"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
            />
            <p className="text-xs text-zinc-500">Add keywords investors are likely to filter by.</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="tractionMetric" className="text-sm font-medium text-zinc-900">
              Traction Metric
            </label>
            <input
              id="tractionMetric"
              name="tractionMetric"
              value={tractionMetric}
              onChange={(event) => setTractionMetric(event.target.value)}
              placeholder="e.g. 12,500 users or $18k MRR"
              className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
              required
            />
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white/60 p-4">
            <h2 className="text-sm font-semibold text-zinc-900">Business Deep Dive</h2>
            <p className="mt-1 text-xs text-zinc-500">Shark Tank–style context for investors.</p>

            <div className="mt-4 space-y-4">
              <div className="space-y-2">
                <label htmlFor="theAsk" className="text-sm font-medium text-zinc-900">
                  The Ask
                </label>
                <p className="text-xs text-zinc-500">How much are you raising and at what valuation?</p>
                <textarea
                  id="theAsk"
                  name="theAsk"
                  value={theAsk}
                  onChange={(event) => setTheAsk(event.target.value)}
                  rows={3}
                  placeholder="e.g. Raising $2M at $12M pre-money"
                  className="w-full resize-y rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                  required
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="deepDiveTraction" className="text-sm font-medium text-zinc-900">
                  The Traction
                </label>
                <p className="text-xs text-zinc-500">Current monthly revenue or active users.</p>
                <input
                  id="deepDiveTraction"
                  name="deepDiveTraction"
                  value={deepDiveTraction}
                  onChange={(event) => setDeepDiveTraction(event.target.value)}
                  placeholder="e.g. $45k MRR or 8,200 WAU"
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                  required
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="fundPrimaryUse" className="text-sm font-medium text-zinc-900">
                  The Why
                </label>
                <p className="text-xs text-zinc-500">Primary use of these funds.</p>
                <select
                  id="fundPrimaryUse"
                  name="fundPrimaryUse"
                  value={fundPrimaryUse}
                  onChange={(event) => setFundPrimaryUse(event.target.value)}
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                  required
                >
                  <option value="">Select one</option>
                  <option value="Hiring">Hiring</option>
                  <option value="R&D">R&amp;D</option>
                  <option value="Marketing">Marketing</option>
                </select>
              </div>

              <div className="space-y-2">
                <label htmlFor="pastFunding" className="text-sm font-medium text-zinc-900">
                  Past Funding
                </label>
                <p className="text-xs text-zinc-500">Have you raised before?</p>
                <select
                  id="pastFunding"
                  name="pastFunding"
                  value={pastFunding}
                  onChange={(event) => setPastFunding(event.target.value)}
                  className="w-full rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-pitch-blue/20 transition focus:ring-2 focus:ring-pitch-blue/40"
                  required
                >
                  <option value="">Select one</option>
                  <option value="Bootstrap">Bootstrap</option>
                  <option value="Angel">Angel</option>
                  <option value="Pre-seed">Pre-seed</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="videoUpload" className="text-sm font-medium text-zinc-900">
              Video Upload
            </label>
            <label
              htmlFor="videoUpload"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-5 text-sm text-zinc-500 transition hover:border-zinc-300"
            >
              <Upload className="h-4 w-4" />
              {videoFile ? videoFile.name : "Select pitch video (placeholder upload)"}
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

          {error ? <p className="text-sm text-rose-400">{error}</p> : null}

          <button
            type="submit"
            disabled={isSubmitDisabled}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-pitch-blue px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Next: Calendly link
          </button>
          </form>
        ) : !showSignupStep && onboardingStep === 2 ? (
          <form className="mt-6 space-y-5" onSubmit={handleSubmitPitch}>
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Instant scheduling</h2>
              <p className="mt-2 text-sm text-zinc-500">
                Add your Calendly link so investors can book a 15-minute intro. Optional — leave blank if you
                prefer to add it later.
              </p>
            </div>
            <div className="space-y-2">
              <label htmlFor="calendlyUrl" className="text-sm font-medium text-zinc-900">
                Calendly link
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
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setOnboardingStep(1);
                }}
                className="order-2 w-full rounded-2xl border border-zinc-200 px-4 py-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 sm:order-1 sm:w-auto"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isStep2SubmitDisabled}
                className="order-1 flex w-full flex-1 items-center justify-center gap-2 rounded-2xl bg-pitch-green px-4 py-3 text-sm font-semibold text-zinc-900 transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 sm:order-2"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Submit pitch
              </button>
            </div>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={handleFounderSignup}>
            <h2 className="text-lg font-semibold">Create Account to Track Matches</h2>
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
              Create Founder Account
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
