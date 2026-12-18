import Link from "next/link";
import { buttonClass, secondaryButtonClass } from "@/components/ui";

export default function Home() {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start gap-6 px-4 py-16 sm:py-20">
      <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
        Seu evento, <span className="text-orange-600">bora</span> vender?
      </h1>
      <p className="max-w-xl text-lg text-zinc-600">
        Crie a página do evento, venda ingressos com PIX ou cartão e faça o check-in pelo celular. O dinheiro vai
        direto para a sua conta.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/cadastro" className={buttonClass}>
          Criar meu evento
        </Link>
        <Link href="/entrar" className={secondaryButtonClass}>
          Já tenho conta
        </Link>
      </div>
      <ol className="mt-10 grid w-full gap-6 border-t border-zinc-200 pt-10 sm:grid-cols-3">
        {[
          ["Crie o evento", "Nome, data, local, imagem e os tipos de ingresso. Grátis ou pago."],
          ["Divulgue o link", "Cada evento tem uma página própria, pronta para o WhatsApp e o Instagram."],
          ["Faça o check-in", "No dia, leia o QR Code dos ingressos pelo celular, sem app."],
        ].map(([title, text], i) => (
          <li key={title} className="flex flex-col gap-1">
            <span className="text-sm font-bold text-orange-600 tabular-nums">0{i + 1}</span>
            <span className="font-semibold">{title}</span>
            <span className="text-sm text-zinc-600">{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
