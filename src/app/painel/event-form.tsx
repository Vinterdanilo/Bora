"use client";

import { useActionState } from "react";
import { Alert, Field, TextArea, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/validation";

type Defaults = {
  title?: string;
  description?: string;
  starts_at?: string;
  ends_at?: string;
  venue_name?: string;
  venue_address?: string;
  city?: string;
};

export function EventForm({
  action,
  defaults = {},
  submitLabel,
  imageUrl,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults?: Defaults;
  submitLabel: string;
  imageUrl?: string | null;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const fe = state?.fieldErrors ?? {};
  const d = { ...defaults, ...state?.values };
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert kind="ok">{state.ok}</Alert>}
      <Field label="Nome do evento" name="title" required defaultValue={d.title} error={fe.title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Início"
          name="starts_at"
          type="datetime-local"
          required
          defaultValue={d.starts_at}
          error={fe.starts_at}
          hint="Horário de Brasília"
        />
        <Field
          label="Término (opcional)"
          name="ends_at"
          type="datetime-local"
          defaultValue={d.ends_at}
          error={fe.ends_at}
        />
      </div>
      <Field label="Nome do local" name="venue_name" required defaultValue={d.venue_name} error={fe.venue_name} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="Endereço"
          name="venue_address"
          required
          defaultValue={d.venue_address}
          error={fe.venue_address}
          className="sm:col-span-2"
        />
        <Field label="Cidade" name="city" required defaultValue={d.city} error={fe.city} />
      </div>
      <TextArea label="Descrição" name="description" defaultValue={d.description} error={fe.description} />
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700">Imagem de capa</span>
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="mb-2 aspect-[2/1] w-full max-w-md rounded-lg object-cover" />
        )}
        <input type="file" name="image" accept="image/jpeg,image/png,image/webp" className={inputClass} />
        <span className="text-xs text-zinc-500">JPG, PNG ou WEBP até 5 MB. Proporção sugerida 2:1 (ex.: 1600x800).</span>
        {fe.image && <span className="text-xs text-red-600">{fe.image}</span>}
      </label>
      <div>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
