# Forno & Mesa v2.0 — Plataforma Comercial de Delivery, Cardápio Digital & ERP Gastronômico

Sistema full-stack reconstruído do zero para operação comercial imediata de **Padaria Artesanal, Cafeteria, Confeitaria & Bistrô**, inspirado nos principais padrões do mercado (**iFood**, **Anota AI / Cardápio Web**, **Saipos** e **Toast**).

Desenvolvido com **Next.js 16 (App Router + `proxy.ts`)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Prisma 6 (Decimal preciso)**, **PostgreSQL 16**, **SSE em tempo real**, **BR Code PIX EMVCo (CRC-16/CCITT-FALSE)** e fotografia gastronômica editorial local em `public/images/`.

---

## Principais Módulos

### Vitrine Pública & Portais do Cliente
- **`/` — Cardápio & Delivery Comercial**: hero fotográfico, status da loja e bairro/taxa, filtros por categoria e tags (`Mais vendido`, `Promoção`, `Vegetariano`, `Sem glúten`), busca instantânea, cupons ativos clicáveis e barra de progresso de frete grátis.
- **Modal de Personalização (Complementos & Adicionais)**: grupos obrigatórios e opcionais com validação de `minSelect` / `maxSelect`, cálculo dinâmico no cliente e revalidação estrita no servidor.
- **Sacola & Checkout Completo**: persistência em `localStorage`, sugestões de cross-sell, cupons com regras (validade, limite de usos, canal, 1º pedido), resgate de pontos de fidelidade, consulta de CEP (`/api/cep/[cep]`), endereços salvos do cliente, agendamento ou imediato, PIX, Cartão, Vale Refeição e Dinheiro com troco.
- **`/acompanhar/[code]?t=[token]` — Rastreamento ao Vivo**: atualização via **SSE (Server-Sent Events)**, linha do tempo (`OrderStatusEvent`), **QR Code PIX escaneável + Copia e Cola EMVCo**, resumo formatado para WhatsApp e avaliação pós-entrega.
- **`/mesa/[number]?token=[qrToken]` — Cardápio QR na Mesa**: ambiente isolado com comanda ao vivo, complementos, **Chamar Garçom** e **Pedir a Conta**.
- **`/reservas`**, **`/encomendas`** e **`/conta`** (Clube Fidelidade por telefone + PIN, múltiplos endereços salvos e botão **Pedir Novamente**).

### Backoffice Comercial Multi-Rota (`/admin/*`)
Protegido por `src/proxy.ts` + RBAC fail-closed em todas as rotas e APIs (`/api/admin/*`). Nenhum PIN ou senha é exposto em telas públicas.

- **`/admin/login`**: login por **E-mail & Senha** ou **PIN de Operador** (rate-limit + `scrypt` + HMAC-SHA256 `HttpOnly`).
- **`/admin` — Visão Geral**: receita paga, meta diária, ticket médio, vendas por hora, mix de canais/pagamentos, Top 5 produtos, alertas de estoque, pedidos aguardando aceite e Mural do Turno.
- **`/admin/pedidos` — Gestor de Pedidos**: fila destacada **Aguardando Confirmação** (Aceitar / Recusar com motivo e estorno atômico), Kanban ao vivo (`Confirmados → Em Preparo → Prontos → Saiu p/ Entrega`), atribuição de entregador cadastrado, confirmação de pagamento, WhatsApp, cupom térmico **80mm (Via Cliente e Via Cozinha)**, histórico, cadastro de bairros/taxas e entregadores.
- **`/admin/pdv` — PDV Balcão & Mesas**: lançamento rápido com peso em `KG`, modificadores, desconto, vínculo fidelidade, troco e cupom 80mm.
- **`/admin/kds` — KDS Cozinha & Forno**: display por estação (`Forno`, `Cozinha`, `Confeitaria`, `Bar`, `Balcão`) com SLA colorido e sincronização automática com o Delivery.
- **`/admin/mesas` — Mesas, Display QR & Reservas**: alertas pulsantes de chamado de garçom/conta, divisão de conta, placa QR Code imprimível (`@media print`) e gestão de reservas.
- **`/admin/cardapio` — Cardápio & Adicionais**: CRUD de categorias/produtos com compressão de foto, disponibilidade em 1 clique, **Editor de Grupos de Complementos** e cálculo de **CMV / Margem** por ficha técnica.
- **`/admin/producao` — Fornadas & Encomendas**: concluir fornada repõe estoque automaticamente (`StockMovement` tipo `FORNADA`) e gestão de bolos sob encomenda.
- **`/admin/estoque` — Estoque & Caixa**: Kardex auditável (Entrada, Perda, Ajuste, Venda, Fornada, Estorno) + turno de caixa com sangria, suprimento e **fechamento cego** (cálculo de quebra/sobra).
- **`/admin/financeiro` — Financeiro, DRE & Repasses**: DRE gerencial filtrando por `paymentStatus === "PAGO"`, contas a pagar/receber, **Acerto de Entregadores** com baixa financeira e exportação CSV.
- **`/admin/clientes` — CRM, Cupons & Avaliações**: pontos e níveis de fidelidade, cupons avançados e respostas da loja às avaliações.
- **`/admin/configuracoes` — Configurações, PIX & Equipe**: perfil comercial, **Chave PIX com pré-visualização BR Code EMVCo**, **Editor de Horário Semanal** (`America/Sao_Paulo`), taxas, equipe RBAC e log de auditoria.

