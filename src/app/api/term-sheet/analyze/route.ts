import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { PDFParse } from "pdf-parse";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getLimit } from "@/lib/tiers/config";
import { getUserTier } from "@/lib/tiers/getUserTier";
import { countTermSheetAnalysesThisMonth } from "@/lib/tiers/termSheetUsage";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const result = await parser.getText();
  return result.text;
}

async function extractText(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    return extractTextFromPdf(buffer);
  }
  return buffer.toString("utf-8");
}

const SYSTEM_PROMPT = `You are an expert startup attorney and VC advisor helping first-time founders — especially students and recent grads — understand term sheets. They have never seen a term sheet before. Explain every term in plain English, like a knowledgeable friend, not a lawyer.

Analyze these key areas wherever they appear:
- Valuation (pre-money, post-money)
- Investment amount / check size
- Equity dilution (how much ownership the founder gives up)
- Liquidation preference (who gets paid first in a sale, and the multiple)
- Participation rights (whether investors get paid twice — "participating preferred")
- Anti-dilution protection (weighted average is ok; full ratchet is very bad for founders)
- Board composition and voting control
- Pro-rata rights (investor's right to invest in future rounds)
- Founder vesting schedule and cliff
- Information rights
- ROFR, drag-along, co-sale rights
- Dividends

Always flag as "danger":
- Full ratchet anti-dilution
- Participating preferred with uncapped participation
- Liquidation preference multiple > 1x
- Terms that remove founder board control
- Broad restrictive covenants

Return ONLY valid JSON with this exact structure (no markdown, no explanation outside the JSON):
{
  "headline": "One sentence plain English summary of this analysis",
  "winner": "A" | "B" | "negotiate" | null,
  "recommendation": "2-3 sentences: which offer to pick and why, or what must be negotiated first. If single-offer mode, give overall verdict.",
  "terms": [
    {
      "category": "Name of this term (e.g. Valuation, Liquidation Preference)",
      "offerA": "The actual value or clause from Offer A as a short string",
      "offerB": "The actual value or clause from Offer B, or null if single-offer mode",
      "explanation": "What this term means in plain English for THIS specific deal — be concrete, use the actual numbers",
      "founderNote": "Direct advice: is this good, bad, negotiable? What should the founder do or watch out for?",
      "flagA": "great" | "ok" | "watch" | "danger",
      "flagB": "great" | "ok" | "watch" | "danger" | null
    }
  ],
  "redFlags": [
    { "offer": "A" | "B" | "both", "text": "Specific description of the red flag and why it matters" }
  ],
  "positives": ["List of genuinely founder-friendly terms found — be specific"],
  "negotiationTips": ["Concrete, actionable things the founder should push back on or ask for"]
}

Important rules:
- Use "winner": null when analyzing a single term sheet
- Use "offerB": null for all terms when in single-offer mode
- Use "flagB": null for all terms when in single-offer mode
- Be concrete: quote actual numbers from the documents, don't speak in generalities
- If a term isn't in the document, skip it — don't make things up
- Order the terms array from most important to least important`;

export async function POST(req: NextRequest) {
  try {
    let admin;
    try {
      admin = createSupabaseAdmin();
    } catch {
      return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
    }

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(token);
    if (authError || !user?.id) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const formData = await req.formData();

    const name1 = (formData.get("name1") as string | null)?.trim() || "Offer A";
    const name2 = (formData.get("name2") as string | null)?.trim() || "Offer B";

    const sheet1File = formData.get("sheet1") as File | null;
    const sheet2File = formData.get("sheet2") as File | null;
    const sheet1Text = (formData.get("sheet1Text") as string | null) ?? "";
    const sheet2Text = (formData.get("sheet2Text") as string | null) ?? "";

    const hasSheet1 = Boolean((sheet1File && sheet1File.size > 0) || sheet1Text.trim());
    if (!hasSheet1) {
      return NextResponse.json({ error: "Please provide at least one term sheet." }, { status: 400 });
    }

    const tier = await getUserTier(user.id);
    const analysisLimit = getLimit(tier, "termSheetAnalysisLimit");
    if (analysisLimit !== -1) {
      const used = await countTermSheetAnalysesThisMonth(admin, user.id);
      if (used >= analysisLimit) {
        return NextResponse.json(
          {
            error: `You've used your ${analysisLimit} free analyses this month. Upgrade to Founder Pro for unlimited access.`,
          },
          { status: 429 }
        );
      }
    }

    let text1 = "";
    let text2 = "";

    if (sheet1File && sheet1File.size > 0) {
      text1 = await extractText(sheet1File);
    } else if (sheet1Text.trim()) {
      text1 = sheet1Text;
    }

    if (sheet2File && sheet2File.size > 0) {
      text2 = await extractText(sheet2File);
    } else if (sheet2Text.trim()) {
      text2 = sheet2Text;
    }

    if (!text1.trim()) {
      return NextResponse.json({ error: "Please provide at least one term sheet." }, { status: 400 });
    }

    const isSingle = !text2.trim();

    const userMessage = isSingle
      ? `Analyze this term sheet for a first-time founder. The offer is from "${name1}". This is single-offer mode — set "winner" to null and "offerB"/"flagB" to null for every term.\n\nTERM SHEET:\n${text1}`
      : `Compare these two term sheets and help a first-time founder decide which is better or what to negotiate.\n\nOFFER A — ${name1}:\n${text1}\n\nOFFER B — ${name2}:\n${text2}`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      response_format: { type: "json_object" },
      temperature: 0.1,
    });

    const raw = completion.choices[0]?.message?.content ?? "{}";
    const analysis = JSON.parse(raw) as Record<string, unknown>;

    const { error: logError } = await admin.from("term_sheet_analyses").insert({
      user_id: user.id,
    });
    if (logError) {
      if (!/term_sheet_analyses|does not exist|schema cache/i.test(logError.message)) {
        console.warn("[term-sheet/analyze] usage log:", logError.message);
      }
    }

    return NextResponse.json({
      success: true,
      analysis: {
        ...analysis,
        offerAName: name1,
        offerBName: isSingle ? null : name2,
        mode: isSingle ? "single" : "compare",
      },
    });
  } catch (err) {
    console.error("Term sheet analysis error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Analysis failed. Please try again." },
      { status: 500 }
    );
  }
}
