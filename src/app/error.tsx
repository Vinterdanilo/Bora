"use client";

import { buttonClass } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Algo deu errado</h1>
      <p className="text-zinc-600">Tivemos um problema ao carregar esta página. Tente de novo em instantes.</p>
      <button onClick={reset} className={buttonClass}>
        Tentar de novo
      </button>
    </div>
  );
}
