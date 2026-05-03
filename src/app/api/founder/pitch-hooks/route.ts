import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { generatePitchHook, type PitchHookInput } from "@/lib/ai/generatePitchHook";

type PitchHookRequestItem = PitchHookInput & { id?: string | null };
type Body = { pitches?: PitchHookRequestItem[] };

export async function POST(request: Request) {
  let admin;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
  }

  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);
  if (authError || !user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const pitches = Array.isArray(body.pitches) ? body.pitches : [];
  const limited = pitches.slice(0, 10);

  const items = await Promise.all(
    limited.map(async (pitch) => {
      const fallback = pitch.traction_metric?.trim() || "";
      if (!pitch.traction_metric?.trim()) {
        return { id: pitch.id ?? "", hook: fallback };
      }
      try {
        const hook = await generatePitchHook(pitch);
        return { id: pitch.id ?? "", hook };
      } catch {
        return { id: pitch.id ?? "", hook: fallback };
      }
    })
  );

  return NextResponse.json({ success: true, hooks: items });
}