---

## Como rodar localmente

```bash
# 1. Instalar dependências
npm install

# 2. Configurar ambiente local (ajuste DATABASE_URL e AUTH_SECRET)
cp .env.example .env

# 3. Subir PostgreSQL via Docker
docker compose up -d

# 4. Gerar Prisma Client, sincronizar schema e popular dados de demonstração
npx prisma generate
npx prisma db push
npm run db:seed

# 5. Iniciar em desenvolvimento
npm run dev
```

Acesse:
- Loja / Delivery: `http://localhost:3001`
- Painel Administrativo: `http://localhost:3001/admin/login`

---

## Credenciais iniciais de desenvolvimento (`src/server/db/seed.ts`)

> **Atenção:** Altere todas as senhas, PINs e `AUTH_SECRET` antes de publicar em produção.

| Perfil | E-mail | Senha | PIN |
| --- | --- | --- | --- |
| Administrador | `admin@fornoemesa.com` | `forno2026` | `2026` (`ERP_OPERATOR_PIN`) |
| Caixa / PDV | `caixa@fornoemesa.com` | `caixa2026` | `1010` |
| Garçom / Salão | `garcom@fornoemesa.com` | `garcom2026` | `2020` |
| Cozinha / Forno | `cozinha@fornoemesa.com` | `cozinha2026` | `3030` |

Cliente demo Clube Fidelidade: `(11) 98812-3401` · PIN `1234`.

---

## Arquitetura de Pastas

```text
src/
  proxy.ts                    # Guard Next.js 16 + RBAC + Headers de segurança
  lib/
    domain/                   # Lógica pura: dinheiro, preços, modificadores, cupons, PIX EMVCo, horários, DRE, WhatsApp
    rbac.ts                   # Permissões e rotas por perfil
    schemas.ts                # Validação Zod
    types.ts                  # DTOs tipados
    __tests__/domain.test.ts  # Testes unitários (Node 22 native test runner)
  server/
    auth/                     # scrypt, HMAC-SHA256, rate limit, session cookies, route-policy
    db/                       # Singleton Prisma, helpers Decimal e seed idempotente
    events/                   # Bus SSE tipado (globalThis)
    services/                 # Regras transacionais (order, menu, delivery, table, production, finance, customer, admin)
  components/
    ui/                       # BrandLogo, ThemeToggle, ProductPhoto, ReceiptPrintModal (80mm)
    storefront/               # Carrinho, Customizer, Checkout Drawer, Tracker PIX, Table QR, Conta
    admin/                    # Login, Shell SSE, Dashboard, Pedidos, PDV, KDS, Mesas, Cardápio, Produção, Estoque/Caixa, Financeiro, Clientes, Configurações
  app/
    (storefront)/             # Vitrine, /acompanhar/[code], /mesa/[number], /reservas, /encomendas, /conta
    admin/                    # /admin/login e /admin/(shell)/*
    api/                      # Endpoints REST públicos, protegidos e streams SSE
```

---

## Scripts de Verificação

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint (0 erros / 0 warnings)
npm test            # Node 22 test runner (src/lib/__tests__/*.test.ts)
npm run build       # prisma generate && next build
```

## Deploy em Produção (Vercel / Docker + PostgreSQL)

1. Configure `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET` (segredo aleatório forte) e `ERP_OPERATOR_PIN`.
2. O script `npm run vercel-build` (`scripts/vercel-build.mjs`) executa `prisma generate`, sincroniza o schema (`prisma db push`) quando `DATABASE_URL` está configurada e roda `next build`.
3. Após o primeiro deploy, execute `npm run db:seed` uma vez para criar configurações, categorias e usuário admin inicial, e configure sua chave PIX e horários em `/admin/configuracoes`.
