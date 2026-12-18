"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert, Field, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { formatCpf } from "@/lib/cpf";
import type { FormState } from "@/lib/validation";

export type BuyTicket = {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  fee_cents: number;
  available: number;
  max_per_order: number;
  purchasable: boolean;
};

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function BuyBox({
  tickets,
  action,
  salesOpen,
}: {
  tickets: BuyTicket[];
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  salesOpen: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [cpf, setCpf] = useState(state?.values?.buyer_cpf ?? "");
  const fe = state?.fieldErrors ?? {};

  const lines = tickets.filter((t) => (qty[t.id] ?? 0) > 0);
  const subtotal = lines.reduce((n, t) => n + t.price_cents * qty[t.id], 0);
  const fees = lines.reduce((n, t) => n + t.fee_cents * qty[t.id], 0);
  const count = lines.reduce((n, t) => n + qty[t.id], 0);
  const isFree = count > 0 && subtotal === 0;

  const set = (t: BuyTicket, n: number) =>
    setQty((q) => ({ ...q, [t.id]: Math.max(0, Math.min(n, t.max_per_order, t.available)) }));

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <h2 className="font-semibold">Ingressos</h2>
      {state?.error && <Alert>{state.error}</Alert>}
      <ul className="flex flex-col gap-3">
        {tickets.map((t) => {
          const n = qty[t.id] ?? 0;
          const soldOut = t.available <= 0;
          return (
            <li key={t.id} className={`rounded-lg border border-zinc-200 p-3 ${soldOut || !t.purchasable ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{t.name}</p>
                  {t.description && <p className="text-xs text-zinc-500">{t.description}</p>}
                  <p className="mt-1 text-sm font-semibold">
                    {t.price_cents === 0 ? "Grátis" : brl(t.price_cents)}
                    {t.fee_cents > 0 && <span className="text-xs font-normal text-zinc-500"> + {brl(t.fee_cents)} taxa</span>}
                  </p>
                </div>
                {soldOut ? (
                  <span className="text-xs font-medium text-red-600">Esgotado</span>
                ) : !t.purchasable || !salesOpen ? (
                  <span className="text-xs text-zinc-500">Indisponível</span>
                ) : (
                  <div className="flex items-center gap-1" role="group" aria-label={`Quantidade de ${t.name}`}>
                    <button
                      type="button"
                      onClick={() => set(t, n - 1)}
                      disabled={n === 0}
                      className="size-10 rounded-lg border border-zinc-300 text-lg disabled:opacity-40"
                      aria-label={`Remover ${t.name}`}
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">
                      {n}
                    </span>
                    <button
                      type="button"
                      onClick={() => set(t, n + 1)}
                      disabled={n >= Math.min(t.max_per_order, t.available)}
                      className="size-10 rounded-lg border border-zinc-300 text-lg disabled:opacity-40"
                      aria-label={`Adicionar ${t.name}`}
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
              {n > 0 && <input type="hidden" name={`qty_${t.id}`} value={n} />}
            </li>
          );
        })}
      </ul>

      {count > 0 && (
        <>
          <dl className="flex flex-col gap-1 border-t border-zinc-200 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-zinc-600">{count} ingresso(s)</dt>
              <dd className="tabular-nums">{brl(subtotal)}</dd>
            </div>
            {fees > 0 && (
              <div className="flex justify-between">
                <dt className="text-zinc-600">Taxa de serviço</dt>
                <dd className="tabular-nums">{brl(fees)}</dd>
              </div>
            )}
            <div className="flex justify-between text-base font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{isFree ? "Grátis" : brl(subtotal + fees)}</dd>
            </div>
          </dl>

          <div className="flex flex-col gap-3">
            <Field
              label="Nome completo"
              name="buyer_name"
              autoComplete="name"
              required
              defaultValue={state?.values?.buyer_name}
              error={fe.buyer_name}
            />
            <Field
              label="E-mail"
              name="buyer_email"
              type="email"
              autoComplete="email"
              required
              defaultValue={state?.values?.buyer_email}
              error={fe.buyer_email}
              hint="Os ingressos chegam neste e-mail."
            />
            <Field
              label="CPF"
              name="buyer_cpf"
              inputMode="numeric"
              placeholder="000.000.000-00"
              required
              value={cpf}
              onChange={(e) => setCpf(formatCpf(e.target.value))}
              error={fe.buyer_cpf}
            />
            <label className="flex items-start gap-3 text-xs text-zinc-600">
              <input
                type="checkbox"
                name="accept_terms"
                required
                defaultChecked={state?.values?.accept_terms === "on"}
                className="mt-0.5 size-5 shrink-0 accent-orange-600"
              />
              <span>
                Li e aceito os{" "}
                <Link href="/termos" target="_blank" className="underline">
                  termos
                </Link>{" "}
                e a{" "}
                <Link href="/privacidade" target="_blank" className="underline">
                  política de privacidade
                </Link>
                . Posso desistir em até 7 dias, antes do evento.
              </span>
            </label>
            {fe.accept_terms && <span className="text-xs font-medium text-red-600">{fe.accept_terms}</span>}
          </div>
        </>
      )}

      {salesOpen ? (
        <SubmitButton className={`${buttonClass} w-full py-3`} pendingText="Reservando...">
          {count === 0 ? "Escolha seus ingressos" : isFree ? "Garantir ingresso grátis" : "Ir para o pagamento"}
        </SubmitButton>
      ) : (
        <button disabled className={`${buttonClass} w-full py-3`}>
          Vendas encerradas
        </button>
      )}
      {count > 0 && !isFree && (
        <p className="text-center text-xs text-zinc-500">
          Pagamento com PIX ou cartão pelo Mercado Pago. Seus ingressos ficam reservados por 30 minutos.
        </p>
      )}
    </form>
  );
}
