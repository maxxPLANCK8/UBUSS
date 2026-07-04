import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type ParentStudentStopRow = {
  students?: { stop_id?: string | null } | { stop_id?: string | null }[] | null;
};

type StopRouteRow = {
  name?: string | null;
  routes?: { name?: string | null } | { name?: string | null }[] | null;
};

function getFirstJoin<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export async function GET(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stopId = request.nextUrl.searchParams.get("stopId");
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 500 },
    );
  }

  if (!stopId || !token) {
    return NextResponse.json(
      { error: "Missing stop or session" },
      { status: 400 },
    );
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
  });
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const {
    data: { user },
    error: userError,
  } = await authClient.auth.getUser(token);

  if (userError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: parent } = await serviceClient
    .from("parents")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!parent?.id) {
    return NextResponse.json({ error: "Parent not found" }, { status: 403 });
  }

  const { data: rows } = await serviceClient
    .from("parent_students")
    .select("students(stop_id)")
    .eq("parent_id", parent.id);

  const ownsStop = ((rows as ParentStudentStopRow[] | null) ?? []).some(
    (row) => getFirstJoin(row.students)?.stop_id === stopId,
  );

  if (!ownsStop) {
    return NextResponse.json({ error: "Stop not found" }, { status: 404 });
  }

  const { data: stop, error: stopError } = await serviceClient
    .from("stops")
    .select("name,routes(name)")
    .eq("id", stopId)
    .single();

  if (stopError || !stop) {
    return NextResponse.json(
      { error: "Route details not found" },
      { status: 404 },
    );
  }

  const stopRow = stop as StopRouteRow;
  const route = getFirstJoin(stopRow.routes);

  return NextResponse.json({
    routeName: route?.name?.trim() || null,
    stopName: stopRow.name?.trim() || null,
  });
}
