import Link from "next/link";
import { buttonClass, secondaryButtonClass } from "@/components/ui";

export default function Home() {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start gap-6 px-4 py-20">
      <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
        Seu evento, <span className="text-orange-600">bora</span> vender?
      </h1>
      <p className="max-w-xl text-lg text-zinc-600">
        Crie a página do evento, venda ingressos com PIX ou cartão e faça o check-in pelo celular. O dinheiro vai
        direto para a sua conta.
      </p>
      <div className="flex gap-3">
        <Link href="/cadastro" className={buttonClass}>
          Criar meu evento
        </Link>
        <Link href="/entrar" className={secondaryButtonClass}>
          Já tenho conta
        </Link>
      </div>
    </section>
  );
}
