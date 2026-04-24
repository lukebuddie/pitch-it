import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
  );
}

if (supabaseAnonKey.startsWith("your-")) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_ANON_KEY is still a placeholder. Replace it with your real Supabase anon/publishable key."
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
