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
    console.error("[signIn]", error.code, error.status, error.message);
    const values = formValues(formData);
    if (error.code === "email_not_confirmed") {
      return { error: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.", values };
    }
    if (error.code === "invalid_credentials") {
      return { error: "E-mail ou senha incorretos.", values };
    }
    if (error.code === "over_request_rate_limit") {
      return { error: "Muitas tentativas. Aguarde um minuto e tente de novo.", values };
    }
    if (/api key|jwt/i.test(error.message) || error.status === 401) {
      return {
        error:
          "Configuração do Supabase inválida: confira NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no .env.local e reinicie o servidor.",
        values,
      };
    }
    return { error: "Não foi possível entrar agora. Tente novamente em instantes.", values };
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
    console.error("[signUp]", error.code, error.status, error.message);
    const values = formValues(formData);
    switch (error.code) {
      case "weak_password":
        return { fieldErrors: { password: "Senha fraca. Use letras e números." }, values };
      case "user_already_exists":
      case "email_exists":
        return { fieldErrors: { email: "Já existe uma conta com este e-mail. Tente entrar." }, values };
      case "email_address_invalid":
        return { fieldErrors: { email: "Use um e-mail real. Domínios de teste costumam ser recusados." }, values };
      case "over_email_send_rate_limit":
        return {
          error: "Muitos cadastros em pouco tempo e o limite de envio de e-mails foi atingido. Tente de novo em alguns minutos.",
          values,
        };
      case "email_address_not_authorized":
        return {
          error: "O envio de e-mail do Supabase só aceita endereços da equipe do projeto. Configure um SMTP próprio.",
          values,
        };
      case "signup_disabled":
        return { error: "Novos cadastros estão desativados no momento.", values };
      default:
        if (/api key|jwt/i.test(error.message) || error.status === 401) {
          return {
            error: "Configuração do Supabase inválida: confira as chaves no .env.local e reinicie o servidor.",
            values,
          };
        }
        if (error.message?.includes("Database error")) {
          return { error: "Erro no banco ao criar a conta. Confira se a migration foi aplicada no Supabase.", values };
        }
        return { error: "Não foi possível criar a conta. Tente novamente.", values };
    }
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
