"use server";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const INVESTMENT_FOCUS_OPTIONS = ["AI", "SaaS", "Consumer", "FinTech"] as const;

type ActionState = { success: boolean; error?: string };

const isValidFocus = (value: string): value is (typeof INVESTMENT_FOCUS_OPTIONS)[number] =>
  (INVESTMENT_FOCUS_OPTIONS as readonly string[]).includes(value);

const MISSING_COLUMN_REGEX = /Could not find the '([^']+)' column of 'investor_profiles'/i;
const LINKEDIN_PREFIX = "linkedin.com/in/";

const isValidLinkedInProfileUrl = (value: string) => {
  const normalized = value.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  return normalized.toLowerCase().startsWith(LINKEDIN_PREFIX);
};

async function insertInvestorProfileWithFallback(
  supabaseAdmin: SupabaseClient,
  row: Record<string, unknown>
) {
  const payload = { ...row };
  while (true) {
    const { error } = await supabaseAdmin.from("investor_profiles").insert(payload);
    if (!error) return null;

    const missingColumnMatch = error.message.match(MISSING_COLUMN_REGEX);
    if (!missingColumnMatch) return error;

    const missingColumn = missingColumnMatch[1];
    if (!(missingColumn in payload)) return error;
    delete payload[missingColumn];
  }
}

export async function investorSignup(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !supabaseAnonKey) {
      return { success: false, error: "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY." };
    }
    if (!supabaseServiceRoleKey) {
      return { success: false, error: "Missing SUPABASE_SERVICE_ROLE_KEY." };
    }

    const emailRaw = formData.get("email");
    const passwordRaw = formData.get("password");
    const fullNameRaw = formData.get("fullName");
    const vcFirmRaw = formData.get("vcFirm");
    const linkedinUrlRaw = formData.get("linkedinUrl");
    const focusRaw = formData.getAll("investmentFocus");

    if (
      typeof emailRaw !== "string" ||
      typeof passwordRaw !== "string" ||
      typeof fullNameRaw !== "string" ||
      typeof vcFirmRaw !== "string" ||
      typeof linkedinUrlRaw !== "string"
    ) {
      return { success: false, error: "Missing required fields." };
    }

    const email = emailRaw.trim();
    const password = passwordRaw;
    const fullName = fullNameRaw.trim();
    const vcFirm = vcFirmRaw.trim();
    const linkedinUrl = linkedinUrlRaw.trim();
    const investmentFocus = focusRaw
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.trim())
      .filter((v) => v.length > 0)
      .filter(isValidFocus);

    if (!email || !password || !fullName || !vcFirm || !linkedinUrl || investmentFocus.length === 0) {
      return { success: false, error: "Please complete all fields and select at least one focus area." };
    }

    if (!isValidLinkedInProfileUrl(linkedinUrl)) {
      return { success: false, error: `LinkedIn URL must start with ${LINKEDIN_PREFIX}` };
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          role: "investor",
          full_name: fullName,
        },
      },
    });

    if (signUpError) {
      return { success: false, error: signUpError.message };
    }

    if (!data?.user) {
      return { success: false, error: "Signup failed: no user returned from Supabase." };
    }

    const userId = data.user.id;
    if (!userId) {
      return { success: false, error: "Signup succeeded, but no user id was returned." };
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const insertError = await insertInvestorProfileWithFallback(supabaseAdmin, {
      // Some schemas use `id` as the PK (NOT NULL). Others use `user_id`.
      // Provide both; fallback logic will drop missing columns if needed.
      id: userId,
      user_id: userId,
      full_name: fullName,
      vc_firm_name: vcFirm,
      linkedin_url: linkedinUrl,
      investment_focus: investmentFocus,
      status: "pending",
    });

    if (insertError) {
      return { success: false, error: `Could not create investor profile: ${insertError.message}` };
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Investor signup failed." };
  }
}

