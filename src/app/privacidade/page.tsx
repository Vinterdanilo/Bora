export const metadata = { title: "Política de privacidade" };

// RASCUNHO: precisa de revisão de advogado antes do lançamento (LGPD).
export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 leading-relaxed text-zinc-700">
      <h1 className="mb-2 text-2xl font-bold text-zinc-900">Política de privacidade</h1>
      <p className="mb-6 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">
        Rascunho em revisão jurídica. Versão final antes do lançamento.
      </p>
      <h2 className="mt-6 font-semibold text-zinc-900">Quais dados coletamos</h2>
      <ul className="list-disc pl-5">
        <li>Organizadores: nome, e-mail e senha (armazenada de forma criptografada).</li>
        <li>Compradores: nome, e-mail e CPF, usados para emitir o ingresso, prevenir fraude e cumprir obrigações fiscais.</li>
      </ul>
      <h2 className="mt-6 font-semibold text-zinc-900">Com quem compartilhamos</h2>
      <p>
        Com o organizador do evento comprado (nome e e-mail, para lista de participantes e check-in), com o Mercado
        Pago (processamento do pagamento) e com o Resend (envio de e-mails). Não vendemos dados.
      </p>
      <h2 className="mt-6 font-semibold text-zinc-900">Seus direitos (LGPD)</h2>
      <p>
        Você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail de contato do Bora. Alguns dados podem
        ser mantidos pelo prazo exigido em lei (ex.: registros fiscais).
      </p>
    </div>
  );
}
