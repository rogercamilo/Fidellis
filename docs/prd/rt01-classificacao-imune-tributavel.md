# RT-01 — Classificação imune × tributável (Reforma Tributária)

> **Status:** 📝 **detalhar** (requisitos para revisão do PO) · 2027-01.
> **Fluxo:** detalhar → **PO revisa/ajusta** → só então codar (FE+BE) → validar na **stack real do Docker**.
> **Origem:** roadmap de conformidade da reforma tributária (vault `Conformidade & Legislação/Roadmap de
> conformidade — reforma tributária (DTs)`), item **RT-01** — prioridade Alta, sem bloqueio regulatório,
> "base das demais". Reusa a [D-06](d06-modelo-entrada-atributos.md) (`entry_type`).
> **Relação:** evidencia a imunidade (CF art. 150, VI, "b"; CTN art. 9º e art. 14) para o release de
> conformidade; **RT-02** (custo não-creditável) e **RT-04** (split payment) seguem **congelados** até as
> PLPs 26/2026 e 45/2026 — RT-01 **não** depende delas.

---

## 1. Problema

A reforma (IBS/CBS, EC 132/2023 + LC 214/2025) não tributa a **contribuição religiosa** (dízimo, oferta,
doação, coleta) — a imunidade dos templos permanece. O que muda é o **custo das aquisições** (RT-02) e,
para quem exerce **atividade econômica** (venda de produtos, serviços, ingressos, aluguel), a incidência no
regime geral. Para que o Fidellis **evidencie a imunidade** e prepare a base das demais conformidades,
cada entrada de receita precisa carregar sua **natureza tributária**: **imune** (contribuição, sem
contrapartida) × **tributável** (atividade econômica, com contrapartida). Hoje o modelo não tem esse
atributo — só `entry_type` (dízimo/oferta/doação).

## 2. Conceito (modelo de domínio)

**Natureza tributária da receita** — atributo **ortogonal** ao `entry_type` (D-06) e à origem (D-05):

- **`immune`** — contribuição/liberalidade **sem contrapartida** (dízimo, oferta, doação, coleta). Alcançada
  pela imunidade (CF 150 VI b). É o **default** de toda contribuição.
- **`taxable`** — receita de **atividade econômica** com contrapartida habitual (venda em bazar/livraria,
  serviço, ingresso de evento, aluguel). A imunidade **não** alcança atividade econômica estranha à
  finalidade; entra no regime geral (IBS/CBS). Nasce **só por ação explícita** ou de rubrica marcada.

