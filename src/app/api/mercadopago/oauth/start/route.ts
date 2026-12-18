import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { authorizationUrl, isMercadoPagoConfigured } from "@/lib/mercadopago";

export async function GET(request: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/entrar?next=/painel/conta", request.url));
  if (!isMercadoPagoConfigured()) return NextResponse.redirect(new URL("/painel/conta?mp=nao-configurado", request.url));

  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(authorizationUrl(state));
  res.cookies.set("mp_oauth_state", `${state}.${user.id}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/mercadopago/oauth",
    maxAge: 600,
  });
  return res;
}
