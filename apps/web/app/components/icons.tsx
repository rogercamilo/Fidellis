// Ícones SVG inline, reusáveis. Regra do estúdio: NUNCA emoji na interface — usar ícones de verdade.
// Padrão: `currentColor` (herda a cor do contexto, funciona em tema claro/escuro e alto contraste),
// `aria-hidden` (o significado vem sempre do texto ao lado; o ícone nunca é o único canal).
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
    ...props,
  };
}

/** Banco — prédio com colunas. */
export function IconBank(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 9l9-5 9 5" />
      <path d="M4 9h16v2H4z" />
      <path d="M6 11v6M10 11v6M14 11v6M18 11v6" />
      <path d="M3 20h18" />
    </svg>
  );
}

/** Caixa (dinheiro físico) — cédula com moeda. */
export function IconCash(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M5 9v6M19 9v6" />
    </svg>
  );
}

/** Atenção — triângulo de alerta. */
export function IconWarning(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

/** Crítico — octógono (sinal de parada), para posição crítica. */
export function IconCritical(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8.5 2.5h7L21.5 8.5v7L15.5 21.5h-7L2.5 15.5v-7z" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

/** Seta para a direita — avançar/ir para. */
export function IconArrowRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

/** Sucesso — círculo com check, para confirmação de ação concluída. */
export function IconCheck(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </svg>
  );
}

/** Informação — círculo com "i", para notas explicativas/pedagógicas. */
export function IconInfo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  );
}

/** Fechar (X) — usado em modais e dispensáveis. */
export function IconClose(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

/** Cobrança — etiqueta de preço (gerar uma cobrança/charge). */
export function IconBilling(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 11.5 11.5 3H20a1 1 0 0 1 1 1v8.5L12.5 21a1.5 1.5 0 0 1-2.1 0l-7.3-7.3a1.5 1.5 0 0 1 0-2.2z" />
      <circle cx="16.3" cy="7.7" r="1.2" />
    </svg>
  );
}

/** Contas a receber — bandeja com seta para dentro (entra). */
export function IconReceivable(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
      <path d="M12 4v9" />
      <path d="m8 9 4 4 4-4" />
    </svg>
  );
}

/** Contas a pagar — bandeja com seta para fora (sai). */
export function IconPayable(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
      <path d="M12 13V4" />
      <path d="m8 8 4-4 4 4" />
    </svg>
  );
}

/** Tesouraria — carteira (contas e saldos). */
export function IconWallet(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="14" r="1.2" />
    </svg>
  );
}

/** Conciliação — duas setas opostas (conferir/trocar). */
export function IconReconcile(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 8h13" />
      <path d="m14 5 3 3-3 3" />
      <path d="M20 16H7" />
      <path d="m10 13-3 3 3 3" />
    </svg>
  );
}

/** Orçamento — gráfico de barras (previsto × realizado). */
export function IconBudget(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 21h18" />
      <rect x="6" y="13" width="3.2" height="6" rx="0.6" />
      <rect x="10.4" y="8" width="3.2" height="11" rx="0.6" />
      <rect x="14.8" y="15" width="3.2" height="4" rx="0.6" />
    </svg>
  );
}

/** Balancete & razão — caderno com linhas (lançamentos). */
export function IconLedger(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

/** Demonstrações — documento com barras (relatório do resultado/patrimônio). */
export function IconStatements(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 16v-3M12 16v-6M16 16v-4" />
    </svg>
  );
}

/** Doadores — duas pessoas (CRM/relacionamento). */
export function IconPeople(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5" />
      <path d="M17 13.5a5.5 5.5 0 0 1 3.5 5.1" />
    </svg>
  );
}

/** Relatórios — gráfico de pizza/rosca (dashboards). */
export function IconChartPie(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 12V3M12 12l7.8 4.5" />
    </svg>
  );
}

/** Auditoria — escudo com check (trilha e proteção de dados). */
export function IconShield(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z" />
      <path d="m9 12 2 2 4-4.5" />
    </svg>
  );
}

/** Configurações — engrenagem. */
export function IconGear(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" />
    </svg>
  );
}

/** Registrar/adicionar — mais dentro de um círculo. */
export function IconPlusCircle(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

/** Recibo — comprovante com borda serrilhada. */
export function IconReceipt(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 3h14v18l-2.3-1.4L14.3 21 12 19.6 9.7 21l-2.4-1.4L5 21z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  );
}

/** Megafone — pedir/anunciar uma contribuição. */
export function IconMegaphone(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 10v4h3l6 4V6L7 10z" />
      <path d="M16 9.2a4 4 0 0 1 0 5.6" />
      <path d="M7 14v3a2 2 0 0 0 4 0v-1" />
    </svg>
  );
}

/** Sol — tema claro. */
export function IconSun(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

/** Lua — tema escuro. */
export function IconMoon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M21 12.8A8 8 0 1 1 11.2 3a6 6 0 0 0 9.8 9.8z" />
    </svg>
  );
}

/** Brilho — assistente de IA (Mira). */
export function IconSparkle(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M18 15.5l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z" />
    </svg>
  );
}

/** Livro — manual de uso. */
export function IconBook(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
      <path d="M4 19a2 2 0 0 1 2-2h13" />
      <path d="M9 7h6" />
    </svg>
  );
}

/** Lupa — busca. */
export function IconSearch(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/** Envelope — falar com o suporte. */
export function IconMail(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 5 8-5" />
    </svg>
  );
}

/** Documento — termos/políticas. */
export function IconDocument(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <path d="M9 13h6M9 17h6" />
    </svg>
  );
}

/** Sino — notificações. */
export function IconBell(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}

/** Balança — reforma tributária / legislação. */
export function IconScale(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3v18M7 21h10" />
      <path d="M5 7h14" />
      <path d="M5 7 2 12a3 3 0 0 0 6 0L5 7zM19 7l-3 5a3 3 0 0 0 6 0l-3-5z" />
    </svg>
  );
}

/**
 * Sparkline — minigráfico de linha (90 dias de projeção). Decorativo:
 * `aria-hidden` sempre (a informação textual vive no número + frase + tabela).
 * Cor por severidade via a prop `color`. Não renderiza com < 2 pontos.
 */
export function Sparkline({
  values,
  color = 'currentColor',
  width = 140,
  height = 48,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (!values || values.length < 2) return null;
  const pad = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const stepX = (width - pad * 2) / (values.length - 1);
  const pts = values.map((v, i) => {
    const x = pad + i * stepX;
    // valor alto -> topo (y pequeno)
    const y = pad + (1 - (v - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${height - pad} L${pts[0][0].toFixed(1)},${height - pad} Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg
      className="tes-spark"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d={area} fill={color} opacity={0.12} />
      <path d={line} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={3} fill={color} />
    </svg>
  );
}
