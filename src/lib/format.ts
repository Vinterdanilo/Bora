export const TIMEZONE = "America/Sao_Paulo";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBRL(cents: number) {
  return brl.format(cents / 100);
}

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
}

/** ISO (UTC) -> valor para <input type="datetime-local"> no fuso de São Paulo. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
  return parts.replace(" ", "T");
}

/**
 * Valor de <input type="datetime-local"> (horário de Brasília) -> ISO UTC.
 * O Brasil não tem horário de verão desde 2019, então o offset é fixo -03:00.
 */
export function fromLocalInput(value: string) {
  return new Date(`${value}:00-03:00`).toISOString();
}

/** "50,00" | "50" | "1.234,56" -> centavos */
export function parseBRLToCents(value: string) {
  const clean = value.trim().replace(/[R$\s.]/g, "").replace(",", ".");
  if (clean === "") return NaN;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export function centsToInput(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",");
}
