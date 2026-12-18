import "server-only";
import QRCode from "qrcode";

/** Conteúdo do QR Code do ingresso. O check-in lê este texto. */
export function ticketQrPayload(code: string) {
  return `BORA:${code}`;
}

export function qrDataUrl(code: string) {
  return QRCode.toDataURL(ticketQrPayload(code), { errorCorrectionLevel: "M", margin: 2, width: 320 });
}

export function qrPngBuffer(code: string) {
  return QRCode.toBuffer(ticketQrPayload(code), { errorCorrectionLevel: "M", margin: 2, width: 320, type: "png" });
}
