import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { Alert } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  if (await getUser()) redirect("/painel");
  const { next, erro } = await searchParams;
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="mb-6 text-2xl font-bold">Entrar como organizador</h1>
      {erro === "link" && (
        <div className="mb-4">
          <Alert>O link de confirmação é inválido ou expirou. Tente entrar ou crie a conta novamente.</Alert>
        </div>
      )}
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-sm text-zinc-600">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-medium text-orange-700 hover:underline">
          Cadastre-se
        </Link>
      </p>
    </div>
  );
}
