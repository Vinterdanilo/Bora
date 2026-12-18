import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { signOut } from "@/app/(auth)/actions";

export async function SiteHeader() {
  const user = await getUser();
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-1.5">
        <Link href="/" className="flex min-h-11 items-center text-xl font-black tracking-tight text-orange-600">
          bora
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          {user ? (
            <>
              <Link href="/painel" className="flex min-h-11 items-center px-2 font-medium text-zinc-700 hover:text-zinc-900">
                Eventos
              </Link>
              <Link href="/painel/conta" className="flex min-h-11 items-center px-2 font-medium text-zinc-700 hover:text-zinc-900">
                Recebimentos
              </Link>
              <form action={signOut}>
                <button className="min-h-11 px-2 text-zinc-500 hover:text-zinc-900">Sair</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/entrar" className="flex min-h-11 items-center px-2 text-zinc-700 hover:text-zinc-900">
                Entrar
              </Link>
              <Link
                href="/cadastro"
                className="flex min-h-10 items-center rounded-lg bg-orange-600 px-3 font-semibold text-white hover:bg-orange-700"
              >
                Criar evento
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap gap-4 px-4 py-6 text-xs text-zinc-500">
        <span>© {new Date().getFullYear()} Bora</span>
        <Link href="/termos" className="hover:text-zinc-800">
          Termos de uso
        </Link>
        <Link href="/privacidade" className="hover:text-zinc-800">
          Política de privacidade
        </Link>
      </div>
    </footer>
  );
}
