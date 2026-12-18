import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime, formatTime } from "@/lib/format";
import { eventImageUrl, type EventRow, type TicketTypeRow } from "@/lib/events";
import { feeForPrice } from "@/lib/fees";

// RLS garante que só eventos publicados e ingressos ativos aparecem aqui.
const getEvent = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle<EventRow>();
  if (!event) return null;
  const { data: ticketTypes } = await supabase
    .from("ticket_types")
    .select("id, name, description, price_cents, quantity, sold, max_per_order")
    .eq("event_id", event.id)
    .eq("is_active", true)
    .order("sort_order")
    .returns<Omit<TicketTypeRow, "event_id" | "is_active" | "sort_order">[]>();
  return { event, ticketTypes: ticketTypes ?? [] };
});

export async function generateMetadata({ params }: PageProps<"/e/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getEvent(slug);
  if (!data) return { title: "Evento não encontrado" };
  const img = eventImageUrl(data.event.image_path);
  return {
    title: data.event.title,
    description: `${formatDateTime(data.event.starts_at)} · ${data.event.venue_name}, ${data.event.city}`,
    openGraph: img ? { images: [img] } : undefined,
  };
}

export default async function PublicEventPage({ params }: PageProps<"/e/[slug]">) {
  const { slug } = await params;
  const data = await getEvent(slug);
  if (!data) notFound();
  const { event, ticketTypes } = data;
  const img = eventImageUrl(event.image_path);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${event.venue_name}, ${event.venue_address}, ${event.city}`,
  )}`;

  return (
    <article className="mx-auto max-w-4xl px-4 py-8">
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="mb-6 aspect-[2/1] w-full rounded-2xl object-cover" />
      )}
      <div className="grid gap-8 md:grid-cols-[1fr_320px]">
        <div>
          <p className="text-sm font-semibold text-orange-700">
            <time dateTime={event.starts_at}>{formatDateTime(event.starts_at)}</time>
            {event.ends_at && <span className="font-normal text-zinc-500"> até {formatTime(event.ends_at)}</span>}
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{event.title}</h1>
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block text-zinc-700 hover:underline">
            <span className="font-medium">{event.venue_name}</span>
            <br />
            <span className="text-sm text-zinc-500">
              {event.venue_address} · {event.city} · ver no mapa
            </span>
          </a>
          {event.description && (
            <div className="mt-6 whitespace-pre-line leading-relaxed text-zinc-700">{event.description}</div>
          )}
        </div>

        <aside className="h-fit rounded-2xl border border-zinc-200 bg-white p-5 md:sticky md:top-6">
          <h2 className="mb-3 font-semibold">Ingressos</h2>
          <ul className="flex flex-col gap-3">
            {ticketTypes.map((t) => {
              const soldOut = t.sold >= t.quantity;
              const fee = feeForPrice(t.price_cents);
              return (
                <li key={t.id} className={`rounded-lg border border-zinc-200 p-3 ${soldOut ? "opacity-60" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{t.name}</p>
                      {t.description && <p className="text-xs text-zinc-500">{t.description}</p>}
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{t.price_cents === 0 ? "Grátis" : formatBRL(t.price_cents)}</p>
                      {fee > 0 && <p className="text-xs text-zinc-500">+ {formatBRL(fee)} taxa</p>}
                    </div>
                  </div>
                  {soldOut && <p className="mt-1 text-xs font-medium text-red-600">Esgotado</p>}
                </li>
              );
            })}
          </ul>
          {ticketTypes.length === 0 && <p className="text-sm text-zinc-600">Nenhum ingresso disponível no momento.</p>}
          {/* Checkout entra na etapa 2 (Mercado Pago). */}
          <button
            disabled
            className="mt-4 w-full rounded-lg bg-orange-600 px-4 py-3 font-semibold text-white opacity-60"
          >
            Vendas abrem em breve
          </button>
          <p className="mt-3 text-center text-xs text-zinc-500">Pagamento com PIX ou cartão. Ingresso enviado por e-mail.</p>
        </aside>
      </div>
    </article>
  );
}
