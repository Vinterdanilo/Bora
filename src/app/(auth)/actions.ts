"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { credentialsSchema, formValues, signupSchema, zodFieldErrors, type FormState } from "@/lib/validation";

function safeNext(next: FormDataEntryValue | null) {
  const v = typeof next === "string" ? next : "";
  // Só caminhos internos, evita open redirect.
  return v.startsWith("/") && !v.startsWith("//") ? v : "/painel";
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = credentialsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: formValues(formData) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.", values: formValues(formData) };
    }
    return { error: "E-mail ou senha incorretos.", values: formValues(formData) };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error), values: formValues(formData) };
  if (formData.get("accept_terms") !== "on") {
    return { fieldErrors: { accept_terms: "É preciso aceitar os termos e a política de privacidade" }, values: formValues(formData) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name },
      emailRedirectTo: `${SITE_URL}/auth/confirm?next=/painel`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: "Senha fraca. Use letras e números." }, values: formValues(formData) };
    return { error: "Não foi possível criar a conta. Tente novamente.", values: formValues(formData) };
  }
  // Se a confirmação de e-mail estiver desligada no Supabase, já há sessão.
  if (data.session) redirect("/painel");
  return { ok: "Conta criada! Enviamos um link de confirmação para o seu e-mail." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
