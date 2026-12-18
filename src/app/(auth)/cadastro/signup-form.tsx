"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp } from "../actions";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function SignupForm() {
  const [state, action] = useActionState(signUp, undefined);
  if (state?.ok) return <Alert kind="ok">{state.ok}</Alert>;
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <Field label="Seu nome" name="full_name" autoComplete="name" required defaultValue={state?.values?.full_name} error={state?.fieldErrors?.full_name} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} error={state?.fieldErrors?.email} />
      <Field
        label="Senha"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        hint="Mínimo de 8 caracteres"
        error={state?.fieldErrors?.password}
      />
      <label className="flex items-start gap-2 text-sm text-zinc-700">
        <input type="checkbox" name="accept_terms" required defaultChecked={state?.values?.accept_terms === "on"} className="mt-1" />
        <span>
          Li e aceito os{" "}
          <Link href="/termos" target="_blank" className="text-orange-700 underline">
            termos de uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" target="_blank" className="text-orange-700 underline">
            política de privacidade
          </Link>
          .
        </span>
      </label>
      {state?.fieldErrors?.accept_terms && <span className="text-xs text-red-600">{state.fieldErrors.accept_terms}</span>}
      <SubmitButton pendingText="Criando conta...">Criar conta</SubmitButton>
    </form>
  );
}
