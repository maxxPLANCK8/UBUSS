"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { signOut } from "@/lib/auth";
import { createSupabaseBrowserClient } from "@/lib/supabase";

type Metric = {
  label: string;
  table: string;
  value: number | null;
};

const initialMetrics: Metric[] = [
  { label: "Students", table: "students", value: null },
  { label: "Buses", table: "buses", value: null },
  { label: "Routes", table: "routes", value: null },
  { label: "Parents", table: "parents", value: null },
];

const navItems = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/students", label: "Students" },
  { href: "/dashboard/buses", label: "Buses" },
];

export default function DashboardPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [metrics, setMetrics] = useState(initialMetrics);
  const [activeTrips, setActiveTrips] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadDashboard() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data: admin } = user
        ? await supabase
            .from("admins")
            .select("school_id")
            .eq("user_id", user.id)
            .maybeSingle()
        : { data: null };

      const schoolId =
        admin && "school_id" in admin
          ? (admin.school_id as string | null)
          : null;

      const nextMetrics = await Promise.all(
        initialMetrics.map(async (metric) => {
          let query = supabase
            .from(metric.table)
            .select("id", { count: "exact", head: true });

          if (metric.table === "routes" && schoolId) {
            query = query.eq("school_id", schoolId);
          }

          const { count } = await query;

          return { ...metric, value: count ?? 0 };
        }),
      );

      const { count } = await supabase
        .from("trips")
        .select("id", { count: "exact", head: true })
        .eq("status", "active");

      if (!isMounted) {
        return;
      }

      setMetrics(nextMetrics);
      setActiveTrips(count ?? 0);
    }

    void loadDashboard();

    return () => {
      isMounted = false;
    };
  }, [supabase]);

  return (
    <main className="min-h-screen bg-[#0A0F1E] text-white">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.22em] text-[#3B82F6]">
              UBUS Admin
            </p>
            <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              School operations
            </h1>
          </div>
          <button
            className="min-h-11 rounded-full border border-white/15 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/10"
            onClick={() => {
              void signOut();
            }}
            type="button"
          >
            Sign out
          </button>
        </header>

        <nav className="flex gap-2 overflow-x-auto">
          {navItems.map((item) => (
            <Link
              className="min-h-11 shrink-0 rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold text-white/78 transition hover:bg-white/15"
              href={item.href}
              key={item.href}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric) => (
            <article
              className="rounded-3xl border border-white/10 bg-white/[0.04] p-5"
              key={metric.table}
            >
              <p className="text-sm font-bold text-white/52">{metric.label}</p>
              <p className="mt-3 text-4xl font-black tracking-tight">
                {metric.value ?? "-"}
              </p>
            </article>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <article className="rounded-3xl border border-white/10 bg-[#3B82F6] p-6 shadow-2xl shadow-blue-500/20">
            <p className="text-sm font-black uppercase tracking-[0.18em] text-white/70">
              Live today
            </p>
            <p className="mt-5 text-6xl font-black tracking-tight">
              {activeTrips ?? "-"}
            </p>
            <p className="mt-3 text-base font-semibold text-white/78">
              buses currently broadcasting to parents
            </p>
          </article>

          <article className="rounded-3xl border border-white/10 bg-white p-6 text-slate-950">
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#3B82F6]">
              Admin focus
            </p>
            <h2 className="mt-3 text-2xl font-black tracking-tight">
              Keep every route accountable.
            </h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {["Assign students", "Check buses", "Review routes"].map(
                (task) => (
                  <div
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-bold text-slate-700"
                    key={task}
                  >
                    {task}
                  </div>
                ),
              )}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
