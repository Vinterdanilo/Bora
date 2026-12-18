"use client";

import { useActionState } from "react";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/validation";

export function TicketTypeForm({
  action,
  defaults,
  submitLabel,
  feePercent,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults?: { name: string; description: string; price: string; quantity: number; max_per_order: number };
  submitLabel: string;
  feePercent: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const fe = state?.fieldErrors ?? {};
  const v = state?.values;
  const d = {
    name: v?.name ?? defaults?.name,
    description: v?.description ?? defaults?.description,
    price: v?.price_cents ?? defaults?.price ?? "",
    quantity: v?.quantity ?? defaults?.quantity,
    max_per_order: v?.max_per_order ?? defaults?.max_per_order ?? 10,
  };
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" name="name" placeholder="Ex.: Pista, 1º lote" required defaultValue={d.name} error={fe.name} />
        <Field
          label="Preço"
          name="price_cents"
          prefix="R$"
          inputMode="decimal"
          placeholder="0,00"
          required
          defaultValue={d.price}
          error={fe.price_cents}
          hint={`Use 0 para grátis. Em ingressos pagos, o comprador paga + ${feePercent} de taxa.`}
        />
        <Field
          label="Quantidade"
          name="quantity"
          type="number"
          min={1}
          required
          defaultValue={d.quantity}
          error={fe.quantity}
        />
        <Field
          label="Máximo por pedido"
          name="max_per_order"
          type="number"
          min={1}
          max={50}
          defaultValue={d.max_per_order}
          error={fe.max_per_order}
        />
      </div>
      <Field label="Descrição (opcional)" name="description" defaultValue={d.description} error={fe.description} />
      <div>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
