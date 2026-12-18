// Testa reserva de estoque, pedidos e emissão de ingressos no Supabase LOCAL.
import { createClient } from "@supabase/supabase-js";
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
if (!URL.includes("127.0.0.1") && !URL.includes("localhost")) throw new Error("Use só com Supabase local");
const ok = (c, m) => { if (!c) { console.error("FALHA:", m); process.exit(1); } console.log("ok:", m); };
const opts = { auth: { persistSession: false } };
const admin = createClient(URL, SECRET, opts);
const org = createClient(URL, PUB, opts);
const anon = createClient(URL, PUB, opts);
const s = Date.now();

const { data: su } = await org.auth.signUp({ email: `org${s}@teste.com`, password: "senha12345" });
const uid = su.user.id;
const { data: ev } = await org.from("events").insert({ organizer_id: uid, slug: `ev-${s}`, title: "Evento Teste", starts_at: new Date(Date.now() + 864e6).toISOString(), venue_name: "Studio", venue_address: "Rua A, 100", city: "SP" }).select().single();
const { data: paid } = await org.from("ticket_types").insert({ event_id: ev.id, name: "Pista", price_cents: 5000, quantity: 2, max_per_order: 5, description: "" }).select().single();
const { data: free } = await org.from("ticket_types").insert({ event_id: ev.id, name: "Cortesia", price_cents: 0, quantity: 5, description: "" }).select().single();
await org.from("events").update({ status: "published" }).eq("id", ev.id);

const buyer = { p_buyer_name: "Maria", p_buyer_email: "Maria@Teste.com", p_buyer_cpf: "52998224725", p_fee_bps: 800 };
const create = (items, client = admin) => client.rpc("create_order", { p_event_id: ev.id, p_items: items, ...buyer });

const a1 = await anon.rpc("create_order", { p_event_id: ev.id, p_items: [{ ticket_type_id: paid.id, quantity: 1 }], ...buyer });
ok(a1.error, "anônimo não chama create_order");
const o1 = await org.rpc("create_order", { p_event_id: ev.id, p_items: [{ ticket_type_id: paid.id, quantity: 1 }], ...buyer });
ok(o1.error, "organizador não chama create_order");

const r1 = await create([{ ticket_type_id: paid.id, quantity: 2 }]);
ok(!r1.error, "reserva 2 ingressos pagos " + (r1.error?.message ?? ""));
const { data: ord1 } = await admin.from("orders").select("*").eq("id", r1.data).single();
ok(ord1.status === "pending" && ord1.subtotal_cents === 10000 && ord1.fee_cents === 800 && ord1.total_cents === 10800, "valores: 100,00 + 8,00 de taxa");
ok(ord1.buyer_email === "maria@teste.com", "e-mail normalizado");
const r2 = await create([{ ticket_type_id: paid.id, quantity: 1 }]);
ok(r2.error?.message.startsWith("ESGOTADO"), "terceiro ingresso: esgotado");

const r3 = await create([{ ticket_type_id: free.id, quantity: 6 }]);
ok(r3.error?.message.startsWith("LIMITE_POR_PEDIDO") || r3.error?.message.startsWith("ESGOTADO"), "acima do limite falha");
const r4 = await create([{ ticket_type_id: free.id, quantity: 2 }]);
const { data: ord4 } = await admin.from("orders").select("status, total_cents").eq("id", r4.data).single();
const { count: t4 } = await admin.from("tickets").select("id", { count: "exact", head: true }).eq("order_id", r4.data);
ok(ord4.status === "paid" && ord4.total_cents === 0 && t4 === 2, "pedido grátis pago na hora com 2 ingressos");

// pagamento com valor errado
const bad = await admin.rpc("confirm_order_payment", { p_order_id: r1.data, p_payment_id: `${s}0`, p_method: "pix", p_amount_cents: 100 });
ok(bad.error, "valor diferente é rejeitado");
const c1 = await admin.rpc("confirm_order_payment", { p_order_id: r1.data, p_payment_id: `${s}1`, p_method: "pix", p_amount_cents: 10800 });
ok(c1.data === "paid", "pagamento confirmado " + JSON.stringify(c1.error ?? c1.data));
const c1b = await admin.rpc("confirm_order_payment", { p_order_id: r1.data, p_payment_id: `${s}1`, p_method: "pix", p_amount_cents: 10800 });
ok(c1b.data === "already_paid", "webhook repetido é idempotente");
const { count: t1 } = await admin.from("tickets").select("id", { count: "exact", head: true }).eq("order_id", r1.data);
ok(t1 === 2, "2 ingressos emitidos");

// expiração libera estoque
await admin.from("ticket_types").update({ quantity: 3 }).eq("id", paid.id);
const r5 = await create([{ ticket_type_id: paid.id, quantity: 1 }]);
await admin.from("orders").update({ expires_at: new Date(Date.now() - 60000).toISOString() }).eq("id", r5.data);
const r6 = await create([{ ticket_type_id: paid.id, quantity: 1 }]);
ok(!r6.error, "pedido vencido libera estoque para outro comprador");
const { data: ord5 } = await admin.from("orders").select("status").eq("id", r5.data).single();
ok(ord5.status === "expired", "pedido vencido marcado como expirado");
const late = await admin.rpc("confirm_order_payment", { p_order_id: r5.data, p_payment_id: `${s}5`, p_method: "pix", p_amount_cents: 5400 });
ok(late.data === "needs_refund", "pagamento tardio sem estoque vai para reembolso");
const cancel = await admin.rpc("cancel_pending_order", { p_order_id: r6.data });
const { data: tt } = await admin.from("ticket_types").select("sold").eq("id", paid.id).single();
ok(cancel.data === true && tt.sold === 2, "cancelar devolve estoque");
const late2 = await admin.rpc("confirm_order_payment", { p_order_id: r5.data, p_payment_id: `${s}5`, p_method: "pix", p_amount_cents: 5400 });
ok(late2.data === "paid", "pagamento tardio com estoque é aceito");

// organizador vê compradores sem CPF
const cpf = await org.from("orders").select("buyer_cpf").eq("event_id", ev.id);
ok(cpf.error, "organizador não lê CPF");
const tok = await org.from("orders").select("access_token").eq("event_id", ev.id);
ok(tok.error, "organizador não lê token do comprador");
const buyers = await org.from("event_buyers").select("*").eq("event_id", ev.id);
ok(buyers.data?.length === 4, "organizador lista compradores pela view");
const other = createClient(URL, PUB, opts);
await other.auth.signUp({ email: `outro${s}@teste.com`, password: "senha12345" });
const ob = await other.from("event_buyers").select("*").eq("event_id", ev.id);
ok(ob.data?.length === 0, "outro organizador não vê compradores");
const pa = await org.from("payment_accounts").select("*");
ok((pa.data ?? []).length === 0, "conta MP não é legível pelo navegador");
console.log("TODOS OS TESTES DE PEDIDOS PASSARAM");
