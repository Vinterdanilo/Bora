// Cria (ou recria) um organizador de teste já confirmado, sem depender do envio de e-mail.
// Uso: npm run create-test-user -- email@exemplo.com SenhaForte123 "Nome"
import { createClient } from "@supabase/supabase-js";

const [email = "teste@bora.dev", password = "bora12345", fullName = "Organizador Teste"] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY no .env.local");
  process.exit(1);
}

async function main() {
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});

if (error) {
  if (error.code === "email_exists" || error.code === "user_already_exists") {
    console.log(`Já existe uma conta com ${email}. Use essa senha ou troque em Authentication > Users.`);
    return;
  }
  console.error("Erro ao criar usuário:", error.code ?? error.status, error.message);
  if (error.message?.includes("Database error")) {
    console.error("Dica: a migration do banco foi aplicada? Rode `npx supabase db push`.");
  }
  if (/api key|jwt/i.test(error.message)) {
    console.error("Dica: SUPABASE_SECRET_KEY precisa ser a chave secreta (sb_secret_...) do mesmo projeto da URL.");
  }
  process.exitCode = 1;
  return;
}

console.log("Usuário de teste criado:");
console.log(`  e-mail: ${email}`);
console.log(`  senha:  ${password}`);
console.log(`  id:     ${data.user.id}`);
console.log("Entre em http://localhost:3000/entrar");
}

await main();
