"use client";

import { useActionState } from "react";
import { Alert, Field, TextArea } from "@/components/ui";
import { ImageInput } from "@/components/image-input";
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
      <Field label="Nome do evento" name="title" placeholder="Ex.: Aulão de Fit Dance no Parque" required defaultValue={d.title} error={fe.title} />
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
      <Field label="Nome do local" name="venue_name" placeholder="Ex.: Studio Move" required defaultValue={d.venue_name} error={fe.venue_name} />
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
      <TextArea
        label="Descrição"
        name="description"
        placeholder="O que vai rolar, quem vai dar a aula, o que levar..."
        hint="Aparece na página pública. Quebras de linha são mantidas."
        defaultValue={d.description}
        error={fe.description}
      />
      <ImageInput currentUrl={imageUrl} error={fe.image} />
      <div>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
