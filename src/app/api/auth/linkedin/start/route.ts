import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { buildLinkedInAuthorizeUrl, getLinkedInConfig, getRequestOrigin } from "@/lib/linkedin/oauth";

export const runtime = "nodejs";

/**
 * Starts LinkedIn OIDC (openid profile email). Optional: ?role=investor|founder&returnTo=/path
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const role = searchParams.get("role") === "founder" ? "founder" : "investor";
  const returnTo = searchParams.get("returnTo")?.trim() || "/investor";
  const loginPath = role === "founder" ? "/founder/login" : "/investor/login";
  const origin = getRequestOrigin(request);

  try {
    getLinkedInConfig();
  } catch (e) {
    const msg = e instanceof Error ? e.message : "LinkedIn OAuth is not configured.";
    return NextResponse.redirect(new URL(`${loginPath}?error=${encodeURIComponent(msg)}`, origin));
  }

  const state = crypto.randomUUID();
  const cookieStore = await cookies();
  cookieStore.set("li_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  cookieStore.set("li_oauth_role", role, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  cookieStore.set("li_oauth_return", returnTo, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const url = buildLinkedInAuthorizeUrl(state);
  return NextResponse.redirect(url);
}
