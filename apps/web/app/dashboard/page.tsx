'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GuidedTour } from '../components/Fiori';
import {
  listMyOrganizations, listReceipts, reportingOverview,
  type LoginResult, type Organization, type ReceiptSummary, type ReportingOverview,
} from '../lib/api';

const brl = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Aplicativos por módulo — cartões do launchpad. `mod` dá o acento de cor por módulo; `sub` em
 *  linguagem clara (pedagogia). Ícone é um glifo simples (placeholder do icon set). */
const APPS: { label: string; blurb: string; mod: string; items: { href: string; title: string; sub: string; ico: string }[] }[] = [
  {
    label: 'Financeiro',
    blurb: 'Entradas, saídas e o dinheiro no caixa.',
    mod: 'mod-fin',
    items: [
      { href: '/dashboard/cobranca', title: 'Cobrança', sub: 'Gerar cobranças e doações', ico: '↗' },
      { href: '/dashboard/receber', title: 'Contas a receber', sub: 'Promessas e recebíveis', ico: '⇊' },
      { href: '/dashboard/pagar', title: 'Contas a pagar', sub: 'Títulos e aprovações', ico: '⇈' },
      { href: '/dashboard/tesouraria', title: 'Tesouraria', sub: 'Contas, saldos e fluxo', ico: '≋' },
      { href: '/dashboard/conciliacao', title: 'Conciliação', sub: 'Extratos bancários', ico: '⇄' },
      { href: '/dashboard/orcamento', title: 'Orçamento', sub: 'Previsto × realizado', ico: '▤' },
    ],
  },
  {
    label: 'Contabilidade',
    blurb: 'Os registros e as demonstrações que o contador assina.',
    mod: 'mod-con',
    items: [
      { href: '/dashboard/contabilidade', title: 'Balancete & razão', sub: 'Contas e lançamentos', ico: '≡' },
      { href: '/dashboard/demonstracoes', title: 'Demonstrações', sub: 'DRE, Balanço, DFC, DMPL', ico: '▦' },
    ],
  },
  {
    label: 'Gestão',
    blurb: 'Pessoas, relatórios e as configurações da instituição.',
    mod: 'mod-ges',
    items: [
      { href: '/dashboard/doadores', title: 'Doadores', sub: 'CRM e relacionamento', ico: '☺' },
      { href: '/dashboard/relatorios', title: 'Relatórios', sub: 'Dashboards da rede', ico: '◔' },
      { href: '/dashboard/auditoria', title: 'Auditoria', sub: 'Trilha e LGPD', ico: '❖' },
      { href: '/dashboard/configuracoes', title: 'Configurações', sub: 'Organização e equipe', ico: '⚙' },
    ],
  },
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
    { label: 'Arrecadado', cur: 'R$', value: brl(overview?.totalRaised ?? 0), meaning: 'Total que entrou na sua organização.', accent: '#0a8a64' },
    { label: 'Recibos emitidos', value: String(receipts.length), meaning: 'Comprovantes gerados para quem contribuiu.', accent: '#0a62cf' },
    { label: 'Recorrências ativas', value: String(overview?.activeRecurring ?? 0), meaning: 'Dízimos e apoios que se repetem todo mês.', accent: '#6a46e0' },
    { label: 'Unidades', value: String(orgs.length), meaning: 'Comunidades que você administra.', accent: '#e76500' },
  ];

  return (
    <div className="home-v2">
      <div className="home-hero rise">
        <div>
          <h1>Olá, {firstName} 👋</h1>
          <p className="home-sub">
            Este é o painel da sua organização. Comece conferindo os números abaixo ou abra um dos aplicativos — cada tela explica o que faz, sem jargão.
          </p>
        </div>
        <Link className="btn btn-primary" href="/dashboard/cobranca">Nova cobrança</Link>
      </div>

      <section className="home-sec rise rise-2">
        <div className="home-sec-head">
          <h2>Indicadores</h2>
          <p>Os números-chave da sua organização neste período.</p>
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

      {APPS.map((group, gi) => (
        <section className={`home-sec rise rise-${gi + 3}`} key={group.label}>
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
          { title: 'Comece pelos indicadores', body: 'Os blocos no topo mostram os números-chave. Clique em um aplicativo para abrir a tela correspondente.' },
          { title: 'Tudo em linguagem simples', body: 'Cada tela explica o que faz logo abaixo do título. Você não precisa ser contador para operar o Fidellis.' },
        ]}
      />
    </div>
  );
}
