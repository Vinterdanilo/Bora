export const metadata = { title: "Termos de uso" };

// RASCUNHO: precisa de revisão de advogado antes do lançamento.
export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 leading-relaxed text-zinc-700">
      <h1 className="mb-2 text-2xl font-bold text-zinc-900">Termos de uso</h1>
      <p className="mb-6 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">
        Rascunho em revisão jurídica. Versão final antes do lançamento.
      </p>
      <h2 className="mt-6 font-semibold text-zinc-900">1. O que é o Bora</h2>
      <p>
        O Bora é uma plataforma que conecta organizadores de eventos e compradores de ingressos. O organizador é o
        responsável pela realização do evento e pelas informações publicadas.
      </p>
      <h2 className="mt-6 font-semibold text-zinc-900">2. Pagamentos e taxa</h2>
      <p>
        Os pagamentos são processados pelo Mercado Pago. O valor do ingresso é repassado ao organizador; o Bora cobra
        uma taxa de serviço por ingresso pago, informada antes da compra. Eventos gratuitos não têm taxa.
      </p>
      <h2 className="mt-6 font-semibold text-zinc-900">3. Direito de arrependimento e reembolso</h2>
      <p>
        Conforme o art. 49 do Código de Defesa do Consumidor, o comprador pode desistir da compra em até 7 dias a
        contar da compra, desde que antes do início do evento, com reembolso integral. Em caso de cancelamento do
        evento pelo organizador, o valor é devolvido integralmente.
      </p>
    </div>
  );
}
