# A linguagem própria do Fidellis — princípios + estado atual

Alimenta Designer visual e Engenheiro de front. A diretriz-mestra vive na memória do projeto
`fidellis-design-language-vision`; quando houver um ADR de design escrito, ele é a fonte canônica e
este arquivo aponta para ele.

## A fusão (o que estamos construindo)

Riqueza de ERP + clareza Apple, como **veículo de inclusão** do terceiro setor não-técnico. Nem o
Fiori denso (exclui a Ivina) nem o Apple raso (esconde a riqueza contábil que é o valor). Uma
linguagem **própria**, destilada do público e da missão.

### Os quatro princípios (detalhe)

1. **Riqueza por revelação progressiva.** Toda tela mostra primeiro o essencial, com respiro e
   hierarquia. A profundidade (lançamentos, rateios, demonstrações, auditoria) está acessível por
   expansão/drill-down/âncoras — nunca despejada de uma vez. Pense "deference" da Apple sobre o
   conteúdo denso do ERP.
2. **Pedagogia embutida (linguagem de comunicação).** O produto ensina enquanto é usado. Todo termo
   técnico-financeiro aparece com explicação em linguagem clara (subtítulo, tooltip conceitual,
   glossário vivo). Empty states ensinam o próximo passo. Nunca "DRE" sozinho; sempre "DRE — o resumo
   do que entrou e saiu". Ensinar sem infantilizar.
3. **Dignidade como estética → AAA.** Limpo, bonito, simples, moderno. Acessibilidade AAA é parte do
   acabamento (contraste, foco, teclado, leitor de tela) — mensagem de que esse público merece o
   melhor. Ver `tooling.md`.
4. **Jornada por papel e maturidade.** Novato e conselheiro veem profundidades diferentes do mesmo
   produto; a jornada cresce com a confiança do usuário.

## Estado atual do front (ponto de partida do retrofit)

- **Stack:** Next.js 14.2 / React 18, CSS puro com tokens em `apps/web/app/globals.css` `:root`.
  Sem biblioteca de componentes headless, sem pipeline de design tokens, sem a11y sistematizada.
- **Linguagem atual = SAP Fiori "Horizon"** (decisão anterior, PR #64): shell bar + side nav +
  launchpad de tiles; floorplans List Report / Object Page em `components/Fiori.tsx`
  (`PageHeader`, `FilterBar`, `ListCard`, `ObjectHeader`, `Fact`, `AnchorBar`, `ObjectSection`,
  `StatusBadge`, `GuidedTour`). Tipografia Inter + IBM Plex Mono.
- **Tokens-chave:** `--color-bg #f5f6f7`, superfícies brancas, primária `--color-primary #0070f2`,
  texto `#1d2d3e`, bordas `#d9d9d9`, status (success `#30914c` / danger `#d20a0a` / warning
  `#e76500` / info `#0057d2`). Há aliases legados para compatibilidade.
- **Telas** (sob `apps/web/app/dashboard/`): auditoria, caixa, campanhas, cobranca, conciliacao,
  configuracoes, contabilidade, demonstracoes, doadores, equipe, faturamento, fechamento, orcamento,
  pagar, projetos, receber, recibos, recorrencia, relatorios, tesouraria. Públicas: doar, portal,
  transparencia, recibo, campanha, login, signup, convite.

## Como o retrofit trata a herança Fiori

O Fiori atual é o **ponto de partida da riqueza**, não o destino. O retrofit reinterpreta esses
floorplans sob os quatro princípios: mantém a capacidade de mostrar dados densos, mas reorganiza por
revelação progressiva, injeta a pedagogia na comunicação, eleva a AAA e adapta a jornada ao papel.
A fundação a construir (quando aprovada): tokens semânticos → primitives acessíveis (headless) →
componentes → jornadas; avaliar upgrade Next 15 / React 19.

## Telas-vitrine recomendadas para o piloto

- **Dashboard** (`/dashboard`) — primeiro contato, mais olhos, mostra a tese de cara.
- **Portal do membro** (`/portal/[tenant]`) — onde a Ivina (ou o membro) mais sente a inclusão.
