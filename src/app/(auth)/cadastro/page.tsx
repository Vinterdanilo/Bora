import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Criar conta" };

export default async function SignupPage() {
  if (await getUser()) redirect("/painel");
  return (
    <div className="mx-auto max-w-sm px-4 py-12">
      <h1 className="mb-2 text-2xl font-bold">Crie sua conta de organizador</h1>
      <p className="mb-6 text-sm text-zinc-600">Grátis para criar. Você só paga quando vende.</p>
      <SignupForm />
      <p className="mt-6 text-sm text-zinc-600">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-orange-700 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
