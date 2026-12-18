import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";

/**
 * Cliente com a chave secreta: IGNORA RLS. Use só no servidor, em fluxos
 * controlados (checkout, webhook de pagamento, check-in).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY não configurada");
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      // Sem cache nem memoização do Next: o mesmo SELECT feito antes e depois de uma
      // escrita na mesma renderização precisa ver o dado novo.
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? new AbortController().signal }),
    },
  });
}
