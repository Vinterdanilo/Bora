import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPayment, getSellerToken, refundPayment } from "@/lib/mercadopago";
import { sendTicketsEmail } from "@/lib/email";

/** Converte reais (número do Mercado Pago) em centavos sem erro de ponto flutuante. */
export function reaisToCents(value: number) {
  return Math.round(value * 100);
}

async function organizerOfOrder(orderId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("orders")
    .select("id, status, total_cents, events!inner(organizer_id)")
    .eq("id", orderId)
    .maybeSingle<{ id: string; status: string; total_cents: number; events: { organizer_id: string } }>();
  return data;
}

/**
 * Busca o pagamento na API do Mercado Pago (nunca confia no corpo do webhook)
 * e atualiza o pedido. Usado pelo webhook e pela volta do comprador ao site.
 */
export async function syncPayment(orderId: string, paymentId: string) {
  const order = await organizerOfOrder(orderId);
  if (!order) return { status: "order_not_found" as const };

  const token = await getSellerToken(order.events.organizer_id);
  if (!token) return { status: "seller_not_connected" as const };

  const payment = await getPayment(token, paymentId);
  if (payment.external_reference !== orderId) {
    console.warn("[pagamento] external_reference não confere", { orderId, paymentId });
    return { status: "mismatch" as const };
  }
  if (payment.currency_id !== "BRL") return { status: "mismatch" as const };

  const admin = createAdminClient();

  if (payment.status === "approved") {
    const { data, error } = await admin.rpc("confirm_order_payment", {
      p_order_id: orderId,
      p_payment_id: String(payment.id),
      p_method: payment.payment_type_id === "bank_transfer" ? "pix" : payment.payment_type_id,
      p_amount_cents: reaisToCents(payment.transaction_amount),
    });
    if (error) {
      console.error("[pagamento] falha ao confirmar", orderId, error.message);
      return { status: "error" as const };
    }
    if (data === "paid") await sendTicketsEmail(orderId);
    if (data === "needs_refund") {
      // Pagou depois de a reserva expirar e o ingresso esgotou: devolve o dinheiro.
      try {
        await refundPayment(token, String(payment.id));
        await admin.from("orders").update({ status: "refunded", needs_refund: false }).eq("id", orderId);
      } catch (e) {
        console.error("[pagamento] reembolso automático falhou; resolver manualmente", orderId, e);
      }
    }
    return { status: data as string };
  }

  if (payment.status === "rejected" || payment.status === "cancelled") {
    // Recusado: o comprador ainda pode tentar outro meio até a reserva vencer, então só
    // cancela quando o Mercado Pago dá o pagamento como cancelado (ex.: PIX expirado).
    if (payment.status === "cancelled") await admin.rpc("cancel_pending_order", { p_order_id: orderId });
    return { status: payment.status };
  }

  return { status: payment.status };
}
