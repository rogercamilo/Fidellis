# Padrões reproduzíveis & lições (destilado das correções do PO)

Este arquivo transforma o feedback do PO em **padrões que o time reaplica** nas próximas telas —
decisões, elementos, controles e efeitos. Não é teoria: cada item nasceu de uma correção real
(a primeira grande colheita foi a **Tesouraria**, dez/2026). Leia-o no passo **4 (Projetar)** e
no **5 (Implementar)**. Quando uma nova tela gerar uma lição, **registre-a aqui**.

## Princípio-guia das correções

O PO corrige sempre na mesma direção: **o usuário precisa ver o que está acontecendo, entender o que
o número significa, e ter certeza de que o que fez foi salvo** — com dignidade estética. Toda dúvida
("deu certo?", "é muito ou pouco?", "cadê o que cadastrei?", "o que é isso?") é atrito a eliminar.

## A. Feedback e passos de ação → modal amplo, nunca no topo

**Lição:** mensagens de resultado no topo da página passam despercebidas — a página fica na altura do
bloco e o usuário não vê o aviso. Vale para sucesso, erro e etapas de confirmação.

**Padrão a reproduzir:**
- **Passos de uma ação** (conferir → confirmar → resultado) acontecem num **modal amplo e
  centralizado**, que dá destaque e escurece o fundo.
- **Resultado (sucesso/erro)** aparece **dentro do mesmo modal** — sucesso com check verde
  (`IconCheck`, classe `.tes-done`) e os dados do que aconteceu (ex.: novos saldos); erro em alerta.
- **Validação "faltou preencher"** fica **inline, ao lado do botão** (pertence aos campos), nunca no topo.
- O **único feedback global aceitável no topo** é falha de carregamento da página inteira.
- Componente: **`components/Modal.tsx`** — reusável e acessível: `role="dialog"` + `aria-modal` +
  `aria-labelledby`, Esc e backdrop fecham, **foco preso** (Tab/Shift+Tab em laço), foco no fechar ao
  abrir e **devolvido ao gatilho** ao fechar, **scroll lock**, `prefers-reduced-motion`, e
  **renderizado por portal no `document.body`** (senão `position:fixed` ancora em ancestral com
  `transform`, ex. `.rise`, e o modal "gruda" num canto).

## B. Todo cadastro/ação dá feedback visível E mostra o que foi salvo

**Lição:** criar algo sem confirmação, ou salvar sem o item aparecer em lugar nenhum, deixa o usuário
**inseguro sobre a consistência do processo** — mesmo que tenha funcionado.

**Padrão:** após salvar, (1) confirme explicitamente ("X foi cadastrado e já está selecionado…"), e
(2) **mostre o item** no seu lugar (selecionado na lista, na tabela, no card). Se o backend ainda não
devolve o recém-criado, faça **merge defensivo no estado local** para ele aparecer — e **registre a
pendência de backend** (memória de projeto). Veja também C (bug de estado).

## C. Elemento controlado não pode ser clobberado por re-fetch

**Lição (bug real):** um `useEffect`/callback de carga que **depende do `value`** re-busca a cada
troca de seleção e **sobrescreve a lista**, derrubando itens recém-criados; o `value` cai fora das
opções e o `<select>` volta ao primeiro. Sintoma: "a mensagem diz que selecionou, mas o listbox não".

**Padrão:** a função de carga **não depende do valor selecionado**; o auto-select do primeiro item é
um **efeito separado** que só age quando nada está escolhido. Garanta que o item recém-criado esteja
na lista local (merge) para ser selecionável.

## D. Enriquecer cartões de número com contexto (propor elementos novos)

**Lição:** um número isolado não responde "é muito ou pouco? quanto posso usar?". O PO pede **mais
contexto** — é trabalho do Especialista de UX **propor elementos que não existem**.

**Padrão (exemplos que funcionaram no herói da Tesouraria):**
- **Livre × comprometido:** "Disponível para usar" = saldo − obrigações já previstas; mostra quanto
  do total realmente se pode mexer. (Dado: cruzar com contas a pagar em aberto.)
