"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { getUserRole } from "@/lib/auth";
import { createSupabaseBrowserClient } from "@/lib/supabase";

export default function AuthPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isLoading) {
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (signInError) {
        throw signInError;
      }

      const userId = data.user?.id;
      if (!userId) {
        setError("Account not found");
        return;
      }

      const role = await getUserRole(userId, supabase);

      if (role === "admin") {
        router.replace("/dashboard");
        return;
      }

      if (role === "driver") {
        router.replace("/driver");
        return;
      }

      if (role === "parent") {
        router.replace("/track");
        return;
      }

      setError("Account not found");
    } catch (loginError) {
      const message =
        loginError instanceof Error
          ? loginError.message
          : "Unable to sign in. Please try again.";

      setError(
        message === "Failed to fetch"
          ? "Could not reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL in apps/web/.env.local."
          : message,
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0A0F1E] px-4 py-8 font-sans text-white sm:px-6">
      <section className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] shadow-2xl shadow-black/40 lg:grid-cols-[1fr_0.86fr]">
        <div className="relative min-h-[18rem] overflow-hidden border-b border-white/10 bg-[#071225] p-7 sm:p-9 lg:border-b-0 lg:border-r">
          <div className="absolute inset-0 opacity-80 [background:radial-gradient(circle_at_18%_20%,rgba(59,130,246,0.32),transparent_32%),radial-gradient(circle_at_90%_72%,rgba(245,158,11,0.18),transparent_34%)]" />
          <div className="absolute inset-x-8 bottom-10 top-24 rounded-[2rem] border border-white/10 bg-[#101827] shadow-2xl shadow-black/30">
            <div className="absolute left-[18%] top-[18%] h-3 w-3 rounded-full bg-[#F59E0B] shadow-[0_0_0_8px_rgba(245,158,11,0.14)]" />
            <div className="absolute right-[22%] top-[32%] h-3 w-3 rounded-full bg-white shadow-[0_0_0_8px_rgba(255,255,255,0.12)]" />
            <div className="absolute bottom-[28%] left-[30%] right-[20%] h-1 rounded-full bg-[#3B82F6]/50" />
            <div className="absolute bottom-[24%] left-[56%] flex h-10 w-10 items-center justify-center rounded-full bg-[#3B82F6] text-sm font-black shadow-lg shadow-blue-500/40">
              BUS
            </div>
          </div>
          <div className="relative">
            <p className="text-sm font-black uppercase tracking-[0.24em] text-[#3B82F6]">
              UBUS
            </p>
            <h1 className="mt-8 max-w-sm text-4xl font-black leading-[1.02] tracking-tight sm:text-5xl">
              Know where the school bus is.
            </h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-white/68">
              Real-time tracking for Kenyan schools, parents, and drivers.
            </p>
          </div>
        </div>

        <form
          className="bg-white p-7 text-slate-950 sm:p-9"
          onSubmit={handleSubmit}
        >
          <div className="mb-8">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#3B82F6]">
              Secure access
            </p>
            <h2 className="mt-3 text-3xl font-black tracking-tight">Sign in</h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Use the account created by your school.
            </p>
          </div>

          <div className="space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">
                Email
              </span>
              <input
                autoComplete="email"
                className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-950 outline-none transition focus:border-[#3B82F6] focus:bg-white focus:ring-4 focus:ring-blue-100"
                disabled={isLoading}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="parent@school.ac.ke"
                required
                type="email"
                value={email}
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">
                Password
              </span>
              <input
                autoComplete="current-password"
                className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-950 outline-none transition focus:border-[#3B82F6] focus:bg-white focus:ring-4 focus:ring-blue-100"
                disabled={isLoading}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                required
                type="password"
                value={password}
              />
            </label>

            <button
              className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#3B82F6] px-5 py-3.5 text-base font-black text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
              disabled={isLoading}
              type="submit"
            >
              {isLoading ? "Signing in..." : "Sign in"}
            </button>

            {error ? (
              <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </p>
            ) : null}
          </div>
        </form>
      </section>
    </main>
  );
}
