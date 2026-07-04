"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createSupabaseBrowserClient } from "@/lib/supabase";

export type UserRole = "admin" | "driver" | "parent";

export async function getUserRole(
  userId: string,
  client: SupabaseClient = createSupabaseBrowserClient(),
): Promise<UserRole | null> {
  const { data: admin } = await client
    .from("admins")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (admin) {
    return "admin";
  }

  const { data: driver } = await client
    .from("drivers")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (driver) {
    return "driver";
  }

  const { data: parent } = await client
    .from("parents")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (parent) {
    return "parent";
  }

  return null;
}

export async function signOut() {
  const supabase = createSupabaseBrowserClient();
  await supabase.auth.signOut();
  window.location.assign("/auth");
}
