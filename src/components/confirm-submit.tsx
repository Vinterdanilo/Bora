"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * Botão de ação destrutiva em dois passos: o primeiro clique pede confirmação,
 * o segundo envia o formulário. Evita exclusões por engano sem usar window.confirm.
 */
export function ConfirmSubmit({
  children,
  confirmText,
  pendingText = "Aguarde...",
  className,
  confirmClassName,
}: {
  children: React.ReactNode;
  confirmText: string;
  pendingText?: string;
  className: string;
  confirmClassName?: string;
}) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();

  if (!armed) {
    return (
      <button type="button" className={className} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="submit" disabled={pending} className={confirmClassName ?? className} autoFocus>
        {pending ? pendingText : confirmText}
      </button>
      <button
        type="button"
        disabled={pending}
        className="min-h-11 px-2 text-sm text-zinc-600 hover:text-zinc-900"
        onClick={() => setArmed(false)}
      >
        Cancelar
      </button>
    </span>
  );
}
