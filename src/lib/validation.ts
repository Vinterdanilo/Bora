import { z } from "zod";
import { fromLocalInput, parseBRLToCents } from "@/lib/format";

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data e hora inválidas")
  .transform(fromLocalInput);

export const eventSchema = z
  .object({
    title: z.string().trim().min(3, "Nome muito curto").max(120),
    description: z.string().trim().max(5000).default(""),
    starts_at: localDateTime,
    ends_at: z
      .string()
      .optional()
      .transform((v) => (v ? fromLocalInput(v) : null)),
    venue_name: z.string().trim().min(2, "Informe o local").max(120),
    venue_address: z.string().trim().min(5, "Informe o endereço").max(250),
    city: z.string().trim().min(2, "Informe a cidade").max(80),
  })
  .refine((e) => !e.ends_at || e.ends_at > e.starts_at, {
    message: "O término deve ser depois do início",
    path: ["ends_at"],
  });

export const ticketTypeSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(80),
  description: z.string().trim().max(500).default(""),
  price_cents: z
    .string()
    .transform(parseBRLToCents)
    .refine((n) => Number.isInteger(n) && (n === 0 || n >= 100), "Preço deve ser 0 (grátis) ou no mínimo R$ 1,00")
    .refine((n) => n <= 10_000_00, "Preço máximo: R$ 10.000,00"),
  quantity: z.coerce.number().int("Quantidade inválida").min(1, "Mínimo 1").max(100000),
  max_per_order: z.coerce.number().int().min(1).max(50).default(10),
});

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(8, "A senha precisa de ao menos 8 caracteres").max(72),
});

export const signupSchema = credentialsSchema.extend({
  full_name: z.string().trim().min(2, "Informe seu nome").max(120),
});

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export type FormState =
  | { error?: string; fieldErrors?: Record<string, string>; ok?: string; values?: Record<string, string> }
  | undefined;

/** Devolve o que o usuário digitou, para o formulário não ser limpo após erro (exceto senhas e arquivos). */
export function formValues(formData: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of formData) {
    if (typeof v === "string" && !k.startsWith("$") && k !== "password") out[k] = v;
  }
  return out;
}

export function zodFieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
