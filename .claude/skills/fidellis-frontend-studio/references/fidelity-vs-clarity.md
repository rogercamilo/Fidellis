# Medir antes de simplificar — fidelidade × atrito

Este é o método que impede o estúdio de **matar a riqueza do Fidellis em nome da clareza**. A decisão
de "quanto simplificar" nunca é no olho: é medida, por elemento, e sempre prefere o degrau mais
conservador que resolve o atrito sem baixar a fidelidade. O objetivo é **suavizar gradativamente**,
não amputar.

## Por que isso existe

A riqueza de ERP (lançamentos discriminados, rateios, demonstrações, governança, recorrência
configurável, formas de pagamento) é o VALOR do produto — foi o que custou caro construir e o que
diferencia o Fidellis do "qualquer coisa serve". Uma simplificação radical entrega uma tela bonita
que **não faz o trabalho**. Mas manter tudo denso exclui a Ivina. A saída é dosar: medir o que é
essencial preservar e o que está doendo, e escolher a menor intervenção que resolve.

## Os dois eixos (pontue 1 a 5, registre a nota)

### Fidelidade exigida (F) — quanto do âmago se perde se você mexer
Suba a nota quando:
- O elemento é **crítico para concluir a tarefa** (sem ele a pessoa não doa, não presta contas).
- Há **exigência contábil/legal/de governança** por trás (recibo, taxonomia dízimo/oferta, alçada).
- Simplificar é **irreversível em capacidade**: tirar o campo tira o poder de decidir (ex.: escolher o
  dia da cobrança, discriminar o caixa, escolher a unidade).
- **Muitos papéis** dependem dela, ou é a base de outra função.

F alto = a capacidade PRECISA sobreviver ao retrofit. F baixo = é acessório, pode ceder.

### Atrito atual (A) — quanto custa à Ivina hoje
Suba a nota quando:
- Há **jargão não explicado** ("recorrente", "linha digitável", status em inglês).
- Há **densidade/excesso** na mesma tela (muitos campos/opções competindo).
- Exige **passos ou precisão difíceis no celular** (selecionar texto minúsculo, campo livre arriscado).
- O parecer da Ivina mostra **insegurança ou abandono** ("eu chamaria minha sobrinha").

## A escada de intervenção (gradiente — escolha o degrau mais baixo que resolve)

| Degrau | Intervenção | Quando | Fidelidade |
|---|---|---|---|
| 0 | Deixar como está | F alto, A baixo | intacta |
| 1 | Preservar + **explicar** (microcopy/tooltip/rótulo) | A vem de *jargão* | intacta |
| 2 | Preservar + **revelar progressivamente** (expandir/drill-down/avançado) | A vem de *densidade* | intacta |
| 3 | **Reorganizar/reordenar** (hierarquia, agrupamento, ordem) | disposição ruim | intacta |
| 4 | **Suavizar a interação** (padrão de UI mais simples, mesma capacidade) | interação arriscada/pesada | intacta |
| 5 | **Default inteligente + poder opcional** (decide por padrão, controle sob demanda) | A alto, mas poder ainda necessário p/ alguns | preservada atrás de default |
| 6 | **Remover/diferir** | **só** F baixo E A alto | cede de propósito |

**Regra do caso difícil (F alto + A alto):** nunca pule para o degrau 6. Combine 1 → 2 → 5. É
exatamente aí que a riqueza de ERP e a clareza Apple coexistem.

## Exemplos trabalhados (portal do membro)

| Elemento | F | A | Degrau escolhido | Por quê |
|---|---|---|---|---|
| **Código PIX / linha do boleto** | 5 | 5 | **1 + 4** (explicar como pagar + botão "Copiar" e texto maior) | É o passo que conclui a doação (F máx). Não dá para remover nem esconder; o atrito é a interação (copiar à mão). Suaviza a interação, preserva 100% da função. |
| **Dia da cobrança recorrente** | 4 | 4 | **1 + 3** (rótulo "Dia do mês" + apoio + reordenar junto da frequência) | A capacidade de escolher o dia é real e desejada (F alto). O atrito é "dia de quê?" (jargão/contexto). Explica e reorganiza — **não** remove o campo nem fixa um dia escondendo a escolha. |
| **Frequência mensal/pontual** | 4 | 3 | **1** ("Todo mês" / "Só desta vez" + apoio) | A escolha importa (dízimo recorrente é o valor). Troca só o vocabulário; mantém as duas opções. |
| **Status paid/pending** | 2 | 5 | **1** (mapa de rótulos → "Pago"/"Aguardando pagamento") | Fidelidade baixa (é só exibição do dado); atrito altíssimo (inglês cru). Traduzir resolve sem tocar no dado. |
| **Seletor de Unidade (quando só há 1)** | 2 | 2 | **5** (default a única unidade, oculta o seletor; reaparece se houver várias) | Poder necessário só para multi-unidade; para a maioria é ruído. Default inteligente. |
| **Tabela de histórico completa** | 3 | 2 | **2/3** (mostrar o essencial, detalhe sob toque) | Dado útil, mas não tudo de uma vez. |

Repare: **nenhum** elemento de F alto foi para o degrau 6. A tela fica mais clara **mantendo toda a
capacidade** — que é a prova de que a tese funcionou.

## Re-medir o delta (passo 6 / verificação)

- **F preservada?** → regressão funcional do QA: toda capacidade que existia antes continua possível?
  Qualquer função perdida num elemento de F≥4 é uma falha do retrofit, não um sucesso de simplificação.
- **A caiu?** → parecer da Ivina depois + **ela conseguiu concluir a tarefa sozinha?** (métrica dura:
  concluiu / concluiu com hesitação / não concluiu). Compare com o A estimado antes.
- Reporte o delta na tabela do dossiê. Se A continua alto num elemento, suba um degrau — não desça
  para remover.

## Sinais de alerta (o time deve recusar)

- "Vamos tirar esse campo para simplificar" sobre um elemento de F≥4 → proibido; use degraus 1/2/5.
- Clareza comprada com perda de capacidade silenciosa (o usuário deixa de poder fazer algo e nem sabe).
- Simplificação que **esconde** uma obrigação contábil/legal em vez de explicá-la.
