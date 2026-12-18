import "server-only";
import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret, safeEqual } from "@/lib/crypto";
import { SITE_URL } from "@/lib/env";

// Sobrescrevíveis só para testes automatizados com um servidor falso do Mercado Pago.
const API = process.env.MP_API_BASE ?? "https://api.mercadopago.com";
const AUTH = process.env.MP_AUTH_URL ?? "https://auth.mercadopago.com.br/authorization";

export const MP_REDIRECT_URI = `${SITE_URL}/api/mercadopago/oauth/callback`;

function clientCreds() {
  const id = process.env.MP_CLIENT_ID;
  const secret = process.env.MP_CLIENT_SECRET;
  if (!id || !secret) throw new Error("Configure MP_CLIENT_ID e MP_CLIENT_SECRET");
  return { id, secret };
}

export function isMercadoPagoConfigured() {
  return Boolean(process.env.MP_CLIENT_ID && process.env.MP_CLIENT_SECRET && process.env.TOKEN_ENCRYPTION_KEY);
}

export function authorizationUrl(state: string) {
  const { id } = clientCreds();
  const u = new URL(AUTH);
  u.searchParams.set("client_id", id);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("platform_id", "mp");
  u.searchParams.set("state", state);
  u.searchParams.set("redirect_uri", MP_REDIRECT_URI);
  return u.toString();
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  public_key?: string;
  user_id: number | string;
  expires_in?: number;
  live_mode?: boolean;
};

async function tokenRequest(body: Record<string, string>) {
  const { id, secret } = clientCreds();
  const res = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: id, client_secret: secret, ...body }),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mercado Pago OAuth ${res.status}: ${json.message ?? json.error ?? "erro"}`);
  return json as TokenResponse;
}

async function saveTokens(organizerId: string, t: TokenResponse) {
  const admin = createAdminClient();
  const { error } = await admin.from("payment_accounts").upsert({
    organizer_id: organizerId,
    provider: "mercadopago",
    provider_user_id: String(t.user_id),
    access_token_enc: encryptSecret(t.access_token),
    refresh_token_enc: t.refresh_token ? encryptSecret(t.refresh_token) : null,
    public_key: t.public_key ?? null,
    live_mode: Boolean(t.live_mode),
    token_expires_at: t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null,
  });
  if (error) throw new Error(`Falha ao salvar conta Mercado Pago: ${error.message}`);
}

/** Troca o code do OAuth pelos tokens do vendedor e salva criptografado. */
export async function connectAccount(organizerId: string, code: string) {
  const t = await tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: MP_REDIRECT_URI,
    ...(process.env.MP_TEST_MODE === "true" ? { test_token: "true" } : {}),
  });
  await saveTokens(organizerId, t);
}

export async function disconnectAccount(organizerId: string) {
  await createAdminClient().from("payment_accounts").delete().eq("organizer_id", organizerId);
}

export async function getAccountStatus(organizerId: string) {
  const { data } = await createAdminClient()
    .from("payment_accounts")
    .select("provider_user_id, live_mode, connected_at")
    .eq("organizer_id", organizerId)
    .maybeSingle();
  return data;
}

/** Access token do vendedor, renovando se faltar menos de 15 dias para expirar. */
export async function getSellerToken(organizerId: string) {
  const { data } = await createAdminClient()
    .from("payment_accounts")
    .select("access_token_enc, refresh_token_enc, token_expires_at")
    .eq("organizer_id", organizerId)
    .maybeSingle();
  if (!data) return null;
  const expiresSoon =
    data.token_expires_at && new Date(data.token_expires_at).getTime() - Date.now() < 15 * 24 * 3600 * 1000;
  if (expiresSoon && data.refresh_token_enc) {
    try {
      const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: decryptSecret(data.refresh_token_enc) });
      await saveTokens(organizerId, t);
      return t.access_token;
    } catch (e) {
      console.error("[mp] falha ao renovar token", e);
    }
  }
  return decryptSecret(data.access_token_enc);
}

async function mpFetch<T>(token: string, path: string, init: RequestInit & { idempotencyKey?: string } = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mercado Pago ${path} ${res.status}: ${json.message ?? "erro"}`);
  return json as T;
}

