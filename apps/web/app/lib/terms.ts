// Glossário pedagógico embutido — termos do ofício contábil MANTIDOS, explicados em linguagem
// clara (público não-técnico que quer aprender). Fonte única reutilizável em todo o Finance.
export const TERMS = {
  dre: { label: 'DRE (Demonstração do Resultado)', hint: 'Mostra tudo que entrou e tudo que saiu no ano, para revelar se sobrou ou faltou dinheiro.' },
  balanco: { label: 'Balanço Patrimonial', hint: 'Uma foto do que a comunidade tem, do que deve e do que é seu num dia específico.' },
  dfc: { label: 'DFC (Fluxo de Caixa)', hint: 'Acompanha o dinheiro de verdade entrando e saindo do caixa ao longo do ano.' },
  dmpl: { label: 'DMPL (Mutações do PL)', hint: 'Mostra como o patrimônio da comunidade cresceu ou diminuiu do começo ao fim do ano.' },
  itg2002: { label: 'ITG 2002', hint: 'A norma contábil oficial para entidades sem fins lucrativos; segui-la deixa suas contas corretas e aceitas.' },
  ativo: { label: 'Ativo', hint: 'Tudo que a comunidade tem e pode usar: dinheiro no banco, no caixa e bens.' },
  passivo: { label: 'Passivo', hint: 'Tudo que a comunidade deve a outros: contas a pagar, salários, fornecedores.' },
  pl: { label: 'Patrimônio Líquido', hint: 'O que sobra e realmente pertence à comunidade depois de descontar tudo que ela deve.' },
  superavit: { label: 'Superávit', hint: 'Sobrou dinheiro no período: entrou mais do que saiu.' },
  deficit: { label: 'Déficit', hint: 'Faltou dinheiro no período: saiu mais do que entrou.' },
  livres: { label: 'Recursos livres', hint: 'Dinheiro que pode ser usado em qualquer necessidade, sem destino obrigatório.' },
  restritos: { label: 'Recursos restritos', hint: 'Dinheiro que só pode ser gasto no que o doador ou a campanha determinou.' },
  snapshot: { label: 'Snapshot', hint: 'Uma cópia congelada das contas de um ano, que fica guardada sem poder mais ser mudada.' },
  hash: { label: 'Código de verificação (hash)', hint: 'Um código único que funciona como lacre: se algo mudar no documento, o código muda e denuncia.' },
  razao: { label: 'Razão', hint: 'Lista todos os lançamentos conta por conta, mostrando a história completa de cada uma.' },
  balancete: { label: 'Balancete', hint: 'Resumo com o saldo de todas as contas numa data, para conferir se tudo fecha.' },
  caixaFinal: { label: 'Caixa final', hint: 'Quanto sobrou de dinheiro em caixa no fim do ano.' },
  saldoConsolidado: { label: 'Saldo consolidado', hint: 'O dinheiro de todas as contas e caixas somado num número só, para você ver o total sem precisar abrir conta por conta.' },
  saldoProjetado: { label: 'Saldo projetado', hint: 'Uma estimativa de quanto dinheiro você terá numa data futura, somando o que já tem com o que deve entrar e tirar o que deve sair.' },
  comprometido: { label: 'Valor comprometido', hint: 'A parte do saldo que já tem destino certo: contas a pagar em aberto ou aprovadas que ainda vão sair.' },
  disponivelLivre: { label: 'Disponível para usar', hint: 'O que sobra do saldo depois de reservar as contas a pagar já previstas — o dinheiro que você pode movimentar sem deixar um pagamento a descoberto.' },
  conferenciaDois: { label: 'Conferida por duas pessoas', hint: 'Uma pessoa conta o dinheiro e outra confere. Isso dá transparência e protege quem cuida do caixa — ninguém fica sozinho com a responsabilidade.' },
  conciliacao: { label: 'Conciliação', hint: 'Conferir o que você registrou com o extrato do banco, para ter certeza de que o dinheiro realmente caiu na conta.' },
  imune: { label: 'Receita imune', hint: 'O que a comunidade recebe como contribuição (dízimo, oferta, doação, coleta) é imune — a reforma tributária não cobra imposto sobre isso.' },
  tributavel: { label: 'Receita tributável', hint: 'Receita de atividade econômica (venda, serviço, ingresso, aluguel). A imunidade não alcança esse tipo de receita — ela entra no regime geral (IBS/CBS).' },
  atividadeEconomica: { label: 'Atividade econômica', hint: 'Quando a comunidade vende produtos, presta serviços ou aluga algo — há contrapartida, diferente da contribuição. Essa receita é tributável; a contribuição (dízimo/oferta/doação) não.' },
  ibsCbs: { label: 'IBS / CBS', hint: 'Os novos impostos da reforma sobre o consumo: IBS (estados/municípios) e CBS (federal), que substituem ICMS, ISS, PIS e Cofins. Não incidem sobre a contribuição imune da comunidade.' },
} as const;

export type TermKey = keyof typeof TERMS;
