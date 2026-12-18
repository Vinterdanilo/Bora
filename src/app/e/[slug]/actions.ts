"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidCpf, onlyDigits } from "@/lib/cpf";
import { platformFeeBps } from "@/lib/fees";
import { createPreference, getSellerToken } from "@/lib/mercadopago";
import { orderUrl, sendTicketsEmail } from "@/lib/email";
import { formValues, zodFieldErrors, type FormState } from "@/lib/validation";

const RESERVATION_MINUTES = 30;

const buyerSchema = z.object({
  buyer_name: z
    .string()
    .trim()
    .min(5, "Informe nome e sobrenome")
    .max(120)
    .refine((v) => v.split(/\s+/).length >= 2, "Informe nome e sobrenome"),
  buyer_email: z.string().trim().toLowerCase().email("E-mail inválido"),
  buyer_cpf: z.string().transform(onlyDigits).refine(isValidCpf, "CPF inválido"),
});

const ERRORS: Record<string, string> = {
  EVENTO_INDISPONIVEL: "Este evento não está mais disponível.",
  EVENTO_ENCERRADO: "As vendas deste evento já encerraram.",
  SEM_ITENS: "Escolha pelo menos um ingresso.",
  QUANTIDADE_INVALIDA: "Quantidade inválida.",
  INGRESSO_INDISPONIVEL: "Um dos ingressos não está mais à venda. Atualize a página.",
};

function friendlyError(message: string) {
  const [code, detail] = message.split(":");
  if (code === "ESGOTADO") return `Não há mais ingressos "${detail}" suficientes. Diminua a quantidade.`;
  if (code === "LIMITE_POR_PEDIDO") return `Você passou do limite por pedido para "${detail}".`;
  return ERRORS[code] ?? "Não foi possível reservar seus ingressos. Tente de novo.";
}

export async function checkout(eventId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const items = [...formData.entries()]
    .filter(([k]) => k.startsWith("qty_"))
    .map(([k, v]) => ({ ticket_type_id: k.slice(4), quantity: Number(v) }))
    .filter((i) => Number.isInteger(i.quantity) && i.quantity > 0);
  if (!items.length) return { error: "Escolha pelo menos um ingresso.", values };

  const parsed = buyerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values };
  if (formData.get("accept_terms") !== "on") {
    return { fieldErrors: { accept_terms: "Aceite os termos para continuar" }, values };
  }

  const admin = createAdminClient();
  const { data: orderId, error } = await admin.rpc("create_order", {
    p_event_id: eventId,
    p_items: items,
    p_buyer_name: parsed.data.buyer_name,
    p_buyer_email: parsed.data.buyer_email,
    p_buyer_cpf: parsed.data.buyer_cpf,
    p_fee_bps: platformFeeBps(),
    p_ttl_minutes: RESERVATION_MINUTES,
  });
  if (error || !orderId) {
    console.error("[checkout]", error?.message);
    return { error: friendlyError(error?.message ?? ""), values };
  }

  const { data: order } = await admin
    .from("orders")
    .select(
      "id, access_token, status, fee_cents, expires_at, events(organizer_id, title), order_items(quantity, unit_price_cents, ticket_types(id, name))",
    )
    .eq("id", orderId)
    .single<{
      id: string;
      access_token: string;
      status: string;
      fee_cents: number;
      expires_at: string | null;
      events: { organizer_id: string; title: string };
      order_items: { quantity: number; unit_price_cents: number; ticket_types: { id: string; name: string } }[];
    }>();
  if (!order) return { error: "Não foi possível criar o pedido.", values };

  const link = orderUrl(order.id, order.access_token);

  // Gratuito: já está pago e com ingressos emitidos.
  if (order.status === "paid") {
    await sendTicketsEmail(order.id);
    redirect(link.replace(/^https?:\/\/[^/]+/, ""));
  }

  let checkoutUrl: string;
  try {
    const token = await getSellerToken(order.events.organizer_id);
    if (!token) throw new Error("organizador sem Mercado Pago conectado");
    const pref = await createPreference(token, {
      orderId: order.id,
      items: [
        ...order.order_items.map((i) => ({
          id: i.ticket_types.id,
          title: `${order.events.title} - ${i.ticket_types.name}`.slice(0, 250),
          quantity: i.quantity,
          unit_price: i.unit_price_cents / 100,
        })),
        // Taxa como item separado: o comprador vê no checkout, e o mesmo valor é retido para o Bora
        // via marketplace_fee. Total pago = ingressos + taxa (igual a orders.total_cents).
        ...(order.fee_cents > 0
          ? [{ id: "taxa-servico", title: "Taxa de serviço", quantity: 1, unit_price: order.fee_cents / 100 }]
          : []),
      ],
      feeReais: order.fee_cents / 100,
      payer: { name: parsed.data.buyer_name, email: parsed.data.buyer_email, cpf: parsed.data.buyer_cpf },
      expiresAt: new Date(order.expires_at!),
      returnUrl: link,
    });
    checkoutUrl = pref.init_point;
    await admin.from("orders").update({ provider_preference_id: pref.id, checkout_url: checkoutUrl, payment_provider: "mercadopago" }).eq("id", order.id);
  } catch (e) {
    console.error("[checkout] falha no Mercado Pago", e);
    await admin.rpc("cancel_pending_order", { p_order_id: order.id });
    return { error: "O pagamento está indisponível no momento. Tente de novo em instantes.", values };
  }

  redirect(checkoutUrl);
}
