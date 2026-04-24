import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const adminEmailEnv = process.env.ADMIN_EMAIL?.trim();

if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
  throw new Error("Missing Supabase env vars for admin API routes.");
}

if (!adminEmailEnv) {
  throw new Error("Missing ADMIN_EMAIL env var.");
}

const adminEmail = adminEmailEnv;

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function requireAdmin(request: Request) {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : null;
  if (!token) {
    return { ok: false as const, status: 401, error: "Missing Authorization bearer token." };
  }

  const { data, error } = await supabaseAuth.auth.getUser(token);
  if (error || !data.user?.email) {
    return { ok: false as const, status: 401, error: error?.message ?? "Invalid session." };
  }

  if (data.user.email.toLowerCase() !== adminEmail.toLowerCase()) {
    return { ok: false as const, status: 403, error: "Forbidden." };
  }

  return { ok: true as const };
}

export async function POST(request: Request) {
  const adminCheck = await requireAdmin(request);
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const body = (await request.json()) as { id?: string };
  const id = body.id?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing investor profile id." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("investor_profiles").update({ is_verified: true }).eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

