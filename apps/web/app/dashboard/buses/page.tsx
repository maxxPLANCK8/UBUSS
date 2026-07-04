"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { createSupabaseBrowserClient } from "@/lib/supabase";

type BusRow = {
  id?: string;
  plate_number?: string | null;
  name?: string | null;
  status?: string | null;
  drivers?: { name?: string | null } | { name?: string | null }[] | null;
  routes?: { name?: string | null } | { name?: string | null }[] | null;
};

function firstJoin<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function BusesPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [buses, setBuses] = useState<BusRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadBuses() {
      const { data, error: busesError } = await supabase
        .from("buses")
        .select("id,plate_number,name,status,drivers(name),routes(name)")
        .order("plate_number", { ascending: true })
        .limit(40);

      if (!isMounted) {
        return;
      }

      if (busesError) {
        setError(busesError.message);
        return;
      }

      setBuses((data as BusRow[] | null) ?? []);
    }

    void loadBuses();

    return () => {
      isMounted = false;
    };
  }, [supabase]);

  return (
    <main className="min-h-screen bg-[#0A0F1E] px-4 py-5 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              className="text-sm font-bold text-[#3B82F6]"
              href="/dashboard"
            >
              Back to overview
            </Link>
            <h1 className="mt-3 text-3xl font-black tracking-tight">
              Manage buses
            </h1>
          </div>
          <button className="min-h-11 rounded-full bg-[#F59E0B] px-5 py-2 text-sm font-black text-[#0A0F1E]">
            Add bus
          </button>
        </header>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {buses.map((bus) => {
            const driver = firstJoin(bus.drivers);
            const route = firstJoin(bus.routes);
            const isActive = bus.status === "active";

            return (
              <article
                className="rounded-3xl border border-white/10 bg-white p-5 text-slate-950 shadow-xl shadow-black/15"
                key={bus.id}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-400">
                      {bus.name ?? "School bus"}
                    </p>
                    <h2 className="mt-1 text-2xl font-black tracking-tight">
                      {bus.plate_number ?? "Unregistered"}
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black uppercase ${
                      isActive
                        ? "bg-blue-50 text-[#3B82F6]"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {bus.status ?? "idle"}
                  </span>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                      Driver
                    </p>
                    <p className="mt-2 font-black">
                      {driver?.name ?? "Unassigned"}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">
                      Route
                    </p>
                    <p className="mt-2 font-black">
                      {route?.name ?? "Unassigned"}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {!buses.length ? (
          <div className="rounded-3xl border border-white/10 bg-white p-8 text-center text-sm font-bold text-slate-500">
            {error ?? "No buses found."}
          </div>
        ) : null}
      </div>
    </main>
  );
}
