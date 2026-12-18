"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { randomSuffix, slugify } from "@/lib/slug";
import { getAccountStatus } from "@/lib/mercadopago";
import {
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  eventSchema,
  ticketTypeSchema,
  formValues,
  zodFieldErrors,
  type FormState,
} from "@/lib/validation";

/** Traduz erros comuns do Postgres/PostgREST em mensagens úteis. */
function dbErrorMessage(error: { code?: string; message?: string } | null, fallback: string) {
  switch (error?.code) {
    case "42P01":
    case "PGRST205":
      return "As tabelas do banco não existem. Aplique as migrations: npx supabase db push.";
    case "23503":
      return "Seu perfil de organizador não foi encontrado. Aplique as migrations (npx supabase db push) e tente de novo.";
    case "42501":
      return "Sem permissão para esta ação. Saia e entre de novo.";
    case "23514":
      return "Algum campo está fora do formato permitido. Revise os dados.";
    default:
      return error?.message?.includes("JWT") ? "Sua sessão expirou. Saia e entre de novo." : fallback;
  }
}

async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/entrar");
  return user;
}

/** Garante que o evento existe e é do usuário (RLS também garante, isto dá erro amigável). */
async function getOwnedEvent(eventId: string) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("id, slug, status, image_path")
    .eq("id", eventId)
    .eq("organizer_id", user.id)
    .maybeSingle();
  return { user, supabase, event };
}