- **Composição/segurança:** "onde está o dinheiro" (% banco × % caixa físico) — leitura de liquidez.
- **Tendência em palavras:** dê o **equivalente textual** de qualquer gráfico decorativo
  (`aria-hidden`), senão leitor de tela não recebe a informação.
- Regra: contexto entra **sem poluir** — faixa enxuta, separada, abaixo do essencial (revelação
  progressiva). Cada conceito novo vem com o "?" pedagógico (`TermHint` + verbete em `terms.ts`).

## E. Links que são ação viram botão com afordância

**Lição:** a ação mais comum não pode parecer um link num box plano; e deve estar **em evidência,
perto do topo** (ex.: "Registrar dízimo/oferta" logo abaixo do alerta, não no rodapé).

**Padrão (botão-CTA):** badge circular com **ícone de verdade**, título + subtítulo de apoio, **seta
que avança no hover** (`IconArrowRight`), fundo com acento, leve elevação no hover, foco AAA visível,
`prefers-reduced-motion`. Posicione a ação principal onde o olho chega primeiro.

## F. Blocos irmãos "sempre abertos" e de mesma altura

**Lição:** o PO quer blocos de ação **sempre visíveis** (não atrás de `<details>`) e **alinhados
(mesma altura)**. Se um fica menor, **encha com informação útil** — nunca espaço vazio.

**Padrão:** grade com `align-items: stretch` + painéis `display:flex; flex-direction:column`. O
"recheio" do bloco menor deve ser **acionável/relevante** ao próprio bloco (ex.: no painel de
transferência, a lista "Saldo de cada conta, para consultar" ajuda a decidir de onde tirar).

## G. Efeitos/motion NÃO podem custar contraste

**Lição (pego pelo axe AAA):** pulsar **opacidade** derruba o contraste no frame de baixa opacidade —
pior quando um selo colorido está **aninhado** num elemento que também pulsa (opacidades multiplicam).

**Padrão para indicador crítico:**
- Pulse por **glow (`text-shadow`)** mantendo **opacidade 1** — o número continua chamando o olho
  sem perder contraste; nada aninhado é diluído.
- Se precisar pulsar opacidade (selos), use **piso alto** (ex.: 0.85) e **não aninhe** sob outro
  elemento que pulsa.
- Pulso crítico é **sempre** acompanhado de **ícone + rótulo + "o que fazer"** (nunca só cor) e
  degrada com `prefers-reduced-motion` para estado estático legível (moldura/badge fixo).

## H. Contraste é por tema — nunca cor fixa

**Lição:** rótulos/ajuda com **cor fixa** (ex.: `#3f536b`) somem no tema escuro; o token `danger`
calibrado para fundo claro reprova AA nos **números grandes** do dark (2.82:1).

**Padrão:** cores saem de **tokens que adaptam ao tema**. Rótulos no dark usam texto de alto
contraste; ajuda, muted legível. Valores críticos no dark usam um **vermelho mais claro** (ex.
`#ff6b6b`) para passar o AA de texto grande. **Rode o axe nos dois temas** (claro e escuro).

## I. Correção de domínio: não invente conceitos; confirme o vocabulário

**Lição:** o seletor sugeria "procurar/criar outra **comunidade**" — conceito que **não existe**. A
comunidade é única; as contas pertencem ao **CNPJ principal** ou a CNPJs de **casas de missão/
empreendimentos** que ela administra.

**Padrão:** quando o domínio for sensível, **não adivinhe o termo** — proponha e **confirme com o PO**
(fluxo detalhar → PO revisa → codar; ver memória de termos do ofício). Em componente **compartilhado**,
torne os textos **configuráveis por props** (defaults preservam as outras telas) em vez de reescrever
globalmente. Registre no `terms.ts` os conceitos novos com explicação clara.

## J. Processo: verificar POR IMAGEM + axe ANTES de declarar pronto

**Lição (a mais cara):** validar só por código + persona + `tsc` deixou passar defeitos **visuais**
que o PO pegou em várias rodadas. Análise de código não revela o defeito renderizado.

