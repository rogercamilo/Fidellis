# RT-06 — Pedagogia da Reforma Tributária

> **Status:** 📝 **detalhar** (requisitos para revisão do PO) · 2027-01.
> **Fluxo:** detalhar → **PO revisa/ajusta** → só então codar (FE) → gates do estúdio.
> **Origem:** roadmap de conformidade da reforma (vault `Conformidade & Legislação/Roadmap de
> conformidade — reforma tributária (DTs)`), item **RT-06** — prioridade **Baixa**, gatilho **Contínuo**.
> **Relação:** camada de comunicação do release; apoia [RT-01](rt01-classificacao-imune-tributavel.md)
> (imune×tributável) e prepara [RT-02] (custo não-creditável, congelado). Alinha à tese de inclusão
> ([[fidellis-design-language-vision]]) e à regra de termos de ofício ([[fidellis-domain-terms-keep]]).
> **Já entregue (com o RT-01):** termos `imune`/`tributável` em `terms.ts` + `TermHint`; nota pedagógica
> no card "Receita por natureza tributária" das Demonstrações. Este doc cobre a camada pedagógica completa.

---

## 1. Problema

A reforma (IBS/CBS, EC 132/2023 + LC 214/2025) gera **medo e confusão** no público-alvo (voluntário não
técnico, a Ivina): "vou ter que pagar imposto sobre o dízimo?". A resposta é **não** — a imunidade dos
templos permanece. O Fidellis precisa **ensinar isso com clareza e tom de cuidado**, transformando jargão
fiscal (imune, tributável, IBS/CBS, atividade econômica) em entendimento, sem infantilizar e sem esconder
o termo de ofício. É a "linguagem de comunicação" do produto aplicada à reforma.

## 2. Mensagem canônica (fonte única de verdade)

> **Sua comunidade continua imune no que recebe.** Dízimo, oferta, doação e coleta **não** têm imposto da
> reforma (IBS/CBS). O que muda é o **custo do que você compra** (as aquisições encarecem) e, se houver,
> a receita de **atividade econômica** (venda, serviço, aluguel) — essa, sim, é tributável.

Toda microcopy da reforma **deriva** desta mensagem (consistência). Variações curtas são permitidas, o
sentido não muda.

## 3. Princípios (como o Fidellis fala da reforma)

- **RN-01 — Termo de ofício (F=5) mantido + explicado**, nunca traduzido/removido: `imune`, `tributável`,
  `IBS/CBS`, `atividade econômica`, `imunidade`, `custo não-creditável` (este último já prepara o RT-02).
- **RN-02 — Tom de cuidado, não de alarme:** tranquiliza primeiro ("você segue imune"), depois explica o
  que muda. Sem linguagem de medo/multa.
- **RN-03 — No ponto onde a dúvida nasce:** a explicação vem **onde o conceito aparece** (card de
  segregação, classificação de entrada, futura tela de despesas), a um gesto (`TermHint`) — não só num
  manual distante.
- **RN-04 — Honestidade sobre prazos e incerteza:** onde citar datas (2026 teste → 2027 → 2033 pleno),
  deixar claro o que **já vale** e o que **ainda depende de regulamentação** (PLPs) — sem prometer o que
  não está definido (RT-02/RT-04 congelados).

## 4. Requisitos funcionais

| ID | Requisito |
|----|-----------|
| **RF-RT-06-01** | **Glossário** (`lib/terms.ts` + `TermHint`) cobre os termos da reforma: `imune`, `tributável` (✅ feitos), + **`atividadeEconomica`**, **`ibsCbs`**. (`custoNaoCreditavel` entra com o RT-02.) |
| **RF-RT-06-02** | **Explicador dedicado "Entenda a Reforma Tributária"** — um artigo/seção acessível pela **Ajuda** (e linkado do card RT-01): a mensagem canônica (§2) + "o que muda × o que não muda" + linha do tempo dos prazos, em linguagem clara. |
| **RF-RT-06-03** | **Microcopy contextual** reusa a mensagem canônica nos pontos de contato: card de segregação nas Demonstrações (✅ feito) + link "entenda" para o explicador; pontos futuros (despesas/aquisições) entram com o RT-02. |
| **RF-RT-06-04** | **Descoberta:** link/entrada para o explicador a partir da Ajuda (shell) e do card RT-01 — o usuário acha a explicação sem procurar. |
| **RF-RT-06-05** | **Consistência:** todos os textos da reforma derivam da mensagem canônica; nenhum diverge do sentido "imune no que recebe; muda o custo/atividade econômica". |

## 5. Impacto técnico

- **Sem backend, sem modelo de dados.** Camada 100% de frontend/conteúdo.
- `apps/web/app/lib/terms.ts` (+ verbetes) · `components/TermHint.tsx` (reuso) · novo conteúdo do
  explicador (página em `/ajuda/...` **ou** painel/modal — ver decisão D-2) · link na `UtilityCluster`
  (Ajuda) e no card RT-01.
- Passa pelos **gates do estúdio**: axe AA nos 2 temas, check-composition, **X1 sem emoji** (atenção: a
  Ajuda atual usa emojis ✨📖🔍 — se o explicador entrar por lá, trocar por SVG no mesmo passe), Ivina
  entende sozinha.

## 6. Decisões pendentes (para o PO)

1. **D-1 — Escopo agora:** entregar **glossário (2 termos) + explicador dedicado + links** (recomendado),
   deixando a microcopy de **despesas/aquisições** para quando o **RT-02** sair do congelamento?
2. **D-2 — Onde mora o explicador:** (a) **artigo na Ajuda/Manual** (`/ajuda/...`, recomendado — já existe
   "Manual de uso"), (b) **painel/modal** aberto por um botão "Entenda a reforma", ou (c) só `TermHint`
   longo (sem página dedicada)?
3. **D-3 — Linha do tempo de prazos:** incluir um mini-cronograma (2026 teste → 2027 CBS → 2033 pleno) no
   explicador, deixando explícito o que **ainda depende das PLPs** — ou manter o explicador atemporal
   (só "o que muda × não muda") para não envelhecer?
4. **D-4 — Tom/assinatura:** reforçar que "a contabilidade formal é do contador; o Fidellis te ajuda a
   entender e a separar" (reforça a não-substituição do contador) — sim/não.

## 7. Critérios de aceite

- `atividadeEconomica` e `ibsCbs` no glossário, explicados em linguagem clara; `TermHint` funcionando.
- Explicador acessível pela Ajuda **e** pelo card RT-01; texto deriva da mensagem canônica (§2).
- Nenhuma microcopy da reforma contradiz "imune no que recebe".
- **Ivina (teste do estúdio):** lê o explicador e conclui, com as próprias palavras, que "a comunidade
  segue imune no que recebe e o que muda é o custo do que compra" — **sem ajuda**.
- **Gates:** axe AA 100% nos 2 temas · check-composition PASS · **zero emoji** · sem regressão.

## 8. Requisitos não-funcionais

- Conteúdo em PT-BR claro, tom de cuidado; termos de ofício preservados + explicados.
- Reuso dos componentes existentes (`TermHint`, página de Ajuda) — incremento leve, não nova infra.
- Atemporal onde possível (RN-04): evitar afirmar como "fato" o que depende das PLPs (RT-02/RT-04).
