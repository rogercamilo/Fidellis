'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { PageHeader } from '../../components/Fiori';
import { Panel } from '../../components/Panel';
import { TermHint } from '../../components/TermHint';
import { IconCheck, IconWarning } from '../../components/icons';
import {
  approveSnapshot, exportLedgerCsv, exportTrialBalanceCsv, generateSnapshot, listMyOrganizations,
  listSnapshots, reportBalanceSheet, reportCashFlow, reportDmpl, reportIncome, reportSegregated, reportTaxNature,
  type LoginResult, type Organization, type ReportBalanceSheet, type ReportCashFlow, type ReportDmpl,
  type ReportIncome, type ReportSegregated, type ReportTaxNature, type SnapshotSummary,
} from '../../lib/api';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const currentYear = new Date().getFullYear();

/** Papéis que assinam a prestação de contas (governança). Espelha o backend (StatementSnapshotEndpoints). */
const SIGNER_ROLES = ['admin', 'fiscal_council'];

const Loading = () => <p className="muted" role="status" style={{ padding: '1rem' }}>Carregando…</p>;

export default function DemonstracoesPage() {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [year, setYear] = useState(currentYear);
  const [org, setOrg] = useState(''); // '' = consolidado da rede

  const [income, setIncome] = useState<ReportIncome | null>(null);
  const [balance, setBalance] = useState<ReportBalanceSheet | null>(null);
  const [seg, setSeg] = useState<ReportSegregated | null>(null);
  const [dmpl, setDmpl] = useState<ReportDmpl | null>(null);
  const [cashflow, setCashflow] = useState<ReportCashFlow | null>(null);
  const [taxNat, setTaxNat] = useState<ReportTaxNature | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (t: string, y: number, o: string) => {
    setError(null);
    try {
      const orgArg = o || undefined;
      const [inc, bal, sg, dm, cf, tn, snaps] = await Promise.all([
        reportIncome(t, y, orgArg),
        reportBalanceSheet(t, y, orgArg),
        reportSegregated(t, y, orgArg),
        reportDmpl(t, y, orgArg),
        reportCashFlow(t, y, orgArg),
        reportTaxNature(t, y, orgArg),
        listSnapshots(t, y),
      ]);
      setIncome(inc); setBalance(bal); setSeg(sg); setDmpl(dm); setCashflow(cf); setTaxNat(tn); setSnapshots(snaps);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar demonstrações.');
    }
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem('fidellis.session');
    if (!raw) return;
    const session = JSON.parse(raw) as LoginResult;
    setToken(session.accessToken);
    setRole(session.tenants.find((m) => m.slug === session.activeTenant)?.role ?? null);
    listMyOrganizations(session.accessToken).then(setOrgs).catch(() => setOrgs([]));
  }, []);

  useEffect(() => {
    if (token) void load(token, year, org);
  }, [token, year, org, load]);

  async function onGenerate() {
    if (!token) return;
    if (!window.confirm(`Vamos tirar uma foto (snapshot) das demonstrações de ${year}. Ela fica guardada e pode ser assinada depois. Nada do dia a dia muda. Deseja continuar?`)) return;
    setBusy(true);
    try {
      await generateSnapshot(token, year);
      setSnapshots(await listSnapshots(token, year));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao gerar snapshot.');
    } finally {
      setBusy(false);
    }
  }

  async function onApprove(id: string) {
    if (!token) return;
    if (!window.confirm(`Ao assinar, você declara que conferiu as demonstrações de ${year}. Fica registrado seu nome e a data, e esta versão passa a valer como prestação oficial — não volta a ser rascunho. Deseja assinar?`)) return;
    setBusy(true);
    try {
      await approveSnapshot(token, id);
      setSnapshots(await listSnapshots(token, year));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao aprovar snapshot.');
    } finally {
      setBusy(false);
    }
  }

  const canSign = role !== null && SIGNER_ROLES.includes(role);
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);

  // Veredito de saúde (camada 1): lidera com a frase humana, mantém o termo do ofício com "?".
  const surplus = income?.surplus ?? 0;
  const closing = cashflow?.closingCash ?? 0;
  let verdict: { cls: string; ico: ReactNode; title: string; body: ReactNode };
  if (!income) {
    verdict = { cls: 'flat', ico: '•', title: `Ainda sem dados de ${year}`, body: 'Assim que houver lançamentos, o resumo de saúde da sua comunidade aparece aqui.' };
  } else if (surplus > 0) {
    verdict = { cls: '', ico: <IconCheck size={22} />, title: `Comunidade equilibrada em ${year}`,
      body: <>Neste ano, entrou mais do que saiu — sua comunidade fechou no azul (<strong>superávit</strong><TermHint term="superavit" /> de {brl(surplus)}). O caixa terminou o ano em {brl(closing)}.</> };
  } else if (surplus < 0) {
    verdict = { cls: 'warn', ico: <IconWarning size={22} />, title: `Atenção ao equilíbrio em ${year}`,
      body: <>Neste ano, saiu mais do que entrou — foi preciso usar reservas (<strong>déficit</strong><TermHint term="deficit" /> de {brl(Math.abs(surplus))}). Vale revisar as despesas com o conselho.</> };
  } else {
    verdict = { cls: 'flat', ico: '=', title: `Contas no zero em ${year}`, body: 'O que entrou e o que saiu se igualaram neste exercício.' };
  }

  return (
    <div className="home-v2">
      <PageHeader
        title="Demonstrações"
        subtitle="Resultado (DRE), Balanço, Fluxo de Caixa e Mutações do PL por exercício e unidade — no padrão ITG 2002."
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="dm-year">Exercício</label>
              <select id="dm-year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="dm-org">Unidade</label>
              <select id="dm-org" value={org} onChange={(e) => setOrg(e.target.value)}>
                <option value="">Consolidado (rede)</option>
                {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          </div>
        }
      />

      {error && <p className="error-text" role="alert">{error}</p>}

      {/* Camada 1 — veredito de saúde em linguagem clara, antes dos números */}
      <div className={`demo-verdict ${verdict.cls} rise`}>
        <div className="v-ico" aria-hidden>{verdict.ico}</div>
        <div>
          <h2>{verdict.title}</h2>
          <p>{verdict.body}</p>
        </div>
      </div>

      <div className="kpi-grid rise rise-2">
        <div className="kpi">
          <div className="kpi-label">Receitas</div>
          <div className="kpi-value val-pos"><span className="cur">R$</span>{(income?.revenues ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Despesas</div>
          <div className="kpi-value val-neg"><span className="cur">R$</span>{(income?.expenses ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{surplus >= 0 ? 'Superávit' : 'Déficit'}<TermHint term={surplus >= 0 ? 'superavit' : 'deficit'} /></div>
          <div className="kpi-value"><span className="cur">R$</span>{Math.abs(surplus).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Caixa final<TermHint term="caixaFinal" /></div>
          <div className="kpi-value"><span className="cur">R$</span>{closing.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
        </div>
      </div>

      {/* Camada 2 — demonstrações detalhadas (riqueza preservada; total-âncora no topo de cada uma) */}
      <div className="grid cols-2 rise rise-3" style={{ marginTop: '1rem', alignItems: 'start' }}>
        <Panel title={<>Demonstração do Resultado (DRE/DRP)<TermHint term="dre" /></>} flush>
          <div className="total-anchor"><span className="ta-k">{income && income.surplus < 0 ? 'Déficit' : 'Superávit'} do período</span><span className="ta-v">{brl(income?.surplus ?? 0)}</span></div>
          {!income ? <Loading /> : (
            <table className="table">
              <thead><tr><th scope="col">Conta</th><th scope="col" className="num">Saldo</th></tr></thead>
              <tbody>
                {(income.revenueLines ?? []).map((l) => (
                  <tr key={l.code}><td>{l.name}</td><td className="num val-pos">{brl(l.balance)}</td></tr>
                ))}
                {(income.expenseLines ?? []).map((l) => (
                  <tr key={l.code}><td>{l.name}</td><td className="num val-neg">−{brl(l.balance)}</td></tr>
                ))}
                <tr><td><strong>{income.surplus >= 0 ? 'Superávit' : 'Déficit'} do período</strong></td><td className="num"><strong>{brl(income.surplus)}</strong></td></tr>
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title={<>Balanço Patrimonial<TermHint term="balanco" /></>} flush actions={balance && <span className={`badge ${balance.balanced ? 'ok' : 'err'}`}>{balance.balanced ? 'Ativo = Passivo + PL' : 'Contas não batem'}</span>}>
          <div className="total-anchor"><span className="ta-k">Patrimônio Líquido<TermHint term="pl" /></span><span className="ta-v">{brl((balance?.equityAccounts ?? 0) + (balance?.surplus ?? 0))}</span></div>
          {!balance ? <Loading /> : (
            <table className="table">
              <thead><tr><th scope="col">Conta</th><th scope="col" className="num">Valor</th></tr></thead>
              <tbody>
                <tr><td><strong>Ativo</strong><TermHint term="ativo" /></td><td className="num"><strong>{brl(balance.assets)}</strong></td></tr>
                {(balance.assetLines ?? []).map((l) => <tr key={l.code}><td style={{ paddingLeft: '1.5rem' }} className="muted">{l.name}</td><td className="num">{brl(l.balance)}</td></tr>)}
                <tr><td><strong>Passivo</strong><TermHint term="passivo" /></td><td className="num"><strong>{brl(balance.liabilities)}</strong></td></tr>
                {(balance.liabilityLines ?? []).map((l) => <tr key={l.code}><td style={{ paddingLeft: '1.5rem' }} className="muted">{l.name}</td><td className="num">{brl(l.balance)}</td></tr>)}
                <tr><td><strong>Patrimônio Líquido</strong></td><td className="num"><strong>{brl(balance.equityAccounts + balance.surplus)}</strong></td></tr>
                <tr><td style={{ paddingLeft: '1.5rem' }} className="muted">Superávit/déficit do período</td><td className="num">{brl(balance.surplus)}</td></tr>
              </tbody>
            </table>
          )}
        </Panel>
      </div>

      <div className="grid cols-2 rise rise-4" style={{ marginTop: '1rem', alignItems: 'start' }}>
        <Panel title={<>Fluxo de Caixa (DFC — método direto)<TermHint term="dfc" /></>} flush>
          <div className="total-anchor"><span className="ta-k">Caixa final<TermHint term="caixaFinal" /></span><span className="ta-v">{brl(cashflow?.closingCash ?? 0)}</span></div>
          {!cashflow ? <Loading /> : (
            <table className="table">
              <thead><tr><th scope="col">Movimento</th><th scope="col" className="num">Valor</th></tr></thead>
              <tbody>
                <tr><td>Caixa inicial</td><td className="num">{brl(cashflow.openingCash)}</td></tr>
                <tr><td>Entradas</td><td className="num val-pos">+{brl(cashflow.inflows)}</td></tr>
                <tr><td>Saídas</td><td className="num val-neg">−{brl(cashflow.outflows)}</td></tr>
                <tr><td>Geração de caixa</td><td className="num">{brl(cashflow.netCash)}</td></tr>
                <tr><td><strong>Caixa final</strong></td><td className="num"><strong>{brl(cashflow.closingCash)}</strong></td></tr>
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title={<>Mutações do PL (DMPL)<TermHint term="dmpl" /></>} flush>
          <div className="total-anchor"><span className="ta-k">Patrimônio Líquido final</span><span className="ta-v">{brl(dmpl?.closingEquity ?? 0)}</span></div>
          {!dmpl || !seg ? <Loading /> : (
            <>
              <table className="table">
                <thead><tr><th scope="col">Movimento</th><th scope="col" className="num">Valor</th></tr></thead>
                <tbody>
                  <tr><td>PL inicial</td><td className="num">{brl(dmpl.openingEquity)}</td></tr>
                  <tr><td>+ Superávit livre</td><td className="num">{brl(dmpl.freeSurplus)}</td></tr>
                  <tr><td>+ Superávit restrito</td><td className="num">{brl(dmpl.restrictedSurplus)}</td></tr>
                  <tr><td><strong>PL final</strong></td><td className="num"><strong>{brl(dmpl.closingEquity)}</strong></td></tr>
                </tbody>
              </table>
              {/* Segregação como bloco próprio — conceito central do 3º setor */}
              <div className="fund-block">
                <div className="fund-item">
                  <div className="f-k">Recursos livres<TermHint term="livres" /></div>
                  <div className="f-v">{brl(seg.free.surplus)}</div>
                </div>
                <div className="fund-item">
                  <div className="f-k">Recursos restritos<TermHint term="restritos" /></div>
                  <div className="f-v">{brl(seg.restricted.surplus)}</div>
                </div>
              </div>
              <p className="muted" style={{ padding: '0 1rem 1rem', margin: 0, fontSize: '0.84rem' }}>
                Ex.: o dízimo é <strong>livre</strong> (você usa onde a comunidade precisar); o dinheiro de uma campanha da reforma é <strong>restrito</strong> (só pode ir para a reforma).
              </p>
            </>
          )}
        </Panel>
      </div>

      {/* Segregação tributária (RT-01 — Reforma Tributária): evidencia a imunidade */}
      <div className="rise rise-4" style={{ marginTop: '1rem' }}>
        <Panel title={<>Receita por natureza tributária<TermHint term="imune" /></>} flush>
          <div className="total-anchor">
            <span className="ta-k">Receita total de {year}</span>
            <span className="ta-v">{brl(taxNat?.total ?? 0)}</span>
          </div>
          {!taxNat ? <Loading /> : (
            <>
              <div className="fund-block">
                <div className="fund-item">
                  <div className="f-k">Imune<TermHint term="imune" /></div>
                  <div className="f-v">{brl(taxNat.immune.total)}</div>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    {taxNat.total > 0 ? Math.round((taxNat.immune.total / taxNat.total) * 100) : 100}% · {taxNat.immune.count} {taxNat.immune.count === 1 ? 'entrada' : 'entradas'}
                  </div>
                </div>
                <div className="fund-item">
                  <div className="f-k">Tributável<TermHint term="tributavel" /></div>
                  <div className="f-v">{brl(taxNat.taxable.total)}</div>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    {taxNat.total > 0 ? Math.round((taxNat.taxable.total / taxNat.total) * 100) : 0}% · {taxNat.taxable.count} {taxNat.taxable.count === 1 ? 'entrada' : 'entradas'}
                  </div>
                </div>
              </div>
              <p className="muted" style={{ padding: '0 1rem 1rem', margin: 0, fontSize: '0.84rem' }}>
                Sua comunidade segue <strong>imune</strong> no que recebe como contribuição (dízimo, oferta, doação, coleta) — a reforma
                tributária (IBS/CBS) não cobra imposto sobre isso. Só a receita de <strong>atividade econômica</strong> (venda, serviço,
                aluguel) é tributável. Esta separação é a prova da imunidade na hora de prestar contas.{' '}
                <Link href="/dashboard/ajuda/reforma-tributaria" className="linkbtn">Entenda a reforma</Link>
              </p>
            </>
          )}
        </Panel>
      </div>

      {/* Camada 3 — ação deliberada: prestação de contas */}
      <div className="rise rise-5" style={{ marginTop: '1rem' }}>
        <Panel
          title={<>Prestação de contas<TermHint term="snapshot" /></>}
          actions={
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button className="linkbtn" title="Baixa todos os lançamentos, conta por conta, em planilha." onClick={() => token && exportLedgerCsv(token, year)}>Exportar razão (CSV)</button>
              <button className="linkbtn" title="Baixa o saldo de todas as contas em planilha, para conferência." onClick={() => token && exportTrialBalanceCsv(token, year)}>Exportar balancete (CSV)</button>
              <button className="btn btn-ghost" title="Congela as contas deste ano numa versão que não muda mais." onClick={onGenerate} disabled={busy}>Gerar snapshot de {year}</button>
            </div>
          }
          flush
        >
          <p className="muted" style={{ padding: '0.9rem 1rem 0.2rem', margin: 0 }}>
            Aqui você fecha as contas de um ano e gera um comprovante que não pode mais ser alterado — a sua segurança na hora de prestar contas.
          </p>
          <p className="muted" style={{ padding: '0 1rem 0.3rem', margin: 0, fontSize: '0.84rem' }}>
            Você pode gerar o snapshot (a versão congelada) e exportar os relatórios quando quiser. A assinatura que torna a prestação oficial é feita pelo admin ou pelo conselho fiscal.
          </p>
          <p className="muted" style={{ padding: '0 1rem 0.6rem', margin: 0, fontSize: '0.84rem' }}>
            Depois de gerar, <strong>exporte</strong> e envie ao contador, ou <strong>guarde</strong> para a reunião de prestação de contas.
          </p>
          {snapshots.length === 0 ? (
            <p className="muted" style={{ padding: '0.4rem 1rem 1rem' }}>Ainda não há versão congelada deste ano. Gere um snapshot para guardar estas demonstrações exatamente como estão hoje.</p>
          ) : (
            <table className="table">
              <thead><tr><th scope="col">Gerado em</th><th scope="col">Situação</th><th scope="col">Código de verificação<TermHint term="hash" /></th><th scope="col">Assinado por</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {snapshots.map((s) => (
                  <tr key={s.id}>
                    <td>{new Date(s.createdAt).toLocaleString('pt-BR')}</td>
                    <td><span className={`badge ${s.status === 'approved' ? 'ok' : 'warn'}`}>{s.status === 'approved' ? 'assinado' : 'rascunho'}</span></td>
                    <td className="muted" style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>{s.hash.slice(0, 12)}…</td>
                    <td className="muted">{s.approvedBy ?? '—'}</td>
                    <td className="num">
                      {s.status !== 'approved' && canSign && (
                        <button className="linkbtn" title="Confere e aprova esta versão; depois disso ela vale como prestação oficial." onClick={() => onApprove(s.id)} disabled={busy}>Aprovar / assinar</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!canSign && snapshots.some((s) => s.status !== 'approved') && (
            <p className="muted" style={{ padding: '0 1rem 1rem' }}>A assinatura oficial fica a cargo do admin ou do conselho fiscal — você já deixou o snapshot pronto para eles.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
