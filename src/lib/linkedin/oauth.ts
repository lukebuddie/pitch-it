import type { LinkedInTokenResponse, LinkedInUserInfo, LinkedInOAuthErrorResponse } from "./types";

const AUTH_BASE = "https://www.linkedin.com/oauth/v2";
const USERINFO = "https://api.linkedin.com/v2/userinfo";

/** Public origin for redirects (respects proxies in production). */
export function getRequestOrigin(request: Request): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost:3000";
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export function getLinkedInConfig() {
  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Missing LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET, or LINKEDIN_REDIRECT_URI (e.g. http://localhost:3000/api/auth/linkedin/callback)."
    );
  }
  return { clientId, clientSecret, redirectUri };
}

/** Scopes: openid profile email (OIDC) */
export function buildLinkedInAuthorizeUrl(state: string): string {
  const { clientId, redirectUri } = getLinkedInConfig();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    scope: "openid profile email",
  });
  return `${AUTH_BASE}/authorization?${params.toString()}`;
}

export async function exchangeLinkedInCode(code: string): Promise<LinkedInTokenResponse> {
  const { clientId, clientSecret, redirectUri } = getLinkedInConfig();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(`${AUTH_BASE}/accessToken`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const json = (await res.json()) as LinkedInTokenResponse & LinkedInOAuthErrorResponse;
  if (!res.ok) {
    throw new Error(json.error_description ?? json.error ?? `Token exchange failed (${res.status})`);
  }
  return json as LinkedInTokenResponse;
}

export async function fetchLinkedInUserInfo(accessToken: string): Promise<LinkedInUserInfo> {
  const res = await fetch(USERINFO, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const json = (await res.json()) as LinkedInUserInfo & LinkedInOAuthErrorResponse;
  if (!res.ok) {
    throw new Error(json.error_description ?? json.error ?? `userinfo failed (${res.status})`);
  }
  return json as LinkedInUserInfo;
}