export type PreferenceInput = {
  orderId: string;
  items: { id: string; title: string; quantity: number; unit_price: number }[];
  feeReais: number;
  payer: { name: string; email: string; cpf: string };
  expiresAt: Date;
  returnUrl: string;
};

/** Checkout Pro com split: o pagamento cai na conta do organizador e marketplace_fee vai para o Bora. */
export async function createPreference(sellerToken: string, input: PreferenceInput) {
  const notificationUrl = new URL(`${SITE_URL}/api/webhooks/mercadopago`);
  notificationUrl.searchParams.set("order", input.orderId);
  notificationUrl.searchParams.set("source_news", "webhooks");
  const [firstName, ...rest] = input.payer.name.split(" ");

  return mpFetch<{ id: string; init_point: string; sandbox_init_point: string }>(sellerToken, "/checkout/preferences", {
    method: "POST",
    idempotencyKey: `pref-${input.orderId}`,
    body: JSON.stringify({
      items: input.items.map((i) => ({ ...i, currency_id: "BRL", category_id: "tickets" })),
      marketplace_fee: input.feeReais,
      external_reference: input.orderId,
      statement_descriptor: "BORA INGRESSOS",
      payer: {
        name: firstName,
        surname: rest.join(" "),
        email: input.payer.email,
        identification: { type: "CPF", number: input.payer.cpf },
      },
      payment_methods: {
        // Só PIX e cartão: exclui boleto e lotérica (compensação lenta demais para a reserva).
        excluded_payment_types: [{ id: "ticket" }, { id: "atm" }],
        installments: 12,
      },
      back_urls: { success: input.returnUrl, pending: input.returnUrl, failure: input.returnUrl },
      auto_return: "approved",
      notification_url: SITE_URL.startsWith("https://") ? notificationUrl.toString() : undefined,
      expires: true,
      expiration_date_to: input.expiresAt.toISOString(),
      date_of_expiration: input.expiresAt.toISOString(),
      binary_mode: false,
    }),
  });
}

export type MpPayment = {
  id: number;
  status: "approved" | "pending" | "in_process" | "rejected" | "cancelled" | "refunded" | "charged_back" | "authorized";
  status_detail: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
  payment_type_id: string;
  payment_method_id: string;
};

export function getPayment(sellerToken: string, paymentId: string) {
  return mpFetch<MpPayment>(sellerToken, `/v1/payments/${encodeURIComponent(paymentId)}`);
}

export function refundPayment(sellerToken: string, paymentId: string) {
  return mpFetch(sellerToken, `/v1/payments/${encodeURIComponent(paymentId)}/refunds`, {
    method: "POST",
    idempotencyKey: `refund-${paymentId}`,
    body: "{}",
  });
}

/**
 * Valida o header x-signature do webhook.
 * Manifesto: id:<data.id>;request-id:<x-request-id>;ts:<ts>;  (HMAC-SHA256 hex com a assinatura secreta)
 */
export function verifyWebhookSignature(opts: { signature: string | null; requestId: string | null; dataId: string | null }) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: "MP_WEBHOOK_SECRET ausente" };
  if (!opts.signature || !opts.dataId) return { ok: false, reason: "cabeçalhos ausentes" };
  const parts = Object.fromEntries(
    opts.signature.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  if (!parts.ts || !parts.v1) return { ok: false, reason: "assinatura malformada" };
  let manifest = `id:${opts.dataId.toLowerCase()};`;
  if (opts.requestId) manifest += `request-id:${opts.requestId};`;
  manifest += `ts:${parts.ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqual(expected, parts.v1) ? { ok: true } : { ok: false, reason: "assinatura inválida" };
}
