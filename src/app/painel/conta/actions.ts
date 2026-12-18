"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { disconnectAccount } from "@/lib/mercadopago";

export async function disconnectMercadoPago() {
  const user = await getUser();
  if (!user) redirect("/entrar");
  await disconnectAccount(user.id);
  revalidatePath("/painel/conta");
}
