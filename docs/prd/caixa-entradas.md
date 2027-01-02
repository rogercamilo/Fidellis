# Caixa → módulo "Entradas" — origem, formas de recebimento, auditoria e depósito em trânsito

> **Status:** 📝 **detalhar** (spec para revisão do PO) · 2027-01.
> **Fluxo:** detalhar → **PO revisa/ajusta** → só então codar (FE+BE) → validar na **stack real do Docker**.
> **Origem:** feedback do PO sobre a tela de Caixa (jan/2027). Decisões já tomadas marcadas com ✅.
> **Relação:** estende a [D-05](d05-entradas-agnosticas-canal-origem.md) (entrada de 1ª classe, `Entry`,
> origem) e a [D-06](d06-modelo-entrada-atributos.md) (`entry_type`); usa a taxonomia do
> [parecer](parecer-finance-terceiro-setor.md) e a transferência escritural da Tesouraria.
> **Já entregue (FE, commit 3044499):** campo de valor digitável (R$, vírgula, sem setinhas) + opções de
> contagem legíveis + fix de tokens `--h-*` em modais (portal). Este doc cobre a evolução de domínio.

---

## 1. Problema

A tela de Caixa trata tudo como "coleta" em espécie. O PO quer elevá-la a **módulo de Entradas** com
governança e auditoria: uma entrada pode vir de várias **origens** e em várias **formas de recebimento**
(inclusive cartão e PIX), precisa de **trilha de auditoria por etapa**, e o **depósito** precisa refletir
que o dinheiro só está de fato no banco após a efetivação.

## 2. Conceitos (modelo de domínio)

**Entrada de caixa** (evolução de `CashSession`) = um evento de arrecadação (ex.: missa, retiro) com:

- **Origem** ✅ — `OriginType` ∈ {coleta, evento, retiro, campanha, outro} + **Descrição** (label) +
  **Data da realização da origem** (`OriginOccurredAt`, informada pelo usuário).
- **Registro (automático)** ✅ — `OpenedBy` (usuário logado) + `OpenedAt` (data/hora do registro). Já existe.
- **Formas de recebimento** ✅ (Opção 1) — valores recebidos por forma, **somando o total da entrada**:
  - **Espécie** — contado (total ou cédula×qtd). Entra no **caixa físico** → passa por depósito.
  - **Cartão de crédito** e **Cartão de débito** — separados (como a maquineta identifica). Caem na
    conta/adquirente → **sem depósito**, seguem para conciliação.
  - **PIX** — cai na conta → **sem depósito**, segue para conciliação.
  - Regra: `Total = espécie + crédito + débito + PIX`.
- **Tipos de entrada** ✅ (individualizados) — dízimo / oferta / doação são **tipos distintos**, não um
  "separe opcional". **Dízimo** pressupõe **recorrência** (e costuma ser identificado → declaração de
  contribuição); **oferta e doação** são **avulsas/esporádicas** (em geral anônimas). Tratados à parte,
  de forma explícita. (Reusa `CashEntryLine`/`entry_type` da D-05/D-06; ver §6 para a granularidade.)
- **Conferência (dupla)** — `ConfirmedBy` (≠ `OpenedBy`) + `ClosedAt`. Já existe; aplica-se ao fechamento
  da entrada (contagem da espécie + totais declarados de cartão/PIX).
- **Depósito (só espécie, 2 fases)** ✅ — ver §3.
- **Trilha de auditoria** ✅ — cada etapa grava **ator + timestamp** (ver §4).

## 3. Depósito em trânsito (2 fases, confirmação manual) ✅

Hoje `DepositedMovementId` setado = "Depositada" (trata como concluído). Correto:

1. **Depósito registrado** — tesoureiro marca que levou/levará a espécie ao banco: `DepositedBy`,
   `DepositedAt`, `BankAccountId`. Estado **"em trânsito — aguardando confirmação no banco"**.
   Escritural: sai do caixa, entra em **banco (em trânsito)**. Aviso visível de que ainda **não** está
   confirmado no banco.
2. **Depósito confirmado** — quando bate no extrato: `DepositConfirmedBy`, `DepositConfirmedAt`. Estado
   **"conciliado/confirmado"**. A confirmação **automática** (OFX/Open Finance) é o Degrau 2 já diferido
   ([[fidellis-treasury-transfer-decisions]]); por ora, **confirmação manual**.

