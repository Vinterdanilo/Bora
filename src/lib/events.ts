import { SUPABASE_URL } from "@/lib/env";

export type EventRow = {
  id: string;
  organizer_id: string;
  slug: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  venue_name: string;
  venue_address: string;
  city: string;
  image_path: string | null;
  status: "draft" | "published" | "canceled";
  published_at: string | null;
};

export type TicketTypeRow = {
  id: string;
  event_id: string;
  name: string;
  description: string;
  price_cents: number;
  quantity: number;
  sold: number;
  max_per_order: number;
  is_active: boolean;
  sort_order: number;
};

export function eventImageUrl(path: string | null) {
  if (!path) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/event-images/${path}`;
}

export const STATUS_LABEL: Record<EventRow["status"], string> = {
  draft: "Rascunho",
  published: "Publicado",
  canceled: "Cancelado",
};
