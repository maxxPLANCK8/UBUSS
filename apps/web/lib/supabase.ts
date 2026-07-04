"use client";

import { createBrowserClient } from "@supabase/ssr";

const FALLBACK_SUPABASE_URL = "https://missing-supabase-url.invalid";
const FALLBACK_SUPABASE_ANON_KEY = "missing-supabase-anon-key";

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return createBrowserClient(
    url || FALLBACK_SUPABASE_URL,
    anonKey || FALLBACK_SUPABASE_ANON_KEY,
  );
}
