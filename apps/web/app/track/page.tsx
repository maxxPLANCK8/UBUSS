"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { BusTracker } from "@/components/map/BusTracker";
import { signOut } from "@/lib/auth";
import { createSupabaseBrowserClient } from "@/lib/supabase";

type StudentJoin = {
  id?: string | null;
  name?: string | null;
  bus_id?: string | null;
  stop_id?: string | null;
  buses?:
    | { plate_number?: string | null }
    | { plate_number?: string | null }[]
    | null;
  stops?:
    | {
        name?: string | null;
        routes?: { name?: string | null } | { name?: string | null }[] | null;
      }
    | {
        name?: string | null;
        routes?: { name?: string | null } | { name?: string | null }[] | null;
      }[]
    | null;
};

type ParentStudentRow = {
  students?: StudentJoin | StudentJoin[] | null;
};

type Child = {
  id: string;
  name: string;
  busId: string;
  busPlateNumber: string;
  routeName: string;
  stopId: string;
  stopName: string;
};

type RouteDetailsResponse = {
  routeName?: string | null;
  stopName?: string | null;
};

function getJoinedStudent(row: ParentStudentRow) {
  return Array.isArray(row.students) ? row.students[0] : row.students;
}

function getFirstJoin<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function TrackPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [children, setChildren] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [trackerStatus, setTrackerStatus] = useState({
    etaLabel: "Waiting for bus location...",
    hasEta: false,
    isArriving: false,
  });
  const [isSheetExpanded, setIsSheetExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchParentChildren() {
      setIsLoading(true);
      setError(null);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!isMounted) {
        return;
      }

      if (userError || !user) {
        router.replace("/auth");
        return;
      }

      const { data: parent, error: parentError } = await supabase
        .from("parents")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!isMounted) {
        return;
      }

      if (parentError) {
        setError(parentError.message);
        setIsLoading(false);
        return;
      }

      if (!parent) {
        setChildren([]);
        setIsLoading(false);
        return;
      }

      const { data: rows, error: childrenError } = await supabase
        .from("parent_students")
        .select(
          "students(id,name,bus_id,stop_id,buses(plate_number),stops(name,routes(name)))",
        )
        .eq("parent_id", parent.id);

      if (!isMounted) {
        return;
      }

      if (childrenError) {
        setError(childrenError.message);
        setIsLoading(false);
        return;
      }

      const baseChildren = (rows as ParentStudentRow[] | null | undefined)
        ?.map((row) => getJoinedStudent(row))
        .filter((student): student is StudentJoin => Boolean(student))
        .map((student) => {
          const bus = getFirstJoin(student.buses);
          const stop = getFirstJoin(student.stops);
          const route = getFirstJoin(stop?.routes);

          return {
            id: student.id ?? "",
            name: student.name?.trim() || "Child",
            busId: student.bus_id ?? "",
            busPlateNumber: bus?.plate_number?.trim() || "Bus assigned",
            routeName: route?.name?.trim() || "Route pending",
            stopId: student.stop_id ?? "",
            stopName: stop?.name?.trim() || "Stop pending",
          };
        })
        .filter((child) => child.id && child.busId && child.stopId);

      const {
        data: { session },
      } = await supabase.auth.getSession();

      const nextChildren = await Promise.all(
        (baseChildren ?? []).map(async (child) => {
          if (child.routeName !== "Route pending" || !session?.access_token) {
            return child;
          }

          try {
            const response = await fetch(
              `/api/route-details?stopId=${encodeURIComponent(child.stopId)}`,
              {
                headers: {
                  Authorization: `Bearer ${session.access_token}`,
                },
              },
            );

            if (!response.ok) {
              return child;
            }

            const details = (await response.json()) as RouteDetailsResponse;

            return {
              ...child,
              routeName: details.routeName?.trim() || child.routeName,
              stopName: details.stopName?.trim() || child.stopName,
            };
          } catch {
            return child;
          }
        }),
      );

      setChildren(nextChildren ?? []);
      setSelectedChildId((currentSelectedId) => {
        if (
          currentSelectedId &&
          nextChildren?.some((child) => child.id === currentSelectedId)
        ) {
          return currentSelectedId;
        }

        return nextChildren?.[0]?.id ?? null;
      });
      setIsLoading(false);
    }

    void fetchParentChildren();

    return () => {
      isMounted = false;
    };
  }, [router, supabase]);

  const selectedChild =
    children.find((child) => child.id === selectedChildId) ?? children[0];

  return (
    <main className="relative h-screen overflow-hidden bg-[#0A0F1E] text-white">
      <div className="absolute inset-0 z-0">
        {selectedChild ? (
          <BusTracker
            busId={selectedChild.busId}
            busPlateNumber={selectedChild.busPlateNumber}
            childStopId={selectedChild.stopId}
            onStatusChange={setTrackerStatus}
            routeName={selectedChild.routeName}
            stopName={selectedChild.stopName}
          />
        ) : (
          <div className="h-full w-full bg-[#0A0F1E]" />
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-36 bg-gradient-to-b from-[#0A0F1E]/80 via-[#0A0F1E]/36 to-transparent" />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
        <header className="pointer-events-auto flex items-center justify-between gap-4 px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.22em] text-[#3B82F6]">
              UBUS
            </p>
            <h1 className="mt-1 text-xl font-black tracking-tight drop-shadow-sm sm:text-2xl">
              Live map
            </h1>
          </div>

          <button
            className="min-h-11 rounded-full border border-white/15 bg-[#0A0F1E]/62 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-black/15 backdrop-blur-md transition hover:bg-[#0A0F1E]/78"
            onClick={() => {
              void signOut();
            }}
            type="button"
          >
            Sign out
          </button>
        </header>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-24 z-30">
        {isLoading ? (
          <section className="pointer-events-auto mx-4 flex items-center justify-center rounded-3xl bg-[#0A0F1E]/82 px-6 py-8 text-center shadow-2xl shadow-black/25 backdrop-blur-md sm:mx-auto sm:w-96">
            <div>
              <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-[#3B82F6]" />
              <p className="text-base font-semibold text-white">
                Loading your tracking view...
              </p>
            </div>
          </section>
        ) : error ? (
          <section className="pointer-events-auto mx-4 rounded-3xl border border-red-400/20 bg-red-500/90 px-6 py-5 shadow-2xl shadow-black/25 sm:mx-auto sm:w-96">
            <p className="font-semibold text-red-100">{error}</p>
          </section>
        ) : children.length === 0 ? (
          <section className="pointer-events-auto mx-4 flex items-center justify-center rounded-3xl bg-[#0A0F1E]/88 px-6 py-10 text-center shadow-2xl shadow-black/25 backdrop-blur-md sm:mx-auto sm:w-96">
            <div className="max-w-sm">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-base font-black text-[#3B82F6]">
                BUS
              </div>
              <h2 className="text-2xl font-bold">No children assigned yet.</h2>
              <p className="mt-3 text-base leading-7 text-white/68">
                Contact your school admin.
              </p>
            </div>
          </section>
        ) : selectedChild ? (
          <>
            {children.length > 1 ? (
              <div className="pointer-events-auto mx-4 flex gap-2 overflow-x-auto pb-1 sm:mx-6">
                {children.map((child) => {
                  const isSelected = child.id === selectedChild.id;

                  return (
                    <button
                      className={`min-h-11 shrink-0 rounded-full px-4 py-2 text-sm font-bold shadow-lg shadow-black/15 backdrop-blur-md transition ${
                        isSelected
                          ? "bg-[#3B82F6] text-white"
                          : "bg-[#0A0F1E]/58 text-white/78 hover:bg-[#0A0F1E]/76"
                      }`}
                      key={child.id}
                      onClick={() => setSelectedChildId(child.id)}
                      type="button"
                    >
                      {child.name}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      {selectedChild ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
          <section
            className={`pointer-events-auto mx-auto overflow-hidden rounded-t-[2rem] bg-[#0A0F1E] px-5 shadow-2xl shadow-black/40 transition-all duration-300 ease-in-out sm:w-[28rem] sm:rounded-t-[2rem] sm:px-6 ${
              isSheetExpanded
                ? "h-[26rem] pb-6 pt-3 sm:h-[25rem]"
                : "h-24 pb-4 pt-3"
            }`}
          >
            <button
              aria-expanded={isSheetExpanded}
              aria-label={
                isSheetExpanded
                  ? "Collapse trip details"
                  : "Expand trip details"
              }
              className="mx-auto mb-4 flex h-7 w-16 items-center justify-center rounded-full"
              onClick={() => setIsSheetExpanded((current) => !current)}
              type="button"
            >
              <span className="h-1.5 w-12 rounded-full bg-white/22 transition-colors hover:bg-white/34" />
            </button>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-white/42">
                  Now tracking
                </p>
                <h2 className="mt-1 text-xl font-black tracking-tight">
                  {selectedChild.name}
                </h2>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-black uppercase tracking-[0.08em] ${
                  trackerStatus.isArriving
                    ? "bg-[#F59E0B] text-[#0A0F1E]"
                    : "bg-[#3B82F6] text-white"
                }`}
              >
                {trackerStatus.hasEta ? trackerStatus.etaLabel : "ETA pending"}
              </span>
            </div>

            <div
              className={`transition-all duration-300 ease-in-out ${
                isSheetExpanded
                  ? "mt-5 translate-y-0 opacity-100"
                  : "mt-6 translate-y-4 opacity-0"
              }`}
            >
              <div className="rounded-3xl bg-white/[0.06] p-4">
                <p className="text-base font-black">{trackerStatus.etaLabel}</p>
                <p className="mt-1 text-sm leading-6 text-white/58">
                  {trackerStatus.hasEta
                    ? "Live location is active for this trip."
                    : "Live updates will appear here when the driver starts broadcasting."}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2">
                {[
                  ["Plate", selectedChild.busPlateNumber],
                  ["Route", selectedChild.routeName],
                  ["Stop", selectedChild.stopName],
                ].map(([label, value]) => (
                  <div
                    className="flex items-center justify-between gap-4 rounded-2xl bg-white/[0.05] px-4 py-3"
                    key={label}
                  >
                    <p className="text-xs font-black uppercase tracking-[0.16em] text-white/38">
                      {label}
                    </p>
                    <p className="text-right text-sm font-black text-white">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
