import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe/client";

type Body = {
  priceId?: string;
  userId?: string;
  userEmail?: string;
  /** Defaults to monthly env price. */
  billingInterval?: "month" | "year";
};

function appBaseUrl(): string {
  const u = process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!u) {
    throw new Error("NEXT_PUBLIC_APP_URL or NEXT_PUBLIC_SITE_URL is required for checkout URLs.");
  }
  return u.replace(/\/$/, "");
}

export async function POST(request: Request) {
  try {
    let admin;
    try {
      admin = createSupabaseAdmin();
    } catch {
      return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
    }

    const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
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

    let body: Body = {};
    try {
      body = (await request.json()) as Body;
    } catch {
      /* empty body ok */
    }

    if (body.userId && body.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (body.userEmail && user.email && body.userEmail.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const interval = body.billingInterval === "year" ? "year" : "month";
    const envMonthly = process.env.STRIPE_FOUNDER_PRO_PRICE_ID?.trim();
    const envYearly = process.env.STRIPE_FOUNDER_PRO_YEARLY_PRICE_ID?.trim();
    const priceId =
      body.priceId?.trim() ||
      (interval === "year" ? envYearly ?? envMonthly : envMonthly);
    if (!priceId) {
      return NextResponse.json(
        {
          error:
            interval === "year"
              ? "Missing STRIPE_FOUNDER_PRO_YEARLY_PRICE_ID (or pass priceId)."
              : "Missing STRIPE_FOUNDER_PRO_PRICE_ID.",
        },
        { status: 400 }
      );
    }

    let base: string;
    try {
      base = appBaseUrl();
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Missing app URL." },
        { status: 500 }
      );
    }

    const userEmail = user.email?.trim();
    if (!userEmail) {
      return NextResponse.json({ error: "Account has no email." }, { status: 400 });
    }

    const session = await getStripe().checkout.sessions.create({
      mode: "subscription",
      customer_email: userEmail,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${base}/dashboard?upgraded=true`,
      cancel_url: `${base}/dashboard`,
      metadata: { userId: user.id },
      payment_method_collection: "if_required",
      subscription_data: {
        trial_period_days: 7,
        metadata: { userId: user.id },
      },
    });

    if (!session.url) {
      return NextResponse.json({ error: "Checkout session missing URL." }, { status: 500 });
    }

    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("[create-checkout]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Checkout failed." },
      { status: 500 }
    );
  }
}
