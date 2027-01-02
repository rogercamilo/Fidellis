'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { GuidedTour } from '../components/Fiori';
import {
  IconBilling, IconBudget, IconChartPie, IconGear, IconLedger, IconMegaphone, IconPayable, IconPeople,
  IconPlusCircle, IconReceipt, IconReceivable, IconReconcile, IconShield, IconStatements, IconWallet,
} from '../components/icons';
import {
  listMyOrganizations, listReceipts, reportingOverview,
  type LoginResult, type Organization, type ReceiptSummary, type ReportingOverview,
} from '../lib/api';

const brl = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Aplicativos por módulo — cartões do launchpad. `mod` dá o acento de cor por módulo; `sub` em
 *  linguagem clara (pedagogia). Ícone é um glifo simples (placeholder do icon set). */
const APPS: { label: string; blurb: string; mod: string; items: { href: string; title: string; sub: string; ico: ReactNode }[] }[] = [
  {
    label: 'Financeiro',
    blurb: 'Entradas, saídas e o dinheiro no caixa.',
    mod: 'mod-fin',
    items: [
      { href: '/dashboard/cobranca', title: 'Cobrança', sub: 'Gerar cobranças e doações', ico: <IconBilling size={24} /> },
      { href: '/dashboard/receber', title: 'Contas a receber', sub: 'Promessas e recebíveis', ico: <IconReceivable size={24} /> },
      { href: '/dashboard/pagar', title: 'Contas a pagar', sub: 'Títulos e aprovações', ico: <IconPayable size={24} /> },
      { href: '/dashboard/tesouraria', title: 'Tesouraria', sub: 'Contas, saldos e fluxo', ico: <IconWallet size={24} /> },
      { href: '/dashboard/conciliacao', title: 'Conciliação', sub: 'Extratos bancários', ico: <IconReconcile size={24} /> },
      { href: '/dashboard/orcamento', title: 'Orçamento', sub: 'Previsto × realizado', ico: <IconBudget size={24} /> },
    ],
  },
  {
    label: 'Contabilidade',
    blurb: 'Os registros e as demonstrações que o contador assina.',
    mod: 'mod-con',
    items: [
      { href: '/dashboard/contabilidade', title: 'Balancete & razão', sub: 'Contas e lançamentos', ico: <IconLedger size={24} /> },
      { href: '/dashboard/demonstracoes', title: 'Demonstrações', sub: 'Relatórios do resultado e do patrimônio (DRE, Balanço, DFC, DMPL)', ico: <IconStatements size={24} /> },
    ],
  },
  {
    label: 'Gestão',
    blurb: 'Pessoas, relatórios e as configurações da instituição.',
    mod: 'mod-ges',
    items: [
      { href: '/dashboard/doadores', title: 'Doadores', sub: 'CRM e relacionamento', ico: <IconPeople size={24} /> },
      { href: '/dashboard/relatorios', title: 'Relatórios', sub: 'Dashboards da rede', ico: <IconChartPie size={24} /> },
      { href: '/dashboard/auditoria', title: 'Auditoria', sub: 'Histórico de quem fez o quê e proteção de dados (trilha e LGPD)', ico: <IconShield size={24} /> },
      { href: '/dashboard/configuracoes', title: 'Configurações', sub: 'Organização e equipe', ico: <IconGear size={24} /> },
    ],
  },
];

/** "Por onde começar" — a jornada real de quem abre o caixa: registrar o que entrou → ver de quem veio
 *  → entregar o comprovante. Verbos (o que fazer), não substantivos (onde mora). */
const START: { href: string; mod: string; ico: ReactNode; num: string; title: string; sub: string }[] = [
  { href: '/dashboard/caixa', mod: 'mod-fin', ico: <IconPlusCircle size={26} />, num: '1', title: 'Registrar uma entrada', sub: 'Lance uma oferta, dízimo ou doação que já chegou.' },
  { href: '/dashboard/doadores', mod: 'mod-ges', ico: <IconPeople size={26} />, num: '2', title: 'Ver quem doou', sub: 'As pessoas que já contribuíram com a sua comunidade.' },
  { href: '/dashboard/recibos', mod: 'mod-con', ico: <IconReceipt size={26} />, num: '3', title: 'Emitir um recibo', sub: 'Gere o comprovante de quem contribuiu.' },
];

