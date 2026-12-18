import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { centsToInput, formatBRL, formatDateTime, toLocalInput } from "@/lib/format";
import { STATUS_LABEL, eventImageUrl, type EventRow, type TicketTypeRow } from "@/lib/events";
import { platformFeeBps } from "@/lib/fees";
import { Alert, Badge, buttonClass, secondaryButtonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import {
  deleteDraftEvent,
  deleteTicketType,
  saveTicketType,
  setEventStatus,
  toggleTicketType,
  updateEvent,
} from "../../actions";
import { EventForm } from "../../event-form";
import { TicketTypeForm } from "./ticket-type-form";

export const metadata = { title: "Editar evento" };

const ERRORS: Record<string, string> = {
  "sem-ingresso": "Cadastre ao menos um tipo de ingresso ativo antes de publicar.",
  status: "Não foi possível mudar o status do evento.",
};

export default async function EditEventPage({ params, searchParams }: PageProps<"/painel/eventos/[id]">) {
  const { id } = await params;
  const { erro } = await searchParams;
  const user = await getUser();
  if (!user) redirect("/entrar");

  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .eq("organizer_id", user.id)
    .maybeSingle<EventRow>();
  if (!event) notFound();

  const { data: ticketTypes } = await supabase
    .from("ticket_types")
    .select("*")
    .eq("event_id", id)
    .order("sort_order")
    .returns<TicketTypeRow[]>();

  const feePercent = `${(platformFeeBps() / 100).toLocaleString("pt-BR")}%`;
  const published = event.status === "published";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/painel" className="text-sm text-zinc-500 hover:text-zinc-800">
        ← Meus eventos
      </Link>

      <div className="mb-6 mt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{event.title}</h1>
          <Badge tone={published ? "green" : "zinc"}>{STATUS_LABEL[event.status]}</Badge>
        </div>
        <div className="flex gap-2">
          {published && (
            <Link href={`/e/${event.slug}`} target="_blank" className={secondaryButtonClass}>
              Ver página pública
            </Link>
          )}
          <form action={setEventStatus.bind(null, event.id, published ? "draft" : "published")}>
            <SubmitButton
              className={published ? secondaryButtonClass : buttonClass}
              pendingText={published ? "Despublicando..." : "Publicando..."}
            >
              {published ? "Despublicar" : "Publicar evento"}
            </SubmitButton>
          </form>
        </div>
      </div>

      {typeof erro === "string" && ERRORS[erro] && (
        <div className="mb-4">
          <Alert>{ERRORS[erro]}</Alert>
        </div>
      )}
      {published && (
        <div className="mb-6">
          <Alert kind="ok">
            Evento publicado em <span className="font-mono">/e/{event.slug}</span>. Compartilhe esse link.
          </Alert>
        </div>
      )}

      <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Ingressos</h2>
        {ticketTypes?.length ? (
          <ul className="mb-6 divide-y divide-zinc-200 rounded-lg border border-zinc-200">
            {ticketTypes.map((t) => (
              <li key={t.id} className="p-4">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {t.name} {!t.is_active && <Badge>Pausado</Badge>}
                      </p>
                      <p className="text-sm text-zinc-500">
                        {t.price_cents === 0 ? "Grátis" : formatBRL(t.price_cents)} · {t.sold}/{t.quantity} vendidos
                      </p>
                    </div>
                    <span className="text-sm text-orange-700">Editar</span>
                  </summary>
                  <div className="mt-4 border-t border-zinc-100 pt-4">
                    <TicketTypeForm
                      action={saveTicketType.bind(null, event.id, t.id)}
                      submitLabel="Salvar ingresso"
                      feePercent={feePercent}
                      defaults={{
                        name: t.name,
                        description: t.description,
                        price: centsToInput(t.price_cents),
                        quantity: t.quantity,
                        max_per_order: t.max_per_order,
                      }}
                    />
                    <div className="mt-3 flex gap-2">
                      <form action={toggleTicketType.bind(null, event.id, t.id, !t.is_active)}>
                        <SubmitButton className={secondaryButtonClass} pendingText="...">
                          {t.is_active ? "Pausar vendas" : "Retomar vendas"}
                        </SubmitButton>
                      </form>
                      {t.sold === 0 && (
                        <form action={deleteTicketType.bind(null, event.id, t.id)}>
                          <SubmitButton className={secondaryButtonClass} pendingText="Excluindo...">
                            Excluir
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-zinc-600">Nenhum ingresso ainda. Crie o primeiro abaixo.</p>
        )}
        <details open={!ticketTypes?.length} className="rounded-lg bg-zinc-50 p-4">
          <summary className="cursor-pointer font-medium">+ Novo tipo de ingresso</summary>
          <div className="mt-4">
            <TicketTypeForm
              action={saveTicketType.bind(null, event.id, null)}
              submitLabel="Criar ingresso"
              feePercent={feePercent}
            />
          </div>
        </details>
      </section>

      <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-6">
        <h2 className="mb-1 text-lg font-semibold">Dados do evento</h2>
        <p className="mb-4 text-sm text-zinc-500">{formatDateTime(event.starts_at)}</p>
        <EventForm
          action={updateEvent.bind(null, event.id)}
          submitLabel="Salvar alterações"
          imageUrl={eventImageUrl(event.image_path)}
          defaults={{
            title: event.title,
            description: event.description,
            starts_at: toLocalInput(event.starts_at),
            ends_at: toLocalInput(event.ends_at),
            venue_name: event.venue_name,
            venue_address: event.venue_address,
            city: event.city,
          }}
        />
      </section>

      {event.status === "draft" && (
        <form action={deleteDraftEvent.bind(null, event.id)} className="text-right">
          <SubmitButton className="text-sm text-red-600 hover:underline" pendingText="Excluindo...">
            Excluir rascunho
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
