import Stripe from "stripe";

let cached: Stripe | null = null;

/**
 * Stripe client (lazy). Avoids throwing at module load when `STRIPE_SECRET_KEY` is missing in CI/build.
 * API version is pinned by the installed `stripe` SDK.
 */
export function getStripe(): Stripe {
  if (!cached) {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    if (!key) {
      throw new Error("STRIPE_SECRET_KEY is not set.");
    }
    cached = new Stripe(key);
  }
  return cached;
}
