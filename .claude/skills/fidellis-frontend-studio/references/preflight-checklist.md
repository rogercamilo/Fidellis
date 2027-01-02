# Checklist pré-entrega (GATE vinculante — não é conselho)

Este arquivo é o **portão** que toda tela precisa atravessar antes de "pronto". Cada item é **pass/fail
com evidência obrigatória** — não um lembrete. É a **memória institucional que APRENDE**: cresce a cada
ciclo (ver o loop de aprendizado na `SKILL.md`). Um defeito que já aconteceu uma vez vira um item aqui e
**nunca mais pode reaparecer sem falhar o gate**.

## Como usar (obrigatório)

- **Passo 4 (Projetar):** leia este checklist ANTES de desenhar. A proposta precisa satisfazer cada item
  **por construção** — não "vamos ver depois".
- **Passo 6 (Verificar):** rode o checklist inteiro contra a **tela renderizada** (imagem desktop+mobile,
  2 temas) + os relatórios automáticos (axe, `check-composition`). Marque cada item com **✅ + evidência**
  (qual screenshot / qual número) ou **❌ + o conserto**. O **Crítico de composição** assina embaixo.
- **"Pronto" é proibido com qualquer ❌.** O ciclo não fecha; volta ao passo 5.
- **Write-back (passo 7):** todo defeito novo — pego pelo Crítico, pelo cheque geométrico OU pelo PO —
  vira um **novo item aqui** + lição em `patterns-and-lessons.md`, ANTES de encerrar. Se o PO pegou algo,
  é porque um gate faltou: crie o gate.

Legenda da fonte: cada item cita a lição de origem (`patterns-and-lessons.md`) ou o evento que o criou.

---

## C. Composição visual  — o gate que faltava (origem: PO, Tesouraria→Caixa, jan/2027)

> Causa-raiz histórica: os papéis existentes auditam compreensão (Ivina), contraste (AAA) e função (QA).
> **Ninguém auditava diagramação.** Resultado: telas empilhadas à esquerda com faixa morta à direita
> reapareceram (Tesouraria e de novo no Caixa). Estes itens são de responsabilidade do **Crítico de
> composição** + `check-composition.mjs`.

- [ ] **C1 — Sem faixa morta.** O conteúdo preenche a largura útil. **FALHA** se sobrar uma coluna vazia
  > ~22% da largura enquanto o conteúdo fica empilhado de um lado. *Evidência:* `check-composition` (gap
  direito ≤ 22%) **e** o screenshot desktop.
- [ ] **C2 — Formulário/bloco estreito nunca sozinho num canto.** Bloco com largura < ~65% da área útil
  precisa de **companheiro à direita** (grade de largura cheia, ex.: Tesouraria `7fr/5fr`) OU ganhar
  largura plena. Recheio do companheiro é **útil** (resumo, "como funciona", referência), nunca vazio.
  (Padrão F.) *Evidência:* screenshot.
- [ ] **C3 — Blocos irmãos de mesma altura** (`align-items: stretch`); o menor enche com info útil, não
  com espaço. (Padrão F.) *Evidência:* screenshot.
- [ ] **C4 — Equilíbrio e hierarquia.** Nada "jogado no topo-esquerdo". A ação/ō herói principal está onde
  o olho chega primeiro; margens e respiro equilibrados nos dois lados. *Evidência:* screenshot desktop.
- [ ] **C5 — Responsivo real.** Em ≥1024px usa o espaço (grade multi-coluna quando fizer sentido); em
  mobile colapsa para 1 coluna sem quebrar. *Evidência:* screenshots desktop **e** mobile.

## L. Layout & largura (mecânico)

- [ ] **L1 — `check-composition.mjs` verde** em todos os estados-chave × 2 temas. Qualquer `DEAD-SPACE` ou
  `LEFT-COLUMN` reportado é ❌ até justificar (ex.: modal estreito proposital).

## V. Feedback & estado (origem: padrões A, B, C)

- [ ] **V1 — Resultado de ação em modal amplo** (sucesso com `IconCheck`/`.tes-done`, erro em alerta);
  validação "faltou preencher" inline ao lado do botão; topo só para falha de carregamento global.
- [ ] **V2 — Todo cadastro confirma E mostra o item** salvo no seu lugar (merge defensivo se o back não
  devolver). Sem "salvei mas sumiu".
- [ ] **V3 — Elemento controlado não é clobberado** por re-fetch (load não depende do `value`).

## P. Pedagogia & vocabulário (origem: padrões I, K, P + UX Writer)

- [ ] **P1 — Zero jargão acidental** (PSP, "1ª classe", "sessão", status em inglês, "aplicativos" do SAP).
- [ ] **P2 — Termo de ofício (F=5) mantido + explicado** via `TermHint`/`terms.ts` (DRE, DFC, DMPL,
  razão, conciliação, dízimo/oferta/doação). Nunca traduzir/remover.
- [ ] **P3 — Ação escritural usa verbo de registro consistente** em toda a cadeia (título→botão→modal→
  sucesso) + nota "não executa no mundo real" repetida na confirmação, quando aplicável.
- [ ] **P4 — Cada passo diz o que vem depois** (empty states e sucessos ensinam o próximo movimento).

## A. Acessibilidade AAA (origem: Auditor AAA + padrões G, H)

- [ ] **A1 — axe AA 100% limpo nos 2 temas** (claro/escuro). Só resíduo `color-contrast-enhanced` (7:1)
  de acento é aceitável, e sempre com significado em texto.