**Padrão inegociável:**
- Rode o **harness/screenshot a cada mudança visível** e **leia o PNG** (Designer + Ivina avaliam a
  imagem, não o código). Estenda as fixtures/estados da tela (ex.: `shoot-<tela>.mjs`).
- Rode **axe-core AAA** (`axe-<tela>.mjs`) nos **estados-chave × temas** antes de fechar; trate AA
  como obrigatório, documente o resíduo AAA-7:1 de acento como aceitável (AA + significado em texto).
- Só então declare pronto e escreva o dossiê. Atenção: **animações causam variação por timing** no
  axe — rode algumas vezes.

## K. Ação escritural ≠ execução: verbo de registro ponta a ponta + nota pedagógica

**Lição (Tesouraria, jan/2027):** a transferência entre contas é um **registro** de um movimento já feito no
banco — o Fidellis não executa nada. O verbo "Transferir" fez a Ivina sentir "frio na barriga" ("será que
vai mexer no meu banco de verdade?"), a ponto de ela não concluir sozinha. O medo mora no **momento de
apertar o botão**.

**Padrão:** quando a ação é escrituração (não execução real no mundo), use **verbo de registro** e mantenha-o
**consistente em toda a cadeia** — título do painel, botão de submit, título do modal, frase de confirmação e
mensagem de sucesso ("Registrar" / "Conferir antes de registrar" / "Confirmar registro" / "Transferência
registrada"). Adicione uma **nota pedagógica** (ícone `IconInfo` + `role="note"`) logo abaixo do título
("Isto registra um movimento que você já fez no banco. O Fidellis não movimenta a sua conta bancária.") **e
repita a garantia dentro do modal de confirmação** — é lá, na hora de confirmar, que o usuário mais treme.
Evite palavras que "trocam de trilho" no meio (ex.: "a passagem de" → prefira reusar "registrar/registro").

## L. Atalhos recorrentes (modelos salvos): preenche, não dispara

**Lição:** repetir o mesmo lançamento todo mês (escolher 2 contas + digitar valor) cansa e dá medo de errar.
A Ivina quer "repetir num toque" — **mas só confia no atalho porque ele não age sozinho**.

**Padrão:** ofereça **modelos salvos** (chips acima do form) que, ao clicar, **pré-preenchem** os campos e
levam o foco ao valor para conferir — **nunca** disparam a ação; o usuário ainda passa pela confirmação. O
chip mostra tudo por escrito (rótulo + valor + origem → destino) e tem remover (`IconClose`). Salvar o
modelo é **oferecido no modal de sucesso** (opcional), com rótulo livre. Persistência: **localStorage** (é
preferência local de quem usa — não exige backend; Degrau 1 de fluidez). Filtre modelos cujas contas ainda
existem antes de exibir.

## M. Preview "antes → depois" ao vivo protege contra erro de magnitude

**Lição:** o medo do usuário não é errar a conta, é o **tamanho do número** ("um zero a mais"). Aviso só
**depois** de confirmar chega tarde.

**Padrão:** ao preencher origem/destino/valor, exiba inline um quadro **"como as contas ficam depois"** —
`saldo atual → saldo resultante` nas duas contas, recalculado em tempo real, com `aria-live="polite"` (leitor
de tela recebe). Se um saldo resultante fica negativo, **reforce com cor E texto** (âmbar no número + o
aviso/â­mbar no modal explicando o que fazer) — nunca só cor. É a conferência "de papel" que o usuário já
fazia, agora feita pela tela.

## N. Jornada na língua do usuário > ciclo técnico do sistema

**Lição (Caixa, jan/2027):** a tela expunha o **ciclo interno** ("sessão de caixa", "abrir", "fechar",
"depositar") com 3 painéis competindo. A Ivina travava **antes de anotar qualquer coisa** ("só quero
anotar o dinheiro que tá na minha mão, por que 'abrir uma sessão'?"). O modelo mental dela é uma
**jornada**: recebi → anoto → conto/confiro → levo ao banco.

**Padrão:** reenquadre o ciclo técnico como **jornada de passos na língua do usuário, uma coisa por
vez**. Um **herói do passo atual** (registrar, ou continuar a contagem) + uma **régua de estado
visível** (`Registrada → Em contagem → Contada e conferida → Depositada`) onde o estado vem de
**número/check + rótulo** (nunca só cor; `aria-current="step"`). Ações que não são "de agora" (ex.:
depositar) viram **contextuais** (aparecem quando a etapa chega), e a exceção rara fica **recolhida**
num `<details>` — não compete com o principal. Cada passo termina dizendo **o que vem depois**
("quando terminar de contar, clique em Contar e conferir").

## O. Contador de denominação tira o "medo de errar a conta"

**Lição:** o medo do voluntário ao fechar o caixa é **errar a soma do dinheiro na mão**. Pedir só "total
conferido" joga a conta de cabeça nele.

**Padrão:** ofereça **contar por denominação** — grade `cédula/moeda → quantidade → subtotal`, com
**total somando ao vivo** (`aria-live`), para ninguém somar de cabeça. É **frontend puro** (o back
recebe só o total). Mantenha **revelável**: alternador "Já sei o total" × "Contar cédula por cédula"
(quem tem o valor não é obrigado à grade). Reaproveita a lição M (preview/total ao vivo).

## P. Controle interno sem jargão de auditoria

**Lição:** "dupla conferência", "segregação de funções", "receita de 1ª classe", "PSP" excluem o leigo
e **não podem sumir** (são controle sério). A Ivina não pode perder o controle, mas o jargão a afasta.

**Padrão:** **preserve o conceito, traduza a casca.** "Conferida por duas pessoas" + **o porquê em
linguagem de cuidado** ("uma conta e outra confere — protege quem cuida do caixa") comunica segregação
de funções sem soar a auditoria/vigilância (a Ivina se sentiu *protegida*, não vigiada). Jargão de
varejo/ERP (sessão, float, Z-report, PSP, "1ª classe") → traduzir para a língua da paróquia; termos de
ofício de verdade (dízimo/oferta/doação) → manter + explicar (F=5, ver [[fidellis-domain-terms-keep]]).
Mostre a trilha "quem contou × quem conferiu" com o dado que o back já tem (`confirmedBy`); o gesto de
autenticação do 2º responsável pode ser diferido sem perder a pedagogia.

## Q. Composição precisa de GATE próprio (não basta AAA + Ivina + QA)

**Lição (PO, Tesouraria→Caixa, jan/2027):** o mesmo defeito — **conteúdo empilhado à esquerda com faixa
morta à direita** — passou batido pelos gates de compreensão (Ivina), contraste (AAA) e função (QA),
porque **nenhum deles olha diagramação**. O PO teve de pegar à mão, duas vezes. A causa real não foi
"faltou a lição" (o padrão F existia), foi **a lição não ser uma trava verificável**.

**Padrão (processo, não CSS):**
- Composição tem **gate próprio**: o papel **Crítico de composição** (veto) + o `check-composition.mjs`
  (mede onde o conteúdo pintado *pára* por seção — reprova card full-width com form hugging-left) +
  a seção **C/L** do `preflight-checklist.md`.
- **"Pronto" é definição objetiva**, não aval do líder: axe AA limpo + `check-composition` verde +
  checklist todo ✅ + F preservada + Ivina conclui sozinha.
- **Write-back obrigatório:** defeito que escapa (inclusive pego pelo PO) vira item novo no checklist +
  lição aqui + checagem no harness, **antes** de fechar o ciclo. É assim que a skill fica mais
  assertiva a cada tela (ver seção "Aprendizado real" da `SKILL.md`).
- **Regra de ouro de layout:** bloco estreito nunca sozinho num canto → companheiro à direita (grade
  de largura cheia, ex. `7fr/5fr`) ou largura plena; blocos irmãos de mesma altura (reforça F).

## R. Demo mode valida o FRONTEND; regras de negócio se validam no BACKEND

**Lição (PO, Caixa, jan/2027):** o PO concluiu — com razão — que **o demo mode não valida o funcionamento
total da tela**. O demo é um shim do `fetch` com mocks escritos à mão; para o fluxo "funcionar" nele, a
lógica de negócio é **reescrita no mock** (estado em memória). Logo ele pode **divergir** da regra real e
dar **falsa confiança**. As regras vivem no `services/core` (.NET), não no mock.

**Padrão — separe as camadas de verificação:**
- **Demo mode + harness do estúdio** (screenshots, axe, `check-composition`, Ivina) → valida **frontend**:
  layout, composição, AAA, copy, jornada visual, fiação de telas. **Só isso.**
- **Regras de negócio / requisitos funcionais** → valide onde moram: **testes de integração do core**
  (`dotnet test services/core/tests/Fidellis.IntegrationTests` — InMemory EF, não precisa de Postgres;
  202 testes, incl. 7 do Caixa: dupla conferência, partida dobrada, discriminação com soma conferida,
  depósito caixa→banco, só-em-caixa/sem-reabrir) **e/ou a stack real** (Postgres 5433/API 5080/BFF 4000/
  web) para o clique ponta-a-ponta.
- **Antes de declarar uma tela "funcional" pronta:** confirme que o back tem (e passa) os testes da
  regra; se não tiver, é pendência de backend — registre, não finja no mock.

**Regra:** o demo "funcionando" **nunca** é evidência de regra de negócio. Quando o demo precisar simular
uma regra, deixe um comentário dizendo que é só para renderização (ver `dev-preview.ts`).

## S. Verificar INTERAÇÃO em modais/forms, não só a imagem (dois bugs sistêmicos que escaparam)

**Lição (PO, Caixa, jan/2027):** o screenshot e o axe mostram o modal *parado* e passaram, mas dois bugs
sistêmicos do componente `Modal` só aparecem **interagindo**: (1) tokens `--h-*` definidos só em `.home-v2`
sumiam no modal (portal no `body`) → bordas/fundos descartados; (2) o `useEffect` de foco dependia de
`onClose` (recriado a cada render) → **cada tecla digitada roubava o foco** do input. Ambos pegos pelo PO,
não pelos gates.

**Padrão:**
- **Teste interativo obrigatório em modal com input:** via Playwright, **digite tecla a tecla** e afirme
  que (a) o foco permanece no campo (`document.activeElement`), (b) o valor acumula, (c) o derivado
  (total/preview) recalcula. Não confie no screenshot para campos de formulário.
- **Regra de componente:** efeitos de foco/scroll-lock do modal dependem **só de `[open]`**; callbacks
  (`onClose`) entram por **ref**, nunca nas deps (senão re-rodam e roubam foco).
- **Tokens em portal:** qualquer `--h-*` usado em conteúdo de modal precisa existir no `:root` (o portal
  renderiza fora do `.home-v2`). Já corrigido no `:root`; ao criar token novo de tema, defina-o no `:root`.

## T. Recorte de domínio: uma tela = um fluxo; o que não é dele, sai (confirmar com o PO)

**Lição (PO, Caixa/Entradas, jan/2027):** ao evoluir o Caixa para "Entradas", a tentação foi absorver
**todo** tipo de entrada (inclusive lançar dízimo/oferta/doação identificados por tipo + contribuinte). O
PO cortou: *"lançamentos como dízimo, oferta ou doação devem ser feitos FORA do fluxo de caixa a que essa
tela se destina."* O Caixa é o **fluxo de caixa das coletas** (origem → contar por forma → depositar a
espécie → confirmar no banco); dízimo/oferta nascem do **membro (portal)** e doação da **Cobrança/
Recorrência**. Forçar a taxonomia dentro da contagem só inflava o atrito (matriz forma×tipo) sem servir ao
gesto real da Ivina (ela conta o que está na mão, por forma de recebimento).

**Padrão:**
- **Uma tela carrega um fluxo.** Antes de adicionar uma capacidade "parecida", pergunte se ela pertence ao
  **modelo mental daquela tela** ou a outro fluxo do produto. Na dúvida de domínio, **confirme com o PO**
  (detalhar → PO revisa → codar) — não absorva por conveniência técnica (o endpoint existir não é motivo).
- **Contagem de caixa = por FORMA de recebimento** (espécie/crédito/débito/PIX + conta destino para o que
  cai em conta), **não por tipo** (dízimo/oferta/doação). Só a espécie passa pelo depósito; cartão/PIX já
  nascem "em conta" → seguem para conciliação.
- Ao **remover** uma capacidade de uma tela, garanta que ela **tem casa** em outro fluxo (ou registre a
  lacuna como pendência) — remover ≠ perder do produto.

## U. Gráfico Recharts decorativo = aria-hidden + rootTabIndex=-1 + equivalente textual

**Lição (passe Demonstrações→Relatórios, jan/2027):** um `PieChart` do Recharts reprovou o axe por
`svg-img-alt` (os `Cell` viram `path[role=img]` com `name` sem alt). Envolver em `aria-hidden` resolveu o
`svg-img-alt` mas criou `aria-hidden-focus` (o Recharts adiciona um `<g tabindex="0">` focável dentro).

**Padrão (lição D estendida):**
- Gráfico de BI é **decorativo**: o dado acessível vem de um **equivalente textual** (`<ul className="sr-only">`
  com série→valor, ou a própria tabela ao lado), nunca do SVG.
- Marque o container do chart `aria-hidden="true"` **e** tire a focabilidade interna: no Recharts, passe
  **`rootTabIndex={-1}`** ao `<Pie>`/série (remove o `<g tabindex=0>`). Sem isso, `aria-hidden-focus` reprova.
- Verifique com axe nos 2 temas (o gate não "sente" o chart parado — é preciso rodar).

## V. Composição de PROSA: marcador posicionado + texto fluindo; par vira painel full-width

**Lição (RT-06, explicador da reforma, jan/2027):** `check-composition` reprovou painéis de **prosa** com
DEAD-SPACE 51% mesmo renderizando bem. Causas: (1) `li { display:flex }` faz `strong`/`TermHint`/texto
virarem **flex-items** lado a lado — o texto não flui e o elemento mais à direita para no meio; (2) prosa
curta num painel de **meia-largura** não alcança a borda (o cheque mede o elemento folha mais à direita,
não o texto corrido).

**Padrão:**
- Item de lista de prosa = **marcador posicionado** (`li { position:relative; padding-left }` + ícone/dot
  `position:absolute; left:0`), nunca `display:flex` no `li` — assim o texto **flui e preenche** a largura.
- Par conceitual ("o que muda × não muda") curto → **um painel de largura cheia com grade interna 2-col**,
  não dois painéis de meia-largura (o lado direito alcança a borda; e o design fica melhor).

## Componentes/efeitos reusáveis já disponíveis (reaproveite)

- `components/Modal.tsx` — modal acessível por portal (A).
- `components/icons.tsx` — SVGs inline (stroke 1.8, 24×24, `currentColor`, `aria-hidden`). Base:
  `IconBank/IconCash/IconWarning/IconCritical/IconCheck/IconInfo/IconClose/IconArrowRight/Sparkline`.
  Conjunto do launchpad/módulos (jan/2027, passe da home — antes eram glifos/emoji "placeholder"):
  `IconBilling`(cobrança)·`IconReceivable`·`IconPayable`·`IconWallet`(tesouraria)·`IconReconcile`·
  `IconBudget`·`IconLedger`·`IconStatements`·`IconPeople`·`IconChartPie`·`IconShield`·`IconGear`·
  `IconPlusCircle`·`IconReceipt`·`IconMegaphone`. **Nunca emoji/glifo como ícone** — reusar estes.
- `components/TermHint.tsx` + `lib/terms.ts` — pedagogia (o "?" acessível + glossário).
- Padrão de feedback: validação inline + resultado em modal (`.tes-done`, `IconCheck`).
- Efeito de alerta crítico: glow + ícone + rótulo + `role=alert` + reduced-motion.
- Harness: `shoot-<tela>.mjs` (estados/temas/fluxos) e `axe-<tela>.mjs` (AAA).
