import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { syncPayment } from "@/lib/orders";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Notificação do Mercado Pago. O corpo só diz "o pagamento X mudou": o status e o
// valor são sempre buscados na API do Mercado Pago com o token do organizador.
export async function POST(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const body = await request.json().catch(() => ({}));
  const type = body?.type ?? params.get("type") ?? params.get("topic");
  const dataId = params.get("data.id") ?? body?.data?.id ?? null;
  const orderId = params.get("order");

  const sig = verifyWebhookSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId: dataId ? String(dataId) : null,
  });
  if (!sig.ok) {
    if (process.env.MP_WEBHOOK_SECRET) {
      console.warn("[webhook mp] rejeitado:", sig.reason);
      return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });
    }
    console.warn("[webhook mp] sem MP_WEBHOOK_SECRET; validando só pela API do Mercado Pago");
  }

  if (type !== "payment" || !dataId || !orderId || !UUID.test(orderId) || !/^\d+$/.test(String(dataId))) {
    return NextResponse.json({ ignored: true });
  }

  try {
    const result = await syncPayment(orderId, String(dataId));
    return NextResponse.json(result);
  } catch (e) {
    console.error("[webhook mp] erro", e);
    // 500 faz o Mercado Pago tentar de novo mais tarde.
    return NextResponse.json({ error: "erro ao processar" }, { status: 500 });
  }
}
