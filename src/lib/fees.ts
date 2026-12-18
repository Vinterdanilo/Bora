/**
 * Taxa da plataforma: % sobre o valor de cada ingresso pago, cobrada do comprador
 * (somada ao preço). Ingressos gratuitos não têm taxa.
 * Ex.: ingresso de R$ 50,00 com 8% -> comprador paga R$ 54,00; organizador recebe R$ 50,00
 * menos as tarifas do Mercado Pago.
 */
export function platformFeeBps() {
  const raw = Number(process.env.PLATFORM_FEE_BPS ?? "800");
  return Number.isInteger(raw) && raw >= 0 && raw <= 3000 ? raw : 800;
}

export function feeForPrice(priceCents: number, bps = platformFeeBps()) {
  if (priceCents <= 0) return 0;
  return Math.round((priceCents * bps) / 10000);
}
