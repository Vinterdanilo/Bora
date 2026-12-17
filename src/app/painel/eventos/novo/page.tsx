import Link from "next/link";
import { createEvent } from "../../actions";
import { EventForm } from "../../event-form";

export const metadata = { title: "Novo evento" };

export default function NewEventPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/painel" className="text-sm text-zinc-500 hover:text-zinc-800">
        ← Meus eventos
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-bold">Novo evento</h1>
      <p className="mb-6 text-sm text-zinc-600">
        O evento começa como rascunho. Depois de criar, você cadastra os ingressos e publica.
      </p>
      <div className="rounded-xl border border-zinc-200 bg-white p-6">
        <EventForm action={createEvent} submitLabel="Criar evento" />
      </div>
    </div>
  );
}
