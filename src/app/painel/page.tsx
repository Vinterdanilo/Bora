import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL, type EventRow } from "@/lib/events";
import { Badge, buttonClass } from "@/components/ui";

export const metadata = { title: "Meus eventos" };

export default async function DashboardPage() {
  const user = await getUser();
  if (!user) redirect("/entrar");
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, slug, title, starts_at, city, status")
    .eq("organizer_id", user.id)
    .order("starts_at", { ascending: true })
    .returns<Pick<EventRow, "id" | "slug" | "title" | "starts_at" | "city" | "status">[]>();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Meus eventos</h1>
        <Link href="/painel/eventos/novo" className={buttonClass}>
          Novo evento
        </Link>
      </div>
      {!events?.length ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-zinc-600">
          Você ainda não criou nenhum evento.
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {events.map((e) => (
            <li key={e.id}>
              <Link href={`/painel/eventos/${e.id}`} className="flex items-center justify-between gap-4 p-4 hover:bg-zinc-50">
                <div>
                  <p className="font-semibold">{e.title}</p>
                  <p className="text-sm text-zinc-500">
                    {formatDateTime(e.starts_at)} · {e.city}
                  </p>
                </div>
                <Badge tone={e.status === "published" ? "green" : e.status === "canceled" ? "red" : "zinc"}>
                  {STATUS_LABEL[e.status]}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
