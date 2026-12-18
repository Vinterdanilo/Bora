"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Cliente do navegador: só usa a chave publicável. Respeita RLS. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
