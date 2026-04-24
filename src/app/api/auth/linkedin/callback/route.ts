import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { after } from "next/server";
import { exchangeLinkedInCode, fetchLinkedInUserInfo, getRequestOrigin } from "@/lib/linkedin/oauth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { findAuthUserIdByEmail } from "@/lib/auth/findAuthUserByEmail";
import { runInvestorEnrichmentPipeline } from "@/lib/linkedin-enrichment/pipeline";
import { inngest } from "@/inngest/client";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const err = searchParams.get("error");
  const errDesc = searchParams.get("error_description");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("li_oauth_state")?.value;
  const role = cookieStore.get("li_oauth_role")?.value ?? "investor";
  const returnTo = cookieStore.get("li_oauth_return")?.value ?? "/investor";

  cookieStore.delete("li_oauth_state");
  cookieStore.delete("li_oauth_role");
  cookieStore.delete("li_oauth_return");

  if (err) {
    return NextResponse.redirect(
      new URL(`/investor/login?error=${encodeURIComponent(errDesc ?? err)}`, getRequestOrigin(request))
    );
  }

  if (!code || !state || state !== expectedState) {
    return NextResponse.redirect(new URL("/investor/login?error=invalid_state", getRequestOrigin(request)));
  }

  let accessToken: string;
  let expiresIn: number;
  try {
    const token = await exchangeLinkedInCode(code);
    accessToken = token.access_token;
    expiresIn = token.expires_in;
  } catch (e) {
    return NextResponse.redirect(
      new URL(
        `/investor/login?error=${encodeURIComponent(e instanceof Error ? e.message : "token_exchange")}`,
        getRequestOrigin(request)
      )
    );
  }

  let userInfo: Awaited<ReturnType<typeof fetchLinkedInUserInfo>>;
  try {
    userInfo = await fetchLinkedInUserInfo(accessToken);
  } catch (e) {
    return NextResponse.redirect(
      new URL(
        `/investor/login?error=${encodeURIComponent(e instanceof Error ? e.message : "userinfo")}`,
        getRequestOrigin(request)
      )
    );
  }

  const email = userInfo.email?.trim();
  if (!email) {
    return NextResponse.redirect(new URL("/investor/login?error=missing_email", getRequestOrigin(request)));
  }

  const admin = createSupabaseAdmin();
  let authUserId = await findAuthUserIdByEmail(admin, email);

  if (!authUserId) {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        full_name: userInfo.name,
        linkedin_sub: userInfo.sub,
        provider: "linkedin_oidc",
      },
    });
    if (createError || !created.user) {
      return NextResponse.redirect(
        new URL(
          `/investor/login?error=${encodeURIComponent(createError?.message ?? "create_user")}`,
          getRequestOrigin(request)
        )
      );
    }
    authUserId = created.user.id;
  }

  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
  await admin.from("linkedin_oauth_accounts").upsert(
    {
      auth_user_id: authUserId,
      linkedin_sub: userInfo.sub,
      email,
      full_name: userInfo.name ?? null,
      picture_url: userInfo.picture ?? null,
      raw_userinfo: userInfo as unknown as Record<string, unknown>,
      access_token: accessToken,
      refresh_token: null,
      token_expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "linkedin_sub" }
  );

  const origin = getRequestOrigin(request);
  const redirectTo = `${origin}${returnTo.startsWith("/") ? returnTo : `/${returnTo}`}`;

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: {
      redirectTo,
    },
  });

  if (linkError || !linkData?.properties?.action_link) {
    return NextResponse.redirect(
      new URL(
        `/investor/login?error=${encodeURIComponent(linkError?.message ?? "magic_link")}`,
        origin
      )
    );
  }

  const shouldEnrich = role === "investor";
  if (shouldEnrich) {
    if (process.env.INNGEST_EVENT_KEY) {
      await inngest.send({
        name: "app/investor.enrichment.requested",
        data: { authUserId },
      });
    } else {
      after(async () => {
        try {
          await runInvestorEnrichmentPipeline(authUserId);
        } catch (e) {
          console.error("[linkedin callback] enrichment pipeline", e);
        }
      });
    }
  }

  return NextResponse.redirect(linkData.properties.action_link);
}
