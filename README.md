# Bora

Plataforma brasileira de venda de ingressos e gestão de eventos.

Stack: Next.js 16 (App Router) + TypeScript, Supabase (Postgres, Auth, Storage), Tailwind CSS 4, Vercel,
Mercado Pago (Checkout Pro com split) e Resend.

## O que já funciona (etapa 1)

- Cadastro e login de organizador (e-mail e senha, com confirmação por e-mail).
- Painel "Meus eventos": criar, editar, publicar/despublicar e excluir rascunho.
- Evento: nome, data/hora (horário de Brasília), local, endereço, cidade, descrição e imagem de capa.
- Tipos de ingresso: nome, preço (0 = grátis), quantidade, máximo por pedido, pausar/retomar vendas.
- Página pública do evento em `/e/<slug>`, com preço + taxa da plataforma.
- Banco pronto para pedidos, ingressos com QR Code, check-in e meia-entrada futura.

## Vendas (etapa 2)

- **Recebimentos** (`/painel/conta`): o organizador conecta a conta do Mercado Pago por OAuth.
  Os tokens ficam criptografados (AES-256-GCM) na tabela `payment_accounts`, inacessível pelo navegador.
- **Checkout** na página do evento: quantidade por tipo, nome, e-mail e CPF (validado). O banco reserva o
  estoque de forma atômica (`create_order`) por 30 minutos. Gratuito: ingresso emitido na hora.
- **Pagamento**: Checkout Pro do Mercado Pago só com PIX e cartão. O dinheiro cai na conta do organizador;
  a taxa do Bora é retida via `marketplace_fee`.
- **Confirmação**: webhook (`/api/webhooks/mercadopago`, assinatura `x-signature` validada) e a volta do
  comprador ao site consultam o pagamento na API do Mercado Pago e emitem os ingressos (`confirm_order_payment`).
  Pagamento que chega depois de a reserva expirar e sem estoque é reembolsado automaticamente.
- **Pedido** (`/pedido/<id>?t=<token>`): QR Codes dos ingressos. O mesmo link vai por e-mail (Resend) com os
  QR Codes embutidos.
- **Painel do evento**: resumo de vendas e lista de compradores (sem CPF).

### Configurar o Mercado Pago

1. Em https://www.mercadopago.com.br/developers/panel/app crie uma aplicação (Checkout Pro, modelo marketplace).
2. Em **Configurações de OAuth/Redirect URL** cadastre `https://<seu-dominio>/api/mercadopago/oauth/callback`
   (local: `http://localhost:3000/api/mercadopago/oauth/callback`).
3. Em **Webhooks**, URL `https://<seu-dominio>/api/webhooks/mercadopago`, evento **Pagamentos**. Copie a
   assinatura secreta para `MP_WEBHOOK_SECRET`.
4. Preencha `MP_CLIENT_ID` e `MP_CLIENT_SECRET` (credenciais da aplicação) e gere `TOKEN_ENCRYPTION_KEY`:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
5. Para testar, crie contas de teste (vendedor e comprador) em **Contas de teste**, mantenha
   `MP_TEST_MODE=true` e conecte o organizador com a conta de teste vendedora.

O Mercado Pago não envia webhook para `localhost`. Localmente a confirmação acontece quando o comprador volta
ao site após pagar; para testar o webhook use a Vercel (preview) ou um túnel (ex.: `cloudflared`).

### Configurar o Resend

Crie a chave em https://resend.com, verifique seu domínio e preencha `RESEND_API_KEY` e `EMAIL_FROM`.
Sem a chave, o link dos ingressos é só escrito no log do servidor.

## Rodar localmente

Pré-requisitos: Node 20+ e Docker (para o Supabase local).

```bash
npm install
npm run db:start          # sobe o Supabase local e aplica as migrations
cp .env.example .env.local
```

Preencha `.env.local` com a saída do `db:start`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
SUPABASE_SECRET_KEY=<SECRET_KEY>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
PLATFORM_FEE_BPS=800
```

```bash
npm run dev               # http://localhost:3000
```

No Supabase local a confirmação de e-mail está desligada: o cadastro já entra direto no painel.

### Usuário de teste

```bash
npm run create-test-user -- teste@seudominio.com SenhaForte123 "Seu Nome"
```

Cria um organizador já confirmado usando a `SUPABASE_SECRET_KEY` do `.env.local`
(funciona com Supabase local ou Cloud). Sem argumentos, cria `teste@bora.dev` / `bora12345`.

### Testes

```bash
npm run typecheck
npm run lint
npm run test:rls          # testa as regras de segurança (RLS) contra o Supabase LOCAL
npm run test:orders       # testa reserva de estoque, pagamento e emissão de ingressos
```

## Colocar no ar (Supabase Cloud + Vercel)

1. Crie um projeto em https://supabase.com (região São Paulo, `sa-east-1`).
2. Aplique o banco:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-do-projeto>
   npx supabase db push
   ```
3. Em **Authentication > URL Configuration**: Site URL = sua URL da Vercel, e adicione
   `https://<seu-dominio>/auth/confirm` em Redirect URLs.
4. Em **Project Settings > API Keys**, copie a publishable key e a secret key.
5. Na Vercel, importe o repositório e configure as mesmas variáveis do `.env.example`.
   `SUPABASE_SECRET_KEY` nunca deve ter prefixo `NEXT_PUBLIC_`.
6. Antes de abrir para o público, configure um SMTP próprio no Supabase (Authentication > SMTP),
   porque o envio padrão tem limite baixo de e-mails por hora. Dá para usar o próprio Resend.

## Segurança

- Row Level Security em todas as tabelas. Organizador só vê e edita os próprios eventos.
- Público só lê eventos publicados e ingressos ativos.
- Pedidos e ingressos só são criados pelo servidor (chave secreta), nunca pelo navegador.
- `sold` (vendidos) não pode ser alterado pelo organizador; publicação exige ao menos um ingresso ativo.
- Imagens: cada usuário só envia arquivos na própria pasta do bucket `event-images` (JPG/PNG/WEBP, até 5 MB).

## Taxa da plataforma

8% sobre o preço de cada ingresso pago, somada ao valor pago pelo comprador (configurável em
`PLATFORM_FEE_BPS`). Ingressos gratuitos não têm taxa.

## Pendências jurídicas e contábeis

- Termos de uso e política de privacidade em `/termos` e `/privacidade` são rascunhos: revisar com advogado (CDC e LGPD).
- Emissão de nota fiscal sobre a taxa da plataforma e enquadramento tributário: validar com contador.