export default function DashboardPage() {
  const [session, setSession] = useState<LoginResult | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [overview, setOverview] = useState<ReportingOverview | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem('fidellis.session');
    if (!raw) return;
    const s = JSON.parse(raw) as LoginResult;
    setSession(s);
    const t = s.accessToken;
    listMyOrganizations(t).then(setOrgs).catch(() => {});
    listReceipts(t).then(setReceipts).catch(() => {});
    reportingOverview(t).then(setOverview).catch(() => {});
  }, []);

  const firstName = (session?.user.displayName ?? session?.user.email ?? '').split(' ')[0] || 'bem-vindo';
  const kpis = [
    { label: 'Arrecadado', cur: 'R$', value: brl(overview?.totalRaised ?? 0), meaning: 'Tudo que já entrou, somado desde o início — não só deste mês.', accent: '#0a8a64' },
    { label: 'Recibos emitidos', value: String(receipts.length), meaning: 'Total de comprovantes já gerados, desde o início.', accent: '#0a62cf' },
    { label: 'Recorrências ativas', value: String(overview?.activeRecurring ?? 0), meaning: 'Dízimos e apoios ativos agora, que se repetem todo mês.', accent: '#6a46e0' },
    { label: 'Unidades', value: String(orgs.length), meaning: 'Comunidades que você administra hoje.', accent: '#e76500' },
  ];

  return (
    <div className="home-v2">
      <div className="home-hero rise">
        <div>
          <h1>Olá, {firstName} </h1>
        </div>
      </div>

      <section className="home-sec rise rise-2">
        <div className="home-sec-head">
          <h2>Por onde começar</h2>
          <p>Três passos simples pra dar os primeiros. Pode começar por qualquer um — cada tela explica tudo pelo caminho.</p>
        </div>
        <div className="home-start">
          {START.map((s) => (
            <Link className={`start-card ${s.mod}`} href={s.href} key={s.href}>
              <div className="s-ico" aria-hidden>{s.ico}</div>
              <div className="s-num" aria-hidden>{s.num}</div>
              <div className="s-title">{s.title}</div>
              <div className="s-sub">{s.sub}</div>
              <div className="s-arrow" aria-hidden>→</div>
            </Link>
          ))}
        </div>
        <Link className="start-wide" href="/dashboard/cobranca">
          <span className="w-ico" aria-hidden><IconMegaphone size={20} /></span>
          <span><span className="w-title">Pedir uma contribuição</span> <span className="w-sub">— crie uma cobrança ou uma campanha de doação.</span></span>
          <span className="w-arrow" aria-hidden>→</span>
        </Link>
      </section>

      <section className="home-sec rise rise-3">
        <div className="home-sec-head">
          <h2>Indicadores</h2>
          <p>Os números-chave da sua organização, somados desde o início.</p>
        </div>
        <div className="home-kpis">
          {kpis.map((k) => (
            <div className="home-kpi" key={k.label} style={{ ['--kpi' as string]: k.accent }}>
              <div className="k-label">{k.label}</div>
              <div className="k-value">{k.cur && <span className="cur">{k.cur}</span>}{k.value}</div>
              <div className="k-meaning">{k.meaning}</div>
            </div>
          ))}
        </div>
      </section>

      <p className="home-bridge rise rise-3">Todas as áreas — quando quiser ir além dos primeiros passos, está tudo aqui, organizado por assunto.</p>

      {APPS.map((group, gi) => (
        <section className={`home-sec rise rise-${gi + 4}`} key={group.label}>
          <div className="home-sec-head">
            <h2>{group.label}</h2>
            <p>{group.blurb}</p>
          </div>
          <div className={`home-apps ${group.mod}`}>
            {group.items.map((app) => (
              <Link className="home-app" href={app.href} key={app.href}>
                <div className="a-ico" aria-hidden>{app.ico}</div>
                <div className="a-body">
                  <div className="a-title">{app.title}</div>
                  <div className="a-sub">{app.sub}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <GuidedTour
        steps={[
          { title: 'Navegue por módulos', body: 'Use o menu à esquerda para acessar Financeiro, Contabilidade, Gestão e as Configurações da sua organização.' },
          { title: 'Comece por aqui', body: 'Os três cartões do bloco “Por onde começar” são os primeiros passos de quem está chegando. Clique em um e a tela te guia.' },
          { title: 'Tudo em linguagem simples', body: 'Cada tela explica o que faz logo abaixo do título. Você não precisa ser contador para operar o Fidellis.' },
        ]}
      />
    </div>
  );
}
