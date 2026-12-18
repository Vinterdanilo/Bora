import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { connectAccount } from "@/lib/mercadopago";
import { safeEqual } from "@/lib/crypto";

export async function GET(request: NextRequest) {
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`/painel/conta?mp=${status}`, request.url));
    res.cookies.delete({ name: "mp_oauth_state", path: "/api/mercadopago/oauth" });
    return res;
  };

  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/entrar?next=/painel/conta", request.url));

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const [savedState, savedUser] = (request.cookies.get("mp_oauth_state")?.value ?? "").split(".");
  // state amarra o retorno ao navegador e ao usuário que iniciaram a conexão (anti-CSRF).
  if (!code || !savedState || !safeEqual(state, savedState) || savedUser !== user.id) return back("erro-estado");

  try {
    await connectAccount(user.id, code);
    return back("ok");
  } catch (e) {
    console.error("[mp oauth]", e);
    return back("erro");
  }
}
