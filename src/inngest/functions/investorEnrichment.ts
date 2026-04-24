import { inngest } from "@/inngest/client";
import { runInvestorEnrichmentPipeline } from "@/lib/linkedin-enrichment/pipeline";

export type InvestorEnrichmentEvent = {
  name: "app/investor.enrichment.requested";
  data: {
    authUserId: string;
    forceAiRegenerate?: boolean;
  };
};

export const investorEnrichmentJob = inngest.createFunction(
  {
    id: "investor-enrichment-pipeline",
    name: "Investor LinkedIn enrichment + AI vetting",
    triggers: [{ event: "app/investor.enrichment.requested" }],
  },
  async ({ event, step }) => {
    const authUserId = event.data.authUserId;
    const forceAiRegenerate = event.data.forceAiRegenerate === true;
    return await step.run("enrichment-and-vetting", async () => {
      return await runInvestorEnrichmentPipeline(authUserId, { forceAiRegenerate });
    });
  }
);