Cartão/crédito/débito/PIX **não** têm depósito; nascem "em conta" e seguem para conciliação.

## 4. Trilha de auditoria / status progressivo ✅

Cada entrada tem uma **linha do tempo de etapas**, cada uma com **quem** e **quando**:
`Registrada` → `Contada e conferida` → `Depósito registrado (em trânsito)` → `Depósito confirmado`.

- **Lista de entradas:** mostrar a **última etapa concluída + data + responsável** por entrada.
- **Drill-down:** a linha do tempo completa (insumo de auditoria técnica e executiva). O módulo Audit já
  loga eventos; garantir que estas etapas entrem.

## 5. Impacto de backend (migração)

Na entidade `CashSession` (renomear conceito para **Entrada de caixa**; avaliar tabela nova `cash_entry`
vs colunas novas):

| Campo | Tipo | Observação |
|---|---|---|
| `OriginType` | enum/string | coleta/evento/retiro/campanha/outro |
| `OriginOccurredAt` | date | informado pelo usuário |
| `AmountCash` / `AmountCredit` / `AmountDebit` / `AmountPix` | decimal | formas de recebimento (total = Σ) |
| `DepositedBy` / `DepositedAt` | Guid / ts | fase 1 do depósito |
| `DepositStatus` | enum | none / in_transit / confirmed |
| `DepositConfirmedBy` / `DepositConfirmedAt` | Guid / ts | fase 2 |

- `CloseAsync`: além da espécie, registrar os totais de crédito/débito/PIX (entradas de 1ª classe nas
  contas/adquirente correspondentes; sem partida de caixa físico para essas).
- `DepositAsync` vira **duas operações**: registrar (in_transit) e confirmar (confirmed).
- Tipos individualizados: manter `CashEntryLine` (entry_type + valor); dízimo com gancho de recorrência
  (D-07) e identificação do contribuinte (recibo/declaração).
- **Regras a testar (integração + stack real):** Σ formas = total; dupla conferência; depósito só da
  espécie; transição in_transit→confirmed; só-em-caixa/sem-reabrir (já existem).

## 6. Decisões do PO (2027-01) ✅

1. **Granularidade:** ✅ **valor por tipo** na entrada (dízimo/oferta/doação) + **identificar o
   contribuinte do dízimo** (declaração). Oferta/doação avulsas/anônimas. Envelope-por-pessoa = evolução.
2. **Conta destino de cartão/PIX:** ✅ **escolhida a cada entrada** (o usuário indica a conta onde
   crédito/débito/PIX caíram, ao registrar). Âncora para a conciliação.
3. **Migração:** ✅ **entidade `Entry` canônica agora** (a que a D-05 havia diferido) — modelo unificado,
   não só colunas em `cash_session`.

## 6.1 Sequência de construção (camadas, cada uma validada na stack real)
1. **Backend — domínio:** entidade `Entry` canônica + formas de recebimento + tipos + vínculo à sessão/
   origem + depósito 2 fases + trilha; migração.
2. **Backend — serviços/regras:** registrar entrada (Σ formas = total; conta destino por forma),
   fechamento com dupla conferência, depósito registrar→confirmar, auditoria. Testes de integração.
3. **Backend — endpoints** + BFF.
4. **Frontend:** telas (registrar entrada, contar/conferir por forma, depósito 2 fases, lista + status
   progressivo + drill-down) pelos gates do estúdio.
5. **Validação ponta a ponta** na stack real do Docker.

## 7. Telas (frontend)

- **Registrar entrada:** origem (tipo + descrição) + **data da realização** + caixa.
- **Contar e conferir:** abas/linhas por **forma** — Espécie (total ou cédula×qtd, já pronto) · Crédito ·
  Débito · PIX; total somando; **tipos** (dízimo/oferta/doação) em bloco próprio e explícito; dupla
  conferência.
- **Depósito:** deixa claro "em trânsito até confirmar no banco"; ação separada de **confirmar depósito**.
- **Lista de entradas:** status progressivo (última etapa + responsável + data) + drill-down da trilha.
- Manter os ganhos de composição (largura cheia) e passar pelos gates (axe AA, check-composition, Ivina).

## 8. Validação (definição de pronto)

`dotnet test` do core verde (novas regras) + **stack real do Docker** exercitando o fluxo ponta a ponta
(formas, depósito 2 fases, auditoria) + gates do estúdio (composição, AAA, Ivina conclui sozinha).
