import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeEqual } from "@/lib/crypto";
import { syncPayment } from "@/lib/orders";
import { qrDataUrl } from "@/lib/qr";
import { formatBRL, formatDateTime } from "@/lib/format";
import { Alert, Badge, buttonClass } from "@/components/ui";

// Página privada do comprador: acesso só com o token do link.
export const metadata: Metadata = {
  title: "Seu pedido",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Order = {
  id: string;
  access_token: string;
  status: "pending" | "paid" | "canceled" | "expired" | "refunded";
  buyer_name: string;
  buyer_email: string;
  total_cents: number;
  expires_at: string | null;
  checkout_url: string | null;
  needs_refund: boolean;
  event_id: string;
  events: { title: string; slug: string; starts_at: string; venue_name: string; venue_address: string; city: string };
  tickets: { id: string; code: string; status: string; ticket_types: { name: string } }[];
};

const UUID = /^[0-9a-f-]{36}$/i;

async function loadOrder(id: string) {
  const { data } = await createAdminClient()
    .from("orders")
    .select(
      "id, access_token, status, buyer_name, buyer_email, total_cents, expires_at, checkout_url, needs_refund, event_id, events(title, slug, starts_at, venue_name, venue_address, city), tickets(id, code, status, ticket_types(name))",
    )
    .eq("id", id)
    .maybeSingle<Order>();
  return data;
}

export default async function OrderPage({ params, searchParams }: PageProps<"/pedido/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const t = typeof sp.t === "string" ? sp.t : "";
  if (!UUID.test(id) || !t) notFound();

  let order = await loadOrder(id);
  if (!order || !safeEqual(order.access_token, t)) notFound();

  // Voltou do Mercado Pago: confere o pagamento direto na API (sem depender do webhook).
  const paymentId = typeof sp.payment_id === "string" ? sp.payment_id : null;
  if (order.status !== "paid" && paymentId && /^\d+$/.test(paymentId)) {
    await syncPayment(order.id, paymentId).catch((e) => console.error("[pedido] sync", e));
    order = (await loadOrder(id))!;
  }
  if (order.status === "pending" && order.expires_at && new Date(order.expires_at) < new Date()) {
    await createAdminClient().rpc("release_expired_orders", { p_event_id: order.event_id });
    order = (await loadOrder(id))!;
  }

  const ev = order.events;
  const tickets = order.status === "paid"
    ? await Promise.all(order.tickets.map(async (tk) => ({ ...tk, qr: await qrDataUrl(tk.code) })))
    : [];

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <p className="text-sm text-zinc-500">Pedido {order.id.slice(0, 8).toUpperCase()}</p>
      <h1 className="mt-1 text-2xl font-bold">{ev.title}</h1>
      <p className="mt-1 text-sm text-zinc-700">{formatDateTime(ev.starts_at)}</p>
      <p className="text-sm text-zinc-500">
        {ev.venue_name} · {ev.venue_address} · {ev.city}
      </p>

      <div className="mt-6">
        {order.status === "paid" && (
          <Alert kind="ok">
            Tudo certo, {order.buyer_name.split(" ")[0]}! Enviamos os ingressos para {order.buyer_email}. Apresente o
            QR Code na entrada.
          </Alert>
        )}
        {order.status === "pending" && (
          <div className="flex flex-col gap-3">
            <Alert kind="info">
              Aguardando a confirmação do pagamento. Pagamentos com PIX costumam confirmar em segundos; atualize esta
              página. Reserva válida até {order.expires_at ? formatDateTime(order.expires_at) : "-"}.
            </Alert>
            {order.checkout_url && (
              <a href={order.checkout_url} className={buttonClass}>
                Pagar agora ({formatBRL(order.total_cents)})
              </a>
            )}
          </div>
        )}
        {(order.status === "expired" || order.status === "canceled") && !order.needs_refund && (
          <div className="flex flex-col gap-3">
            <Alert>
              {order.status === "expired"
                ? "O tempo para pagar acabou e a reserva foi liberada."
                : "O pagamento não foi concluído e a reserva foi cancelada."}
            </Alert>
            <Link href={`/e/${ev.slug}`} className={buttonClass}>
              Tentar de novo
            </Link>
          </div>
        )}
        {(order.status === "refunded" || order.needs_refund) && (
          <Alert>
            Seu pagamento chegou depois que os ingressos esgotaram, então o valor foi devolvido pelo Mercado Pago.
          </Alert>
        )}
      </div>

      {tickets.length > 0 && (
        <ul className="mt-6 flex flex-col gap-4">
          {tickets.map((tk, i) => (
            <li key={tk.id} className="flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-5 text-center">
              <div className="flex items-center gap-2">
                <p className="font-semibold">{tk.ticket_types.name}</p>
                {tk.status === "used" && <Badge>Usado</Badge>}
                {tk.status === "canceled" && <Badge tone="red">Cancelado</Badge>}
              </div>
              <p className="text-xs text-zinc-500">
                Ingresso {i + 1} de {tickets.length} · {order.buyer_name}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tk.qr} alt={`QR Code do ingresso ${i + 1}`} width={240} height={240} className="mt-3" />
              <p className="font-mono text-xs text-zinc-500">{tk.code.slice(0, 8).toUpperCase()}</p>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-8 text-xs text-zinc-500">
        Guarde este link: ele dá acesso aos seus ingressos. Para desistir da compra (até 7 dias, antes do evento), responda
        o e-mail dos ingressos.
      </p>
    </div>
  );
}