> **Decisão pendente D-1 (ver §7):** manter **binário** (`immune`/`taxable`) ou incluir um 3º valor
> `exempt` (isenta — atividade ligada à finalidade, porém não imune). Recomendação: **binário agora**;
> isenção como evolução (o vault distingue imunidade × isenção, mas RT-01 fala "imune × atividade
> econômica tributável").

O atributo vive em dois lugares, um herdando do outro:
- **`Entry.TaxNature`** — a classificação efetiva da entrada (o que os relatórios somam).
- **`FinanceCategory.DefaultTaxNature`** (rubricas de receita) — default que a entrada **herda** ao ser
  categorizada, reduzindo trabalho manual. Sobrescrito pela classificação explícita da entrada.

## 3. Regras de negócio

- **RN-01 — Default seguro:** contribuições (`entry_type ∈ {tithe, offering, donation}`, qualquer origem)
  nascem **`immune`**. Nada é `taxable` sem rubrica marcada ou ação explícita do usuário.
- **RN-02 — Atividade econômica é tributável:** receita de venda/serviço/ingresso/aluguel classifica como
  `taxable`. A imunidade não a alcança (atividade econômica estranha à finalidade essencial).
- **RN-03 — Herança:** ao associar uma entrada a uma rubrica de receita com `DefaultTaxNature`, a entrada
  herda essa natureza **se** não houver classificação explícita. Classificação explícita da entrada vence.
- **RN-04 — Reclassificação auditável:** alterar a natureza de uma entrada grava evento de auditoria
  (quem, quando, de→para) — insumo do conselho/contador. Reusa o módulo Audit.
- **RN-05 — Escopo = receita:** RT-01 classifica **entradas** (receita). Despesas/aquisições (crédito/custo
  não-creditável) são **RT-02** — fora deste item (congelado).
- **RN-06 — Competência:** a classificação acompanha a entrada; mudança retroativa reclassifica a própria
  entrada (e seus lançamentos de segregação), sem reabrir período fechado (respeita o fechamento contábil).

## 4. Requisitos funcionais

| ID | Requisito |
|----|-----------|
| **RF-RT-01-01** | Toda entrada de receita tem `TaxNature` (`immune`/`taxable`), com **default derivado** do `entry_type`/rubrica (RN-01). |
| **RF-RT-01-02** | Usuário com permissão (`CanLaunch`) pode **classificar/reclassificar** a natureza de uma entrada, com trilha de auditoria (RN-04). |
| **RF-RT-01-03** | Rubricas de receita (`FinanceCategory kind=revenue`) têm `DefaultTaxNature`; entradas categorizadas herdam (RN-03). |
| **RF-RT-01-04** | Relatórios/demonstrações **segregam** receita imune × receita de atividade econômica tributável (total reconcilia com a receita total). |
| **RF-RT-01-05** | **Pedagogia** (ligação com RT-06): explicar imune×tributável na UI via `TermHint`/`terms.ts` ("sua comunidade segue imune no que recebe; o que muda é o custo do que compra / a atividade econômica"). |
| **RF-RT-01-06** | Visibilidade: a natureza aparece na entrada (lista/detalhe) e nas demonstrações; nenhuma entrada fica sem classificação (migração faz backfill conservador → `immune`). |

## 5. Impacto de backend (modelo + migração)

- **`Entry.TaxNature`** (`string`, default `immune`) — em `TenantData/Entry.cs`. Constantes em novo
  `TaxNatures` (`immune`/`taxable`, `IsValid`), análogo a `EntryTypes`/`PaymentMethods`.
- **`FinanceCategory.DefaultTaxNature`** (`string?`, nulo = sem default).
- **Migração (tenant):** add colunas; **backfill conservador** — todas as entradas existentes → `immune`
  (são contribuições); rubricas de venda/serviço, se existirem, → `taxable`.
- **Derivação no registro:** `CashSessionService.CloseAsync`, `ManualEntryService`, checkout/portal e o
  canal de integração setam `TaxNature` pelo default (RN-01) quando não informado.
- **Segregação nos relatórios:** estender o motor de demonstrações (já existe `income-segregated` por
  fundo/dimensão — ver [[fidellis-frontend-gaps]]) com um **corte por natureza tributária**: novo
  `GET /api/finance/reports/tax-nature-summary?year=&unit=` (totais imune × tributável + % e contagem).
- **Auditoria:** evento `entry.tax_nature_reclassified` no `IAuditLog`.

## 6. Contratos de API

- **Entry DTO** ganha `taxNature`.
- **`PATCH /api/finance/entries/{id}/tax-nature`** — body `{ "taxNature": "immune|taxable" }`; RBAC
  `CanLaunch`; grava auditoria; 400 para valor inválido / entrada em período fechado.
- **`FinanceCategory`** create/update aceita `defaultTaxNature`.
- **`GET /api/finance/reports/tax-nature-summary`** — `{ immune: { total, count }, taxable: { total, count }, total }`.
- Front (`apps/web/app/lib/api.ts`): tipo `TaxNature` + rótulos; `setEntryTaxNature`; `taxNatureSummary`.

## 7. Decisões pendentes (para o PO)

1. **D-1 — Binário × ternário:** `immune`/`taxable` (recomendado) **ou** incluir `exempt` (isenta)?
2. **D-2 — Onde classificar:** default por **rubrica** + **override por entrada** (recomendado) é suficiente,
   ou quer também classificação **em massa** (reclassificar um lote)?
3. **D-3 — Entrada de atividade econômica:** RT-01 só **classifica** o que já existe, mantendo a entrada de
   venda/serviço sob a **D-09 (gestão avançada)** — recomendado — ou o release já deve abrir um fluxo
   próprio de "registrar receita de atividade econômica" fora da gestão avançada?
4. **D-4 — Default de lançamento manual de natureza desconhecida:** nascer `immune` silenciosamente
   (recomendado, com a natureza **visível** para conferência) ou **exigir** a escolha no lançamento?
5. **D-5 — RT-06 junto?** Incluir a camada pedagógica (microcopy/termos) neste incremento ou deixá-la como
   item separado logo após.

## 8. Critérios de aceite

- Entrada de contribuição nasce `immune`; nenhuma entrada fica sem classificação (backfill).
- Reclassificar persiste e **grava auditoria** (de→para, quem, quando); bloqueia em período fechado.
- Rubrica com `DefaultTaxNature` é herdada por entradas novas categorizadas.
- `tax-nature-summary` bate com a receita total do período (imune + tributável = total).
- **Testes de integração** (InMemory): default por tipo, herança de rubrica, override+auditoria, segregação
  no relatório. **Stack real do Docker** exercitando classificar → relatório segregado.
- UI: natureza visível na entrada e nas demonstrações; controle de reclassificar acessível (AAA) e com
  pedagogia (se D-5 = sim); passa pelos gates do estúdio (composição, axe AA, Ivina conclui sozinha).

## 9. Requisitos não-funcionais

- Multi-tenant (schema do tenant); sem quebra de históricos (competência/fechamento respeitados).
- Reusa motores existentes (entrada de 1ª classe, demonstrações, auditoria) — incremento, não refactor.
- Vocabulário: "imune", "tributável", "atividade econômica" são **termos de ofício** (F=5) — manter +
  explicar (RT-06), nunca traduzir para algo vago.
