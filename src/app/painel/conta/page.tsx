import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { getAccountStatus, isMercadoPagoConfigured } from "@/lib/mercadopago";
import { formatDateTime } from "@/lib/format";
import { Alert, Badge, buttonClass, dangerButtonClass, secondaryButtonClass } from "@/components/ui";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { disconnectMercadoPago } from "./actions";

export const metadata = { title: "Recebimentos" };

const MESSAGES: Record<string, { kind: "ok" | "error"; text: string }> = {
  ok: { kind: "ok", text: "Conta do Mercado Pago conectada. Você já pode publicar eventos pagos." },
  erro: { kind: "error", text: "Não foi possível conectar ao Mercado Pago. Tente de novo." },
  "erro-estado": { kind: "error", text: "A conexão expirou ou foi iniciada em outro navegador. Tente de novo." },
  "nao-configurado": { kind: "error", text: "O Mercado Pago ainda não foi configurado neste ambiente (MP_CLIENT_ID)." },
};

export default async function AccountPage({ searchParams }: PageProps<"/painel/conta">) {
  const user = await getUser();
  if (!user) redirect("/entrar?next=/painel/conta");
  const { mp } = await searchParams;
  const configured = isMercadoPagoConfigured();
  const account = configured ? await getAccountStatus(user.id) : null;
  const msg = typeof mp === "string" ? MESSAGES[mp] : undefined;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Recebimentos</h1>
      <p className="mb-6 text-sm text-zinc-600">
        O dinheiro das vendas cai direto na sua conta do Mercado Pago. O Bora recebe só a taxa de serviço, separada
        automaticamente em cada pagamento.
      </p>
      {msg && (
        <div className="mb-4">
          <Alert kind={msg.kind}>{msg.text}</Alert>
        </div>
      )}
      <section className="rounded-xl border border-zinc-200 bg-white p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Mercado Pago</h2>
          {account ? <Badge tone="green">Conectado</Badge> : <Badge>Não conectado</Badge>}
        </div>
        {account ? (
          <>
            <p className="text-sm text-zinc-700">
              Conta <span className="font-mono">{account.provider_user_id}</span>
              {!account.live_mode && <span className="text-orange-700"> (modo de teste)</span>}, conectada em{" "}
              {formatDateTime(account.connected_at)}.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="/api/mercadopago/oauth/start" className={secondaryButtonClass}>
                Reconectar
              </a>
              <form action={disconnectMercadoPago}>
                <ConfirmSubmit
                  className={secondaryButtonClass}
                  confirmClassName={dangerButtonClass}
                  confirmText="Sim, desconectar"
                  pendingText="Desconectando..."
                >
                  Desconectar
                </ConfirmSubmit>
              </form>
            </div>
            <p className="mt-3 text-xs text-zinc-500">Sem conta conectada, os ingressos pagos ficam indisponíveis.</p>
          </>
        ) : (
          <>
            <p className="text-sm text-zinc-700">
              Conecte sua conta para vender ingressos pagos com PIX e cartão. Eventos gratuitos não precisam.
            </p>
            <a href="/api/mercadopago/oauth/start" className={`${buttonClass} mt-4`}>
              Conectar Mercado Pago
            </a>
          </>
        )}
      </section>
    </div>
  );
}
