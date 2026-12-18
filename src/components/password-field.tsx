"use client";

import { useId, useState } from "react";
import { inputClass } from "@/components/ui";

export function PasswordField({
  label = "Senha",
  error,
  hint,
  autoComplete,
}: {
  label?: string;
  error?: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-zinc-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name="password"
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={8}
          required
          className={`${inputClass} pr-20`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-1 my-1 rounded-md px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
          aria-pressed={show}
        >
          {show ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      {hint && !error && (
        <span id={`${id}-hint`} className="text-xs text-zinc-500">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-err`} className="text-xs font-medium text-red-600">
          {error}
        </span>
      )}
    </div>
  );
}
