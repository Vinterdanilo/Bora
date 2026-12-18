import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <p className="text-sm font-semibold text-orange-700">Erro 404</p>
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <p className="text-zinc-600">
        O link pode estar errado, ou o evento saiu do ar. Confira o endereço com quem te enviou.
      </p>
      <Link href="/" className={buttonClass}>
        Ir para o início
      </Link>
    </div>
  );
}
