"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type InvestorRow = {
  id: string;
  user_id?: string | null;
  full_name?: string | null;
  vc_firm_name?: string | null;
  linkedin_url?: string | null;
  is_verified?: boolean | null;
  created_at?: string | null;
};

export default function AdminVerifyPage() {
  const router = useRouter();
  const [rows, setRows] = useState<InvestorRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVerifyingId, setIsVerifyingId] = useState<string | null>(null);

  const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL;

  const isAuthorized = useMemo(() => Boolean(adminEmail), [adminEmail]);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        router.push("/login");
        return;
      }

      const userEmail = session.user.email ?? "";
      if (!adminEmail || userEmail.toLowerCase() !== adminEmail.toLowerCase()) {
        setError("Forbidden.");
        setIsLoading(false);
        return;
      }

      const response = await fetch("/api/admin/investors/pending", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const payload = (await response.json()) as { rows?: InvestorRow[]; error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Failed to load pending investors.");
        setIsLoading(false);
        return;
      }

      setRows(payload.rows ?? []);
      setIsLoading(false);
    };

    void load();
  }, [adminEmail, router]);

  const verify = async (id: string) => {
    setIsVerifyingId(id);
    setError(null);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      router.push("/login");
      return;
    }

    const response = await fetch("/api/admin/investors/verify", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id }),
    });

    const payload = (await response.json()) as { success?: boolean; error?: string };
    if (!response.ok || !payload.success) {
      setError(payload.error ?? "Failed to verify investor.");
      setIsVerifyingId(null);
      return;
    }

    setRows((prev) => prev.filter((row) => row.id !== id));
    setIsVerifyingId(null);
  };

  if (!isAuthorized) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-4 text-zinc-500">
        Set `NEXT_PUBLIC_ADMIN_EMAIL` and `ADMIN_EMAIL` in `.env.local`.
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white px-4 py-10 text-zinc-900">
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Admin Verification</h1>
            <p className="mt-1 text-sm text-zinc-500">Review and approve investor accounts.</p>
          </div>
          <Link className="text-sm text-zinc-500 hover:text-zinc-900" href="/">
            Back to Landing
          </Link>
        </div>

        {error ? <p className="rounded-2xl border border-rose-200 bg-white p-3 text-sm text-rose-500">{error}</p> : null}

        <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-playful">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Firm</th>
                <th className="px-4 py-3">LinkedIn</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td className="px-4 py-4 text-zinc-500" colSpan={4}>
                    Loading pending investors...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-zinc-500" colSpan={4}>
                    No pending investors.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-t border-zinc-800">
                    <td className="px-4 py-4 text-zinc-900">{row.full_name ?? "Unknown"}</td>
                    <td className="px-4 py-4 text-zinc-500">{row.vc_firm_name ?? "—"}</td>
                    <td className="px-4 py-4">
                      {row.linkedin_url ? (
                        <a
                          href={row.linkedin_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-pitch-green hover:opacity-80"
                        >
                          {row.linkedin_url}
                        </a>
                      ) : (
                        <span className="text-zinc-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => void verify(row.id)}
                        disabled={isVerifyingId === row.id}
                        className="rounded-2xl bg-pitch-green px-3 py-2 text-xs font-semibold text-white shadow-playful transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
                      >
                        {isVerifyingId === row.id ? "Verifying..." : "Verify"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

