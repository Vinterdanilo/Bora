import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL, type EventRow } from "@/lib/events";
import { Badge, buttonClass } from "@/components/ui";

export const metadata = { title: "Meus eventos" };

type Row = Pick<EventRow, "id" | "slug" | "title" | "starts_at" | "city" | "status"> & {
  ticket_types: { quantity: number; sold: number; is_active: boolean }[];
};

export default async function DashboardPage() {
  const user = await getUser();
  if (!user) redirect("/entrar");
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, slug, title, starts_at, city, status, ticket_types(quantity, sold, is_active)")
    .eq("organizer_id", user.id)
    .order("starts_at", { ascending: true })
    .returns<Row[]>();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Meus eventos</h1>
        {!!events?.length && (
          <Link href="/painel/eventos/novo" className={buttonClass}>
            Novo evento
          </Link>
        )}
      </div>
      {!events?.length ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
          <div>
            <p className="font-semibold text-zinc-900">Nenhum evento ainda</p>
            <p className="mt-1 text-sm text-zinc-600">
              Crie o evento, cadastre os ingressos e publique. Leva poucos minutos.
            </p>
          </div>
          <Link href="/painel/eventos/novo" className={buttonClass}>
            Criar meu primeiro evento
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {events.map((e) => {
            const sold = e.ticket_types.reduce((n, t) => n + t.sold, 0);
            const capacity = e.ticket_types.reduce((n, t) => n + t.quantity, 0);
            const noTickets = !e.ticket_types.some((t) => t.is_active);
            return (
              <li key={e.id}>
                <Link
                  href={`/painel/eventos/${e.id}`}
                  className="flex items-center justify-between gap-4 p-4 hover:bg-zinc-50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="text-sm text-zinc-500">
                      {formatDateTime(e.starts_at)} · {e.city}
                    </p>
                    <p className="mt-1 text-sm text-zinc-700">
                      {noTickets ? (
                        <span className="text-orange-700">Cadastre os ingressos para publicar</span>
                      ) : (
                        <>
                          <span className="font-medium tabular-nums">{sold}</span>
                          <span className="text-zinc-500"> de {capacity} ingressos vendidos</span>
                        </>
                      )}
                    </p>
                  </div>
                  <Badge tone={e.status === "published" ? "green" : e.status === "canceled" ? "red" : "zinc"}>
                    {STATUS_LABEL[e.status]}
                  </Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