async function uploadImage(userId: string, eventId: string, file: File) {
  if (!IMAGE_TYPES.includes(file.type as (typeof IMAGE_TYPES)[number])) {
    return { error: "Imagem deve ser JPG, PNG ou WEBP" };
  }
  if (file.size > IMAGE_MAX_BYTES) return { error: "Imagem deve ter no máximo 5 MB" };
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${userId}/${eventId}-${Date.now()}.${ext}`;
  const supabase = await createClient();
  const { error } = await supabase.storage
    .from("event-images")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: "Falha ao enviar a imagem" };
  return { path };
}

export async function createEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: formValues(formData) };

  const supabase = await createClient();
  const base = slugify(parsed.data.title) || "evento";
  const slug = `${base.length < 3 ? "evento" : base}-${randomSuffix()}`;

  // Conta criada antes da migration pode não ter perfil; cria se faltar.
  await supabase.from("profiles").upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true });

  const { data, error } = await supabase
    .from("events")
    .insert({ ...parsed.data, organizer_id: user.id, slug })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[createEvent]", error?.code, error?.message, error?.details);
    return { error: dbErrorMessage(error, "Não foi possível criar o evento."), values: formValues(formData) };
  }

  const image = formData.get("image");
  if (image instanceof File && image.size > 0) {
    const up = await uploadImage(user.id, data.id, image);
    if ("path" in up) await supabase.from("events").update({ image_path: up.path }).eq("id", data.id);
  }

  redirect(`/painel/eventos/${data.id}?criado=1`);
}

export async function updateEvent(eventId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase, event } = await getOwnedEvent(eventId);
  if (!event) return { error: "Evento não encontrado.", values: formValues(formData) };

  const parsed = eventSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: formValues(formData) };

  const update: Record<string, unknown> = { ...parsed.data };
  const image = formData.get("image");
  if (image instanceof File && image.size > 0) {
    const up = await uploadImage(user.id, eventId, image);
    if ("error" in up) return { fieldErrors: { image: up.error! }, values: formValues(formData) };
    update.image_path = up.path;
  }

  const { error } = await supabase.from("events").update(update).eq("id", eventId);
  if (error) {
    console.error("[painel]", error.code, error.message);
    return { error: dbErrorMessage(error, "Não foi possível salvar."), values: formValues(formData) };
  }

  if (update.image_path && event.image_path) {
    await supabase.storage.from("event-images").remove([event.image_path]);
  }
  revalidatePath(`/painel/eventos/${eventId}`);
  revalidatePath(`/e/${event.slug}`);
  return { ok: "Evento salvo." };
}

export async function setEventStatus(eventId: string, status: "draft" | "published") {
  const { user, supabase, event } = await getOwnedEvent(eventId);
  if (!event) redirect("/painel");
  if (status === "published") {
    const { data: paid } = await supabase
      .from("ticket_types")
      .select("id")
      .eq("event_id", eventId)
      .eq("is_active", true)
      .gt("price_cents", 0)
      .limit(1);
    if (paid?.length && !(await getAccountStatus(user.id))) {
      redirect(`/painel/eventos/${eventId}?erro=sem-mp`);
    }
  }
  const { error } = await supabase.from("events").update({ status }).eq("id", eventId);
  const qs = error ? `?erro=${encodeURIComponent(error.message.includes("tipo de ingresso") ? "sem-ingresso" : "status")}` : "";
  revalidatePath(`/painel/eventos/${eventId}`);
  revalidatePath(`/e/${event.slug}`);
  redirect(`/painel/eventos/${eventId}${qs}`);
}

export async function deleteDraftEvent(eventId: string) {
  const { supabase, event } = await getOwnedEvent(eventId);
  if (!event || event.status !== "draft") redirect("/painel");
  await supabase.from("events").delete().eq("id", eventId);
  if (event.image_path) await supabase.storage.from("event-images").remove([event.image_path]);
  redirect("/painel");
}

export async function saveTicketType(
  eventId: string,
  ticketTypeId: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase, event } = await getOwnedEvent(eventId);
  if (!event) return { error: "Evento não encontrado.", values: formValues(formData) };

  const parsed = ticketTypeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: formValues(formData) };

  if (ticketTypeId) {
    const { data: current } = await supabase
      .from("ticket_types")
      .select("sold, price_cents")
      .eq("id", ticketTypeId)
      .eq("event_id", eventId)
      .maybeSingle();
    if (!current) return { error: "Ingresso não encontrado.", values: formValues(formData) };
    if (parsed.data.quantity < current.sold) {
      return { fieldErrors: { quantity: `Já foram vendidos ${current.sold}. A quantidade não pode ser menor.` } };
    }
    if (current.sold > 0 && parsed.data.price_cents !== current.price_cents) {
      return { fieldErrors: { price_cents: "Não é possível mudar o preço de um ingresso que já tem vendas." }, values: formValues(formData) };
    }
    const { error } = await supabase
      .from("ticket_types")
      .update(parsed.data)
      .eq("id", ticketTypeId)
      .eq("event_id", eventId);
    if (error) {
    console.error("[painel]", error.code, error.message);
    return { error: dbErrorMessage(error, "Não foi possível salvar o ingresso."), values: formValues(formData) };
  }
  } else {
    const { count } = await supabase
      .from("ticket_types")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId);
    const { error } = await supabase
      .from("ticket_types")
      .insert({ ...parsed.data, event_id: eventId, sort_order: count ?? 0 });
    if (error) {
    console.error("[painel]", error.code, error.message);
    return { error: dbErrorMessage(error, "Não foi possível criar o ingresso."), values: formValues(formData) };
  }
  }

  revalidatePath(`/painel/eventos/${eventId}`);
  revalidatePath(`/e/${event.slug}`);
  return { ok: ticketTypeId ? "Ingresso atualizado." : "Ingresso criado." };
}

export async function toggleTicketType(eventId: string, ticketTypeId: string, active: boolean) {
  const { supabase, event } = await getOwnedEvent(eventId);
  if (!event) redirect("/painel");
  await supabase.from("ticket_types").update({ is_active: active }).eq("id", ticketTypeId).eq("event_id", eventId);
  revalidatePath(`/painel/eventos/${eventId}`);
  revalidatePath(`/e/${event.slug}`);
}

export async function deleteTicketType(eventId: string, ticketTypeId: string) {
  const { supabase, event } = await getOwnedEvent(eventId);
  if (!event) redirect("/painel");
  // RLS só permite apagar se sold = 0.
  await supabase.from("ticket_types").delete().eq("id", ticketTypeId).eq("event_id", eventId);
  revalidatePath(`/painel/eventos/${eventId}`);
  revalidatePath(`/e/${event.slug}`);
}
