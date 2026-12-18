import "server-only";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/env";
import { formatBRL, formatDateTime } from "@/lib/format";
import { qrPngBuffer } from "@/lib/qr";

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function orderUrl(orderId: string, accessToken: string) {
  return `${SITE_URL}/pedido/${orderId}?t=${accessToken}`;
}

type OrderForEmail = {
  id: string;
  access_token: string;
  buyer_name: string;
  buyer_email: string;
  total_cents: number;
  events: { title: string; starts_at: string; venue_name: string; venue_address: string; city: string };
  tickets: { code: string; ticket_types: { name: string } }[];
};

/** Envia os ingressos por e-mail uma única vez por pedido. */
export async function sendTicketsEmail(orderId: string) {
  const admin = createAdminClient();
  // Marca antes de enviar para não duplicar quando webhook e retorno chegam juntos.
  const { data: claimed } = await admin
    .from("orders")
    .update({ email_sent_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "paid")
    .is("email_sent_at", null)
    .select("id");
  if (!claimed?.length) return;

  const { data: order } = await admin
    .from("orders")
    .select(
      "id, access_token, buyer_name, buyer_email, total_cents, events(title, starts_at, venue_name, venue_address, city), tickets(code, ticket_types(name))",
    )
    .eq("id", orderId)
    .single<OrderForEmail>();
  if (!order) return;

  const link = orderUrl(order.id, order.access_token);
  const ev = order.events;
  const attachments = await Promise.all(
    order.tickets.map(async (t, i) => ({
      filename: `ingresso-${i + 1}.png`,
      content: await qrPngBuffer(t.code),
      contentId: `qr-${i + 1}`,
    })),
  );
  const ticketsHtml = order.tickets
    .map(
      (t, i) => `
      <div style="border:1px solid #e4e4e7;border-radius:12px;padding:16px;margin:12px 0;text-align:center">
        <p style="margin:0 0 4px;font-weight:600">${escapeHtml(t.ticket_types.name)} · ingresso ${i + 1} de ${order.tickets.length}</p>
        <img src="cid:qr-${i + 1}" width="200" height="200" alt="QR Code do ingresso" />
        <p style="margin:4px 0 0;font-family:monospace;font-size:12px;color:#71717a">${t.code.slice(0, 8).toUpperCase()}</p>
      </div>`,
    )
    .join("");

  const html = `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#18181b;max-width:560px;margin:0 auto;padding:24px">
    <p style="color:#ea580c;font-weight:900;font-size:22px;margin:0 0 16px">bora</p>
    <h1 style="font-size:20px;margin:0 0 8px">Seus ingressos para ${escapeHtml(ev.title)}</h1>
    <p style="margin:0 0 4px">${escapeHtml(formatDateTime(ev.starts_at))}</p>
    <p style="margin:0 0 16px;color:#52525b">${escapeHtml(ev.venue_name)} · ${escapeHtml(ev.venue_address)} · ${escapeHtml(ev.city)}</p>
    <p>Olá, ${escapeHtml(order.buyer_name.split(" ")[0])}! Apresente o QR Code na entrada (no celular ou impresso).</p>
    ${ticketsHtml}
    <p><a href="${link}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600">Ver meus ingressos</a></p>
    <p style="font-size:12px;color:#71717a">Total pago: ${order.total_cents ? formatBRL(order.total_cents) : "grátis"}.
    Você pode desistir da compra em até 7 dias, desde que antes do evento (art. 49 do CDC), respondendo este e-mail.
    Não compartilhe este e-mail: cada QR Code vale uma entrada.</p>
  </body></html>`;

  if (!process.env.RESEND_API_KEY) {
    console.log(`[email] RESEND_API_KEY ausente. Ingressos de ${order.buyer_email}: ${link}`);
    return;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send(
    {
      from: process.env.EMAIL_FROM ?? "Bora <onboarding@resend.dev>",
      to: order.buyer_email,
      subject: `Seus ingressos: ${ev.title}`,
      html,
      attachments,
    },
    { idempotencyKey: `tickets-${order.id}` },
  );
  if (error) {
    console.error("[email] falha ao enviar", order.id, error);
    // Libera para nova tentativa (ex.: botão "reenviar" ou próximo webhook).
    await admin.from("orders").update({ email_sent_at: null }).eq("id", order.id);
  }
}
