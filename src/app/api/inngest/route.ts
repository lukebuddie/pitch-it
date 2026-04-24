import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { investorEnrichmentJob } from "@/inngest/functions/investorEnrichment";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [investorEnrichmentJob],
});

export const runtime = "nodejs";
