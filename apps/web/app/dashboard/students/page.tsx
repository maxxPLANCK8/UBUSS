"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { createSupabaseBrowserClient } from "@/lib/supabase";

type StudentRow = {
  id?: string;
  name?: string | null;
  grade?: string | null;
  buses?:
    | { plate_number?: string | null }
    | { plate_number?: string | null }[]
    | null;
  stops?: { name?: string | null } | { name?: string | null }[] | null;
};

function firstJoin<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function StudentsPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadStudents() {
      const { data, error: studentsError } = await supabase
        .from("students")
        .select("id,name,grade,buses(plate_number),stops(name)")
        .order("name", { ascending: true })
        .limit(40);

      if (!isMounted) {
        return;
      }

      if (studentsError) {
        setError(studentsError.message);
        return;
      }

      setStudents((data as StudentRow[] | null) ?? []);
    }

    void loadStudents();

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
              Manage students
            </h1>
          </div>
          <button className="min-h-11 rounded-full bg-[#F59E0B] px-5 py-2 text-sm font-black text-[#0A0F1E]">
            Add student
          </button>
        </header>

        <section className="overflow-hidden rounded-3xl border border-white/10 bg-white text-slate-950">
          <div className="grid grid-cols-1 gap-0 divide-y divide-slate-100 md:hidden">
            {students.map((student) => {
              const bus = firstJoin(student.buses);
              const stop = firstJoin(student.stops);

              return (
                <article className="p-4" key={student.id}>
                  <p className="text-lg font-black">
                    {student.name ?? "Student"}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-500">
                    {student.grade ?? "Grade not set"}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="font-bold text-slate-400">Bus</p>
                      <p className="font-black">{bus?.plate_number ?? "-"}</p>
                    </div>
                    <div>
                      <p className="font-bold text-slate-400">Stop</p>
                      <p className="font-black">{stop?.name ?? "-"}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <table className="hidden w-full border-collapse text-left md:table">
            <thead className="bg-slate-50 text-xs uppercase tracking-[0.16em] text-slate-400">
              <tr>
                <th className="px-5 py-4">Student</th>
                <th className="px-5 py-4">Grade</th>
                <th className="px-5 py-4">Bus</th>
                <th className="px-5 py-4">Stop</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((student) => {
                const bus = firstJoin(student.buses);
                const stop = firstJoin(student.stops);

                return (
                  <tr key={student.id}>
                    <td className="px-5 py-4 font-black">
                      {student.name ?? "Student"}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-600">
                      {student.grade ?? "-"}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-600">
                      {bus?.plate_number ?? "-"}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-600">
                      {stop?.name ?? "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!students.length ? (
            <div className="p-8 text-center text-sm font-bold text-slate-500">
              {error ?? "No students found."}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
