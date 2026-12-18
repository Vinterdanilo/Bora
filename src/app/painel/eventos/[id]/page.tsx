import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { centsToInput, formatBRL, formatDateTime, toLocalInput } from "@/lib/format";
import { STATUS_LABEL, eventImageUrl, type EventRow, type TicketTypeRow } from "@/lib/events";
import { platformFeeBps } from "@/lib/fees";
import { Alert, Badge, dangerButtonClass, secondaryButtonClass } from "@/components/ui";
import { ConfirmSubmit } from "@/components/confirm-submit";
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
  "sem-mp": "Para publicar com ingressos pagos, conecte sua conta do Mercado Pago em Recebimentos.",
};

export default async function EditEventPage({ params, searchParams }: PageProps<"/painel/eventos/[id]">) {
  const { id } = await params;
  const { erro, criado } = await searchParams;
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

  const { data: buyers } = await supabase
    .from("event_buyers")
    .select("order_id, buyer_name, buyer_email, status, subtotal_cents, tickets, payment_method, paid_at, created_at")
    .eq("event_id", id)
    .in("status", ["paid", "pending"])
    .order("created_at", { ascending: false })
    .returns<Buyer[]>();
  const paidOrders = (buyers ?? []).filter((b) => b.status === "paid");
  const ticketsPaid = paidOrders.reduce((n, b) => n + b.tickets, 0);
  const gross = paidOrders.reduce((n, b) => n + b.subtotal_cents, 0);

  const feePercent = `${(platformFeeBps() / 100).toLocaleString("pt-BR")}%`;
  const published = event.status === "published";
  const activeTickets = (ticketTypes ?? []).filter((t) => t.is_active).length;
  const totalSold = (ticketTypes ?? []).reduce((n, t) => n + t.sold, 0);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/painel" className="text-sm text-zinc-500 hover:text-zinc-800">
        ← Meus eventos
      </Link>

      <div className="mb-6 mt-2 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col items-start gap-2">
          <Badge tone={published ? "green" : "zinc"}>{STATUS_LABEL[event.status]}</Badge>
          <h1 className="text-2xl font-bold">{event.title}</h1>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 whitespace-nowrap">
          {published && (
            <Link href={`/e/${event.slug}`} target="_blank" className={secondaryButtonClass}>
              Ver página pública
            </Link>
          )}
          {published ? (
            <form action={setEventStatus.bind(null, event.id, "draft")}>
              <ConfirmSubmit
                className={secondaryButtonClass}
                confirmClassName={dangerButtonClass}
                confirmText="Sim, tirar do ar"
                pendingText="Tirando do ar..."
              >
                Despublicar
              </ConfirmSubmit>
            </form>
          ) : (
            <form action={setEventStatus.bind(null, event.id, "published")}>
              <SubmitButton pendingText="Publicando...">Publicar evento</SubmitButton>
            </form>
          )}
        </div>
      </div>

      {typeof erro === "string" && ERRORS[erro] && (
        <div className="mb-4">
          <Alert>
            {ERRORS[erro]}{" "}
            {erro === "sem-mp" && (
              <Link href="/painel/conta" className="font-semibold underline">
                Conectar agora
              </Link>
            )}
          </Alert>
        </div>
      )}
      {criado === "1" && !published && (
        <div className="mb-4">
          <Alert kind="ok">Evento criado como rascunho. Agora cadastre os ingressos e publique.</Alert>
        </div>
      )}
      {published ? (
        <div className="mb-6">
          <Alert kind="ok">
            Seu evento está no ar em <span className="break-all font-mono">/e/{event.slug}</span>. Compartilhe esse
            link.
            {totalSold > 0 && <> Já são {totalSold} ingresso(s) vendido(s).</>}
          </Alert>
        </div>
      ) : (
        <ol className="mb-6 grid gap-2 rounded-xl border border-zinc-200 bg-white p-4 text-sm sm:grid-cols-3">
          <li className="flex items-center gap-2 text-zinc-700">
            <StepDot done /> Dados do evento
          </li>
          <li className="flex items-center gap-2 text-zinc-700">
            <StepDot done={activeTickets > 0} /> Ao menos 1 ingresso ativo
          </li>
          <li className="flex items-center gap-2 text-zinc-700">
            <StepDot done={false} /> Publicar
          </li>
        </ol>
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
                    <span className="text-sm font-medium text-orange-700">Editar</span>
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
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={toggleTicketType.bind(null, event.id, t.id, !t.is_active)}>
                        <SubmitButton className={secondaryButtonClass} pendingText="...">
                          {t.is_active ? "Pausar vendas" : "Retomar vendas"}
                        </SubmitButton>
                      </form>
                      {t.sold === 0 && (
                        <form action={deleteTicketType.bind(null, event.id, t.id)}>
                          <ConfirmSubmit
                            className={secondaryButtonClass}
                            confirmClassName={dangerButtonClass}
                            confirmText="Sim, excluir"
                            pendingText="Excluindo..."
                          >
                            Excluir
                          </ConfirmSubmit>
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
          <summary className="cursor-pointer font-medium text-orange-700">+ Novo tipo de ingresso</summary>
          <div className="mt-4">
            <TicketTypeForm
              action={saveTicketType.bind(null, event.id, null)}
              submitLabel="Criar ingresso"
              feePercent={feePercent}
            />
          </div>
        </details>
      </section>

      {(buyers?.length ?? 0) > 0 && (
        <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold">Vendas</h2>
          <dl className="mb-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-zinc-50 p-3">
              <dt className="text-xs text-zinc-500">Ingressos</dt>
              <dd className="text-xl font-bold tabular-nums">{ticketsPaid}</dd>
            </div>
            <div className="rounded-lg bg-zinc-50 p-3">
              <dt className="text-xs text-zinc-500">Pedidos pagos</dt>
              <dd className="text-xl font-bold tabular-nums">{paidOrders.length}</dd>
            </div>
            <div className="rounded-lg bg-zinc-50 p-3">
              <dt className="text-xs text-zinc-500">Vendido</dt>
              <dd className="text-xl font-bold tabular-nums">{formatBRL(gross)}</dd>
            </div>
          </dl>
          <p className="mb-3 text-xs text-zinc-500">
            &quot;Vendido&quot; é o valor dos ingressos, sem a taxa de serviço. As tarifas do Mercado Pago são descontadas
            na sua conta de lá.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="border-b border-zinc-200 text-xs text-zinc-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Comprador</th>
                  <th className="py-2 pr-3 font-medium">Qtd.</th>
                  <th className="py-2 pr-3 font-medium">Valor</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {buyers!.map((b) => (
                  <tr key={b.order_id}>
                    <td className="py-2 pr-3">
                      <p className="font-medium">{b.buyer_name}</p>
                      <p className="text-xs text-zinc-500">{b.buyer_email}</p>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">{b.tickets}</td>
                    <td className="py-2 pr-3 tabular-nums">{b.subtotal_cents ? formatBRL(b.subtotal_cents) : "Grátis"}</td>
                    <td className="py-2">
                      {b.status === "paid" ? (
                        <Badge tone="green">{b.payment_method === "pix" ? "Pago · PIX" : b.subtotal_cents ? "Pago" : "Confirmado"}</Badge>
                      ) : (
                        <Badge tone="orange">Aguardando</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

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
        <form action={deleteDraftEvent.bind(null, event.id)} className="flex justify-end">
          <ConfirmSubmit
            className="min-h-11 px-2 text-sm text-red-600 hover:underline"
            confirmClassName={dangerButtonClass}
            confirmText="Excluir evento para sempre"
            pendingText="Excluindo..."
          >
            Excluir rascunho
          </ConfirmSubmit>
        </form>
      )}
    </div>
  );
}

function StepDot({ done }: { done: boolean }) {
  return (
    <span
      aria-label={done ? "Concluído" : "Pendente"}
      className={`flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
        done ? "bg-green-600 text-white" : "border-2 border-zinc-300"
      }`}
    >
      {done ? "✓" : ""}
    </span>
  );
}

type Buyer = {
  order_id: string;
  buyer_name: string;
  buyer_email: string;
  status: "paid" | "pending";
  subtotal_cents: number;
  tickets: number;
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
};
