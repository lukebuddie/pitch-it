import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe/client";

export const runtime = "nodejs";

function subscriptionUserId(sub: Stripe.Subscription): string | null {
  const m = sub.metadata?.userId?.trim();
  if (m) return m;
  return null;
}

function customerId(sub: Stripe.Subscription): string | null {
  const c = sub.customer;
  if (typeof c === "string") return c;
  if (c && typeof c === "object" && "id" in c && typeof (c as { id: string }).id === "string") {
    return (c as { id: string }).id;
  }
  return null;
}

/** Stripe webhook payloads still include `current_period_end`; v21 TS types omit it. */
function subscriptionPeriodEndIso(sub: Stripe.Subscription): string | null {
  const endUnix = (sub as Stripe.Subscription & { current_period_end?: number }).current_period_end;
  if (typeof endUnix !== "number" || endUnix <= 0) return null;
  return new Date(endUnix * 1000).toISOString();
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    console.error("[stripe/webhook] STRIPE_WEBHOOK_SECRET is not set.");
    return NextResponse.json({ error: "Webhook not configured." }, { status: 500 });
  }

  let admin;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
  }

  const body = await request.text();
  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing stripe-signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err) {
    console.warn("[stripe/webhook] signature:", err);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = subscriptionUserId(sub);
        if (!userId) {
          console.warn("[stripe/webhook] subscription missing metadata.userId", sub.id);
          break;
        }

        const cust = customerId(sub);
        const periodEnd = subscriptionPeriodEndIso(sub);

        const status = sub.status;
        const isPro = status === "active" || status === "trialing" || status === "past_due";

        if (isPro) {
          const { error } = await admin.from("user_tiers").upsert(
            {
              user_id: userId,
              tier: "founder_pro",
              stripe_customer_id: cust,
              stripe_subscription_id: sub.id,
              tier_expires_at: periodEnd,
            },
            { onConflict: "user_id" }
          );
          if (error) {
            console.error("[stripe/webhook] upsert user_tiers:", error.message);
            return NextResponse.json({ error: error.message }, { status: 500 });
          }
        } else {
          const { error } = await admin.from("user_tiers").upsert(
            {
              user_id: userId,
              tier: "free",
              stripe_customer_id: cust,
              stripe_subscription_id: sub.id,
              tier_expires_at: periodEnd,
            },
            { onConflict: "user_id" }
          );
          if (error) {
            console.error("[stripe/webhook] upsert user_tiers (non-active):", error.message);
            return NextResponse.json({ error: error.message }, { status: 500 });
          }
        }
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const userId = subscriptionUserId(sub);
        if (!userId) {
          console.warn("[stripe/webhook] deleted subscription missing metadata.userId", sub.id);
          break;
        }

        const { error } = await admin.from("user_tiers").upsert(
          {
            user_id: userId,
            tier: "free",
            stripe_customer_id: null,
            stripe_subscription_id: null,
            tier_expires_at: null,
          },
          { onConflict: "user_id" }
        );
        if (error) {
          console.error("[stripe/webhook] downgrade user_tiers:", error.message);
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
        break;
      }
      default:
        break;
    }
  } catch (e) {
    console.error("[stripe/webhook] handler:", e);
    return NextResponse.json({ error: "Webhook handler failed." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
