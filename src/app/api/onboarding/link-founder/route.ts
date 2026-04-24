import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ error: "Missing Supabase server env vars." }, { status: 500 });
    }

    const body = (await request.json()) as { pitchId?: string; founderEmail?: string; founderId?: string };
    const pitchId = body.pitchId?.trim();
    const founderEmail = body.founderEmail?.trim();
    const founderId = body.founderId?.trim();

    if (!pitchId || !founderEmail) {
      return NextResponse.json({ error: "pitchId and founderEmail are required." }, { status: 400 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const row: Record<string, string> = { founder_email: founderEmail };
    if (founderId) {
      row.founder_id = founderId;
    }

    const { error } = await supabaseAdmin.from("pitches").update(row).eq("id", pitchId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to link founder to pitch." },
      { status: 500 }
    );
  }
}