- [ ] **A2 — Motion sem custo de contraste** (glow/`text-shadow`, não opacidade) e sempre com
  `prefers-reduced-motion` degradando para estado estático legível.
- [ ] **A3 — Significado nunca só na cor** (pulso crítico = ícone + rótulo + "o que fazer"; estado/etapa
  = marca + texto).
- [ ] **A4 — Alvos ≥ 44px**, foco visível, navegação por teclado, semântica (`role`, `aria-*`, `scope`).
  **Todo controle de formulário tem nome acessível** — `<select>`/`<input>` sem `<label htmlFor>` visível
  recebem `aria-label` (axe `select-name`/`label`; rótulo "Pagar de:" num `<span>` ao lado NÃO conta).
  (Origem: sweep telas internas, jan/2027 — configuracoes/pagar.)
- [ ] **A5 — Gráfico (Recharts) acessível:** chart de BI é decorativo → `aria-hidden` no container +
  `rootTabIndex={-1}` na série + **equivalente textual** `sr-only` (série→valor). Evita `svg-img-alt` e
  `aria-hidden-focus`. (Origem: passe Relatórios, jan/2027 — padrão U.)

## J. Jornada & riqueza (origem: padrão N + matriz F×A)

- [ ] **J1 — Uma coisa por vez**; o ciclo técnico vira jornada na língua do usuário (sem N painéis
  competindo). Régua de estado visível quando há ciclo.
- [ ] **J2 — Matriz F×A re-medida** na tela renderizada: nenhuma capacidade de F alto perdida (regressão
  do QA) e A residual baixo (Ivina conclui sozinha).

## B. Funcional & regras de negócio (origem: PO, Caixa, jan/2027 — o demo dá falsa confiança)

> O demo mode valida **só o frontend**. Regra de negócio se prova onde mora. Nunca declare uma tela
> "funcional pronta" com base no demo "funcionando".

- [ ] **B1 — Fiação UI↔API conferida:** cada ação chama o endpoint certo com o payload certo (ler o
  código da tela × `lib/api.ts`). *Evidência:* mapeamento ação→endpoint no dossiê.
- [ ] **B2 — Regras de negócio VERDES no backend (gate rápido):** `dotnet test services/core/tests/Fidellis.IntegrationTests`
  cobre as regras da tela e passa (InMemory EF, sem infra). *Evidência:* saída do `dotnet test`. Se a
  regra não tiver teste/implementação no core, é **pendência de backend** — registrar, não simular no mock.
- [ ] **B3 — Validado na STACK REAL do Docker (leito de validação, espelha produção):** subir
  Postgres 5433 + API 5080 + BFF 4000 e exercitar o fluxo da tela contra ela (via UI ou chamadas ao
  BFF com token real). Prova o que o InMemory e o demo NÃO provam: infra, migrações, schema
  multi-tenant, auth, wiring API+BFF, persistência e as regras **ao vivo**. *Evidência:* HTTP/corpo das
  ações + estado no Postgres. Ver recipe em `references/tooling.md`.
- [ ] **B4 — Renderização defensiva:** arrays internos da API normalizados (`?? []`) antes de `.map`/
  `.length`/`.filter` (a API pode devolver `undefined`).
- [ ] **B5 — Interação em modal/form testada (não só screenshot):** em modal com input, digitar
  **tecla a tecla** (Playwright) mantém o foco no campo, acumula o valor e recalcula o derivado; tokens
  `--h-*` resolvem no portal. Ver padrão S (dois bugs sistêmicos de `Modal` escaparam do screenshot/axe).
- [ ] **B6 — Ações de mutação EXECUTADAS por clique no demo (não só renderizadas):** toda ação nova
  (excluir/confirmar/salvar) é **clicada de ponta a ponta** no demo mode, afirmando que não sobra
  `.error-text` nem erro no console. Em especial **respostas 204/no-content** no mock usam
  `new Response(null, { status: 204 })` — **nunca** `Response('', …)` (corpo vazio em 204 lança
  "Response with null body status cannot have body"). Origem: PO pegou o erro ao clicar Excluir (jan/2027).

## X. Higiene

- [ ] **X1 — Nenhum emoji** na UI (só ícones SVG `aria-hidden` + texto).
- [ ] **X2 — Verificado POR IMAGEM + axe** antes de declarar pronto (nunca só por código/tsc).

---

## Histórico de aprendizado (o que cada ciclo ACRESCENTOU aqui)

- **2027-01 — Caixa (ajustes pós-aprovação):** criado **B6** — ações de mutação (excluir/confirmar) têm
  de ser **clicadas no demo**, não só vistas em screenshot. Gatilho: o PO clicou Excluir e recebeu
  "Response with null body status cannot have body" (mock construía `Response('', {status:204})`). Os gates
  (axe/screenshot/check-composition) veem a tela parada; só o **clique** exercita o fetch do mock. Reforça
  o padrão S (interação > imagem) para o caso de resposta no-content.
- **2027-01 — Tesouraria/Caixa:** criada a seção **C (composição)** + **L (cheque mecânico)** + o papel
  **Crítico de composição**. Gatilho: o PO pegou, duas vezes, faixa morta à direita com tudo à esquerda —
  defeito que os gates antigos (AAA/Ivina/QA) eram cegos para ver. Lição: compreensão, contraste e função
  passando **não** garantem boa diagramação; composição precisa de gate próprio e de cheque por máquina.
