# Ferramental — auditoria AAA e screenshots no apps/web

O frontend é `apps/web` (Next.js **14.2**, React 18), dev em `next dev -p 3000`. Client HTTP em
`apps/web/app/lib/api.ts`; shell/nav em `components/AppShell.tsx`; floorplans em `components/Fiori.tsx`.

## Rodar o app para inspeção

```bash
cd apps/web
npm run dev            # sobe em http://localhost:3000
```

As telas internas ficam sob `/dashboard/*` (precisa de sessão). As públicas
(`/login`, `/signup`, `/doar/[tenant]`, `/portal/[tenant]`, `/transparencia/[tenant]`, `/recibo/[id]`)
ficam fora do shell e são as mais fáceis de auditar sem autenticação.

## Screenshots (QA funcional / antes-depois)

Use **Playwright**. Capture em viewport desktop (1440×900) e mobile (390×844), pois a Ivina usa muito
celular. Para telas internas, **mocke as rotas de API** (`**/api/**`) com fixtures em vez de subir o
backend inteiro. Salve em `<skill-workspace>/<tela>/antes/` e `.../depois/`.

```js
// exemplo mínimo
const { chromium } = require('playwright');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.route('**/api/**', r => r.fulfill({ json: /* fixture */ {} }));
await p.goto('http://localhost:3000/dashboard/caixa');
await p.screenshot({ path: 'antes/caixa-desktop.png', fullPage: true });
```

## Auditoria de acessibilidade AAA (axe-core)

Rode **axe-core** via Playwright (`@axe-core/playwright`) configurado para o nível **AAA** (inclui
`wcag2aaa`/`wcag21aaa`), além de AA. Reporte por tela: violações por regra, impacto, nós afetados.
Complemente o que o axe não cobre com checagens manuais que importam para a Ivina:

- **Contraste 7:1** (texto normal) / 4.5:1 (texto grande) — nível AAA.
- **Foco visível** em todo elemento interativo; ordem de tabulação lógica.
- **Operável só por teclado** (sem mouse) — o fluxo inteiro da tarefa.
- **Semântica / leitor de tela**: landmarks, labels de formulário, nomes acessíveis, `aria-live` em
  feedback, tabelas com cabeçalhos.
- **Alvos de toque** ≥ 44×44px (mobile).

Scorecard por tela: `AAA: X violações (crít/sério/moderado)`, com delta antes→depois.

**Regra de processo (inegociável, lição cara):** verifique **por imagem + axe ANTES de declarar
pronto**. Validar só por código + persona + `tsc` deixou passar vários defeitos visuais na Tesouraria
que o PO pegou em rodadas sucessivas. Rode o `shoot-<tela>.mjs` e **leia o PNG** a cada mudança
visível; rode o `axe-<tela>.mjs` nos **estados-chave × temas (claro/escuro)** — AA é obrigatório,
AAA-7:1 de acento é resíduo aceitável. Animações variam o contraste por timing: rode o axe algumas
vezes. Modelo pronto: `harness/axe-tesouraria.mjs`. Mais padrões em `references/patterns-and-lessons.md`.

## Harness de preview — VER a tela como imagem (pronto, use-o)

Existe um harness pronto em `../harness/` (irmão deste `references/`), que captura screenshots dos
estados-chave com `**/api/public/**` e sessão mockados — sem subir o backend. É assim que o estúdio
analisa a tela **como imagem**, não só como código. Arquivos:
- `harness/fixtures.mjs` — fixtures por estado (membro, vazio, checkout PIX/boleto) + `mockApi(page)`
  que intercepta as rotas. **Ordem de match importa** (ex.: `/member` contém `me`; teste give/pledge
  antes de `/me`).
- `harness/shoot.mjs` — captura login + membro + checkout em desktop (1440×900) e mobile (390×844).

**Fluxo para rodar:**
```bash
# 1. subir o app (uma vez)
cd apps/web && rm -rf .next && npm run dev   # espere "Ready"; confirme com curl :3000/portal/demo

# 2. instalar o harness (uma vez por máquina)
cd .claude/skills/fidellis-frontend-studio/harness && npm install && npx playwright install chromium

# 3. capturar
BASE_URL=http://localhost:3000 OUT=./shots node shoot.mjs
```
Depois, **leia os PNGs** em `harness/shots/` com a ferramenta Read (ela renderiza a imagem) para o
Designer visual e a Ivina avaliarem de fato o resultado. Para outra tela, estenda `fixtures.mjs` com
os estados dela e adicione cenários em `shoot.mjs` (injete `?token=test` para pular o login mágico).

## Validar REGRAS DE NEGÓCIO (não é o demo) — dois gates

O demo mode (harness acima) valida **só o frontend**. Regra de negócio se prova onde mora. Ver padrão R.

**Gate 1 — rápido (lógica), sem infra:** testes de integração do core (InMemory EF).
```bash
dotnet test services/core/tests/Fidellis.IntegrationTests              # tudo (202 testes ~40s)
dotnet test services/core/tests/Fidellis.IntegrationTests --filter "FullyQualifiedName~CashSessionTests"
```

**Gate 2 — leito de validação real (Docker, espelha produção):** infra + migrações + schema
multi-tenant + auth + wiring API+BFF + persistência + regras **ao vivo**. Receita comprovada (jan/2027):
```bash
# infra (Postgres 5433 / Redis 6379 / MinIO) — normalmente já no ar
docker compose -f infra/docker/docker-compose.yml up -d postgres redis minio

# API core (.NET) — roda migrações no startup; health em /health/live
DATABASE_URL="Host=localhost;Port=5433;Database=fidellis;Username=fidellis;Password=fidellis_dev" \
  REDIS_URL="localhost:6379" ASPNETCORE_URLS="http://localhost:5080" \
  dotnet run --project services/core/src/Fidellis.Api --no-build     # :5080 (rodar em background)

# BFF (Nest)
cd apps/bff && npm run build && CORE_URL="http://localhost:5080" BFF_PORT=4000 node dist/main.js  # :4000

# exercitar o fluxo com token real (login → ações → conferir persistência/erros)
TOKEN=$(curl -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" \
  -d '{"email":"rogercmdb@gmail.com","password":"Fidellis@2026"}' | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).accessToken))")
# depois: fetch ao :4000 com Authorization: Bearer $TOKEN contra os endpoints da tela;
# confira status HTTP + corpo das regras (ex.: Caixa → "dupla conferência exige um segundo responsável").
```
Notas: `ROUTES`/paths com `/` inicial no Git Bash sofrem path-munging → prefixe `MSYS_NO_PATHCONV=1`.
Para reaproveitar a stack pela UI: no web, faça login real em `/login?preview=0` (desliga o demo mock).

## Notas de ambiente (importantes nesta máquina)

- O repo vive no **OneDrive**. `next dev` pode quebrar com `EINVAL readlink` no `.next` → `rm -rf
  apps/web/.next` e subir de novo.
- **Não rodar `next build` com o `next dev` no ar** — o build clobbera o `.next` do dev e gera 500s.
  Deixe o build para o CI, ou reinicie o dev depois.
- Postgres de dev sobe via `docker compose -f infra/docker/docker-compose.yml` (nesta máquina já foi
  usado na porta 5433 por conflito na 5432).
