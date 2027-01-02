'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../../components/Fiori';
import { OrganizationPicker } from '../../components/OrganizationPicker';
import { Modal } from '../../components/Modal';
import { Panel } from '../../components/Panel';
import { TermHint } from '../../components/TermHint';
import { IconArrowRight, IconBank, IconCash, IconCheck, IconClose, IconCritical, IconInfo, IconWarning, Sparkline } from '../../components/icons';
import {
  createTreasuryAccount, listPayables, listTreasuryAccounts, treasuryBalance, treasuryCashflow, treasuryTransfer,
  type CashFlowProjection, type LoginResult, type TreasuryAccount,
} from '../../lib/api';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brlShort = (n: number) => n.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

// Mensagens de erro em linguagem clara (público não-técnico).
const ERR = {
  session: 'Sua sessão expirou. Entre de novo para continuar.',
  accountFields: 'Escolha a unidade e dê um nome à conta antes de criar.',
  transferFields: 'Diga de qual conta tirar, para qual conta colocar e qual valor transferir.',
  sameAccount: 'A conta de origem e a de destino são a mesma. Escolha contas diferentes.',
  load: 'Não conseguimos carregar as contas agora. Verifique a conexão e tente de novo.',
  generic: 'Algo deu errado e a ação não foi concluída. Tente de novo em instantes.',
};

// Vocabulário do titular da conta: a comunidade é única; a conta pertence ao CNPJ principal
// ou ao CNPJ de uma casa de missão/empreendimento que ela administra (não é "outra comunidade").
const accountOwnerCopy = {
  label: 'A qual CNPJ esta conta pertence?',
  help: 'Pode ser o CNPJ principal da comunidade ou o de uma casa de missão/empreendimento. O principal já vem marcado.',
  addSummary: 'Cadastrar casa de missão ou empreendimento',
  addPlaceholder: 'Nome da casa de missão ou empreendimento',
  addHelp: 'uma casa de missão ou empreendimento administrado pela comunidade (tem CNPJ próprio).',
};

// Modelo salvo de transferência recorrente (ex.: "Repasse mensal da secretaria").
type TransferModel = { id: string; label: string; fromId: string; toId: string; amount: number };
const MODELS_KEY = 'fidellis.tes.transferModels';
function loadModels(): TransferModel[] {
  try {
    const raw = localStorage.getItem(MODELS_KEY);
    const arr = raw ? (JSON.parse(raw) as TransferModel[]) : [];
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function saveModels(list: TransferModel[]) {
  try { localStorage.setItem(MODELS_KEY, JSON.stringify(list)); } catch { /* storage indisponível */ }
}

type HeroMode = 'empty' | 'single' | 'list' | 'crowded';
function heroMode(n: number): HeroMode {
  if (n === 0) return 'empty';
  if (n === 1) return 'single';
  if (n <= 6) return 'list';
  return 'crowded';
}

type Severity = 'ok' | 'warn' | 'critical';
function treasurySeverity(consolidated: number, cf: CashFlowProjection[]): Severity {
  const sorted = [...cf].sort((a, b) => a.horizonDays - b.horizonDays);
  const first = sorted[0];
  const anyNegative = sorted.some((c) => c.projected < 0);
  if (consolidated < 0) return 'critical';
  if (first && first.projected < 0) return 'critical';
  const cushion = consolidated * 0.1;
  if (anyNegative || sorted.some((c) => c.projected < cushion)) return 'warn';
  return 'ok';
}

function projectionSentence(consolidated: number, cf: CashFlowProjection[]): string {
  const sorted = [...cf].sort((a, b) => a.horizonDays - b.horizonDays);
  const t = sorted.find((c) => c.projected < consolidated * 0.1);
  if (!t) return 'Pelo que entra e sai, seu dinheiro deve se manter saudável nos próximos meses.';
  const when = `daqui a ${t.horizonDays} dias`;
  return t.projected < 0
    ? `Pelo que entra e sai, o dinheiro deve acabar ${when}. Vale agir antes.`
    : `Pelo que entra e sai, seu dinheiro deve durar, mas ${when} pode apertar.`;
}

export default function TesourariaPage() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null); // falha de carregamento (topo)
  const [accountError, setAccountError] = useState<string | null>(null); // validação/erro do criar conta (inline)
  const [accountDone, setAccountDone] = useState<string | null>(null); // sucesso do criar conta (modal)
  const [accounts, setAccounts] = useState<TreasuryAccount[]>([]);
  const [consolidated, setConsolidated] = useState(0);
  const [cashflow, setCashflow] = useState<CashFlowProjection[]>([]);
  const [committed, setCommitted] = useState(0); // contas a pagar em aberto (comprometido)
  const [updatedAt, setUpdatedAt] = useState('');

  // Estado vazio: o formulário só aparece depois do CTA (evita 2 caminhos redundantes).
  const [showFirstForm, setShowFirstForm] = useState(false);
  const [showTable, setShowTable] = useState(false); // tabela detalhada da projeção em modal amplo

  // Nova conta
  const [organizationId, setOrganizationId] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState('bank');
  const [opening, setOpening] = useState('');

  // Transferir entre contas
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [reviewing, setReviewing] = useState(false); // abre o modal de confirmação
  const [transferValidation, setTransferValidation] = useState<string | null>(null); // "faltou preencher" (inline)
  const [transferError, setTransferError] = useState<string | null>(null); // erro de execução (no modal)
  const [transferDone, setTransferDone] = useState<string | null>(null); // sucesso (no modal)

  // Modelos salvos (Degrau 1 de fluidez): o repasse recorrente vira atalho de 1 toque.
  // Ficam no localStorage — é preferência local de quem usa, não depende de backend.
  const [models, setModels] = useState<TransferModel[]>([]);
  const [modelName, setModelName] = useState(''); // nome ao salvar o último registro como modelo
  const [modelSaved, setModelSaved] = useState(false); // confirma que o modelo foi guardado

  const refresh = useCallback(async (t: string) => {
    // Promise.allSettled: cada dado que vier, renderiza; o que falhar não derruba os outros.
    const [accs, bal, cf, pay] = await Promise.allSettled([
      listTreasuryAccounts(t), treasuryBalance(t), treasuryCashflow(t), listPayables(t),
    ]);
    if (accs.status === 'fulfilled') setAccounts(accs.value);
    if (bal.status === 'fulfilled') setConsolidated(bal.value?.balance ?? 0);
    if (cf.status === 'fulfilled') setCashflow(cf.value);
    if (pay.status === 'fulfilled') {
      // Comprometido = títulos que ainda vão consumir caixa (não pagos, não rejeitados).
      const open = (Array.isArray(pay.value) ? pay.value : []).filter((p) => p.status !== 'paid' && p.status !== 'rejected');
      setCommitted(open.reduce((s, p) => s + (p.amount ?? 0), 0));
    }
    if (accs.status === 'rejected' && bal.status === 'rejected' && cf.status === 'rejected') {
      setError(ERR.load);
    }
    setUpdatedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem('fidellis.session');
    if (raw) {
      const t = (JSON.parse(raw) as LoginResult).accessToken;
      setToken(t);
      void refresh(t);
    }
    setModels(loadModels());
  }, [refresh]);

  // Aplica um modelo salvo: pré-preenche o formulário num toque e leva o foco ao valor (para conferir).
  function applyModel(m: TransferModel) {
    setFromId(m.fromId);
    setToId(m.toId);
    setTransferAmount(String(m.amount));
    setTransferValidation(null);
    setTimeout(() => document.getElementById('tr-amt')?.focus(), 0);
  }
  function removeModel(id: string) {
    const next = models.filter((m) => m.id !== id);
    setModels(next);
    saveModels(next);
  }
  // Guarda o registro recém-feito como modelo reutilizável (a partir do modal de sucesso).
  function saveCurrentAsModel() {
    const label = modelName.trim();
    if (!label) return;
    const next = [...models.filter((m) => m.label !== label), {
      id: `m${Date.now()}`, label, fromId, toId, amount: Number(transferAmount),
    }];
    setModels(next);
    saveModels(next);
    setModelSaved(true);
    setModelName('');
  }

  async function addAccount(e: React.FormEvent) {
    e.preventDefault();
    setAccountError(null);
    if (!token) return setAccountError(ERR.session);
    if (!organizationId || !name) return setAccountError(ERR.accountFields);
    try {
      const created = name;
      await createTreasuryAccount(token, { organizationId, name, kind, openingBalance: Number(opening || '0') });
      setName(''); setOpening('');
      setShowFirstForm(false);
      await refresh(token);
      setAccountDone(`Conta "${created}" criada. O saldo dela já entra no total da comunidade.`);
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : ERR.generic);
    }
  }

  // Fecha o modal de sucesso do criar conta.
  function closeAccountDone() { setAccountDone(null); }

  // Passo 1: validar e abrir o modal de confirmação. Erros de preenchimento ficam
  // inline (ao lado do botão); o resto do fluxo acontece no modal.
  function reviewTransfer(e: React.FormEvent) {
    e.preventDefault();
    setTransferValidation(null);
    if (!token) return setTransferValidation(ERR.session);
    if (!fromId || !toId || !Number(transferAmount)) return setTransferValidation(ERR.transferFields);
    if (fromId === toId) return setTransferValidation(ERR.sameAccount);
    setTransferError(null); setTransferDone(null);
    setReviewing(true);
  }

  // Passo 2: executar de fato. Sucesso e erro ficam dentro do modal.
  async function confirmTransfer() {
    if (!token) return setTransferError(ERR.session);
    setTransferError(null);
    const amount = Number(transferAmount);
    const fromName = accounts.find((a) => a.id === fromId)?.name ?? '';
    const toName = accounts.find((a) => a.id === toId)?.name ?? '';
    // Saldos derivados localmente (transferência não muda o total): evita depender
    // de releitura imediata que pode vir com consistência eventual (QA BUG-1).
    const fromBalNow = accounts.find((a) => a.id === fromId)?.balance;
    const toBalNow = accounts.find((a) => a.id === toId)?.balance;
    try {
      await treasuryTransfer(token, { fromAccountId: fromId, toAccountId: toId, amount });
      await refresh(token);
      setTransferDone(
        fromBalNow !== undefined && toBalNow !== undefined
          ? `Pronto. Registramos ${brl(amount)} de ${fromName} para ${toName}. Agora ${fromName} tem ${brl(fromBalNow - amount)} e ${toName}, ${brl(toBalNow + amount)}.`
          : `Pronto. Registramos ${brl(amount)} de ${fromName} para ${toName}.`,
      );
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : ERR.generic);
    }
  }

  // Fecha o modal e limpa o estado do fluxo. Se concluiu, zera também os campos.
  function closeTransfer() {
    if (transferDone) { setTransferAmount(''); setFromId(''); setToId(''); }
    setReviewing(false);
    setTransferError(null);
    setTransferDone(null);
    setModelName('');
    setModelSaved(false);
  }

  const cfData = cashflow.map((c) => ({ label: `${c.horizonDays} dias`, ...c }));
  const projected90 = cashflow.find((c) => c.horizonDays === 90)?.projected ?? 0;
  const fromName = accounts.find((a) => a.id === fromId)?.name ?? '';
  const toName = accounts.find((a) => a.id === toId)?.name ?? '';

  const mode = heroMode(accounts.length);
  const severity = treasurySeverity(consolidated, cashflow);

  // Contexto do herói: livre × comprometido e banco × caixa físico.
  const freeToUse = consolidated - committed;
  const bankTotal = accounts.filter((a) => a.kind !== 'cash').reduce((s, a) => s + (a.balance ?? 0), 0);
  const cashTotal = accounts.filter((a) => a.kind === 'cash').reduce((s, a) => s + (a.balance ?? 0), 0);
  const accTotal = bankTotal + cashTotal;
  const bankPct = accTotal > 0 ? Math.round((bankTotal / accTotal) * 100) : 0;
  const cashPct = accTotal > 0 ? 100 - bankPct : 0;
  const trouble = [...cashflow]
    .sort((a, b) => a.horizonDays - b.horizonDays)
    .find((c) => c.projected < consolidated * 0.1);
  const troubleLabel = trouble ? `daqui a ${trouble.horizonDays} dias` : '';
  const projSentence = projectionSentence(consolidated, cashflow);

  const fromBal = accounts.find((a) => a.id === fromId)?.balance ?? 0;
  const toBal = accounts.find((a) => a.id === toId)?.balance ?? 0;
  const amountNum = Number(transferAmount);
  const insufficient = amountNum > fromBal;
  // Preview "antes → depois": aparece quando origem, destino e valor estão preenchidos.
  const showPreview = !!fromId && !!toId && fromId !== toId && amountNum > 0;
  // Modelos cujas contas ainda existem (IDs podem mudar entre ambientes).
  const usableModels = models.filter(
    (m) => accounts.some((a) => a.id === m.fromId) && accounts.some((a) => a.id === m.toId),
  );

  // Sparkline do herói: série [saldo de hoje do 1º horizonte, projetado de cada horizonte].
  const sortedCf = [...cashflow].sort((a, b) => a.horizonDays - b.horizonDays);
  const sparkValues = sortedCf.length
    ? [sortedCf[0].opening, ...sortedCf.map((c) => c.projected)]
    : [];
  const sparkColor =
    severity === 'critical'
      ? 'var(--color-danger)'
      : severity === 'warn'
        ? 'var(--color-warning)'
        : 'var(--color-success)';

  return (
    <div className="home-v2 portal tes">
      <PageHeader
        title="Tesouraria"
        subtitle="Onde está o dinheiro hoje e para onde ele tende a ir nos próximos meses."
      />

      {error && <p className="error-text" role="alert">{error}</p>}

      {/* Sucesso do criar conta em modal (vale para o onboarding e o painel). */}
      <Modal open={!!accountDone} onClose={closeAccountDone} title="Conta criada" size="md">
        <div className="tes-done" role="status" aria-live="polite">
          <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
          <p>{accountDone}</p>
          <button className="btn btn-primary" type="button" onClick={closeAccountDone}>Fechar</button>
        </div>
      </Modal>

      {/* Estado vazio: onboarding com CTA grande central. Não mostra situação/projeção. */}
      {accounts.length === 0 ? (
        <section className="tes-empty-hero rise rise-2">
          <span className="tes-empty-ico" aria-hidden="true"><IconBank size={40} /></span>
          <h2>Vamos começar pela primeira conta</h2>
          <p>
            Cadastre a conta do banco ou o caixa da comunidade. Assim que criar, o saldo total e a
            previsão dos próximos meses aparecem aqui.
          </p>
          {!showFirstForm && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setShowFirstForm(true);
                setTimeout(() => {
                  document.getElementById('acc-name')?.focus();
                  document.getElementById('tes-first-account')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 0);
              }}
            >
              Cadastrar minha primeira conta
            </button>
          )}
          {showFirstForm && (
          <div id="tes-first-account" className="tes-empty-form">
            <Panel title="Nova conta">
              <form onSubmit={addAccount}>
                <div className="field">
                  <OrganizationPicker token={token} value={organizationId} onChange={setOrganizationId} {...accountOwnerCopy} />
                </div>
                <div className="field">
                  <label htmlFor="acc-name">Nome da conta</label>
                  <input
                    id="acc-name" value={name} onChange={(e) => setName(e.target.value)}
                    placeholder="ex.: Banco do Brasil, Caixa da secretaria"
                  />
                </div>
                <div className="field">
                  <label htmlFor="acc-kind">É banco ou caixa?</label>
                  <select id="acc-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="bank">Banco</option>
                    <option value="cash">Caixa (dinheiro físico)</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="acc-open">Saldo inicial (R$)</label>
                  <input
                    id="acc-open" type="number" step="0.01" placeholder="0,00"
                    value={opening} onChange={(e) => setOpening(e.target.value)}
                  />
                  <p className="field-help">quanto essa conta já tem hoje; deixe em branco se começa do zero</p>
                </div>
                {accountError && <p className="error-text" role="alert">{accountError}</p>}
                <button className="btn btn-primary" type="submit">Criar conta</button>
              </form>
            </Panel>
          </div>
          )}
        </section>
      ) : (
      <>
      {/* (a2) Alerta de severidade — largura cheia, acima da grade */}
      {severity === 'warn' && (
        <div className="tes-alert is-warn" role="status" aria-live="polite">
          <span className="tes-alert-ico" aria-hidden="true"><IconWarning size={20} /></span>
          <div className="tes-alert-body">
            <span className="tes-alert-title">Atenção: pelo caminho de agora, {troubleLabel} o dinheiro pode apertar.</span>
            <span className="tes-alert-do">Fique de olho. Vale revisar as saídas previstas ou reforçar uma entrada antes de lá.</span>
          </div>
        </div>
      )}
      {severity === 'critical' && (
        <div className="tes-alert is-critical" role="alert">
          <span className="tes-alert-ico" aria-hidden="true"><IconCritical size={20} /></span>
          <div className="tes-alert-body">
            <span className="tes-alert-title"><span className="tes-alert-badge">Urgente</span>O dinheiro não deve cobrir as saídas {troubleLabel || 'já agora'}.</span>
            <span className="tes-alert-do">O que fazer: segure saídas não essenciais e fale com a coordenação sobre uma entrada antes dessa data.</span>
          </div>
        </div>
      )}

      {/* Atalho de ação mais comum: registrar dízimo/oferta recebido — logo abaixo do alerta. */}
      <Link href="/dashboard/caixa" className="tes-cta">
        <span className="tes-cta-ico" aria-hidden="true"><IconCash size={22} /></span>
        <span className="tes-cta-main">
          <strong>Recebeu dízimo ou oferta?</strong>
          <span className="tes-cta-sub">Registre a entrada no Caixa</span>
        </span>
        <span className="tes-cta-go" aria-hidden="true"><IconArrowRight size={20} /></span>
      </Link>

      <div className="tes-grid">
      {/* Linha 1: herói (7/12) + painel de projeção (5/12) */}
      <div className="tes-row1">
        {/* (a) Herói — Saldo de toda a rede */}
        <section className="tes-hero rise rise-2">
          <div className="tes-hero-main">
            <div className="tes-hero-col">
              {mode === 'single' ? (
                <>
                  <div className="tes-hero-label">
                    {accounts[0].name}
                    <span className="tes-hero-kind">
                      <span aria-hidden="true">{accounts[0].kind === 'cash' ? <IconCash size={16} /> : <IconBank size={16} />}</span>
                      {accounts[0].kind === 'cash' ? 'Caixa' : 'Banco'}
                    </span>
                  </div>
                  <div className={`tes-hero-value ${severity === 'critical' ? 'is-critical' : ''}`}>
                    <span className="cur">R$</span>
                    {(accounts[0].balance ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="tes-hero-meaning">esse é todo o seu dinheiro hoje · atualizado {updatedAt || 'agora'}</div>
                </>
              ) : (
                <>
                  <div className="tes-hero-label">
                    Total em todas as contas
                    <TermHint term="saldoConsolidado" />
                  </div>
                  <div className={`tes-hero-value ${severity === 'critical' ? 'is-critical' : ''}`}>
                    <span className="cur">R$</span>
                    {(consolidated ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="tes-hero-meaning">
                    Somado de {accounts.length} contas · atualizado {updatedAt || 'agora'}
                  </div>
                  <ul className={`tes-breakdown${mode === 'crowded' ? ' is-scroll' : ''}`}>
                    {mode === 'crowded' && <li className="tes-bd-count" aria-hidden="true">{accounts.length} contas — role para ver todas</li>}
                    {accounts.map((a) => (
                      <li key={a.id}>
                        <span className="tes-bd-id">
                          <span className="tes-bd-ico" aria-hidden="true">{a.kind === 'cash' ? <IconCash size={16} /> : <IconBank size={16} />}</span>
                          <span className="tes-bd-type">{a.kind === 'cash' ? 'Caixa' : 'Banco'}</span>
                          <span className="tes-bd-name">{a.name}</span>
                        </span>
                        <strong>{brl(a.balance ?? 0)}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            {sparkValues.length >= 2 && (
              <div className="tes-hero-spark" aria-hidden="true">
                <Sparkline values={sparkValues} color={sparkColor} />
                <span className="tes-hero-spark-cap">90 dias</span>
              </div>
            )}
          </div>

          {/* Contexto do saldo: o que dá pra usar e onde o dinheiro está. */}
          <div className="tes-hero-context">
            <div className="tes-hc-item">
              <span className="tes-hc-label">
                Disponível para usar
                <TermHint term="disponivelLivre" />
              </span>
              <span className="tes-hc-value">{brl(freeToUse)}</span>
              <span className="tes-hc-sub">
                {committed > 0
                  ? <><strong>{brl(committed)}</strong> já comprometidos com contas a pagar</>
                  : 'nenhuma conta a pagar em aberto'}
              </span>
            </div>
            <div className="tes-hc-item">
              <span className="tes-hc-label">Onde está o dinheiro</span>
              <span className="tes-hc-value">
                {cashTotal === 0 ? 'Tudo no banco' : `${bankPct}% no banco`}
              </span>
              <span className="tes-hc-sub">
                {cashTotal === 0
                  ? 'nada em caixa físico'
                  : <>{cashPct}% em caixa físico · <strong>{brl(cashTotal)}</strong> em dinheiro</>}
              </span>
            </div>
          </div>
        </section>

        {/* (d) Projeção — sempre visível no painel direito */}
        <section className="tes-proj-panel rise rise-2" aria-label="Previsão dos próximos meses">
          <div className="home-sec-head">
            <h2>
              Próximos meses
              <TermHint term="dfc" />
            </h2>
          </div>
          {cfData.length === 0 ? (
            <p className="muted">
              Ainda não há dados suficientes para prever. Assim que houver entradas e saídas registradas, a
              previsão dos próximos meses aparece aqui.
            </p>
          ) : (
            <>
              <p className="tes-proj-lead">{projSentence}</p>
              <div className="tes-proj-kpi">
                <span className="k-label">
                  Estimativa daqui a 90 dias
                  <TermHint term="saldoProjetado" />
                </span>
                <span className={`k-value${projected90 < 0 ? ' is-critical' : ''}`}>
                  <span className="cur">R$</span>
                  {projected90.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  {projected90 < 0 && (
                    <span className="k-flag">
                      <span className="tes-alert-ico" aria-hidden="true"><IconCritical size={14} /></span>
                      Vai faltar
                    </span>
                  )}
                </span>
              </div>
              <div style={{ width: '100%', height: 220 }} aria-hidden="true">
                <ResponsiveContainer>
                  <BarChart data={cfData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--h-line)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--h-muted)' }} axisLine={{ stroke: 'var(--h-line)' }} tickLine={false} />
                    <YAxis tickFormatter={(v) => brlShort(Number(v))} tick={{ fontSize: 12, fill: 'var(--h-muted)' }} axisLine={false} tickLine={false} width={54} />
                    <Tooltip formatter={(v: number | string) => brl(Number(v))} contentStyle={{ borderRadius: 8, border: '1px solid var(--h-line)' }} />
                    <Bar dataKey="projected" name="Saldo estimado" radius={[4, 4, 0, 0]} maxBarSize={64} isAnimationActive animationDuration={700} animationEasing="ease-out">
                      {cfData.map((c) => (
                        <Cell key={c.horizonDays} fill={c.projected < 0 ? 'var(--color-danger)' : c.projected < consolidated * 0.1 ? 'var(--color-warning)' : 'var(--color-primary)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <button type="button" className="tes-proj-table-btn" onClick={() => setShowTable(true)}>
                Ver tabela detalhada
              </button>
              <Modal open={showTable} onClose={() => setShowTable(false)} title="Previsão dos próximos meses — tabela detalhada" size="xl">
                <p className="tes-proj-lead" style={{ marginBottom: '1rem' }}>{projSentence}</p>
                <table className="table tes-proj-modal-table">
                  <caption className="sr-only">Previsão de saldo para 30, 60 e 90 dias, com entradas e saídas estimadas.</caption>
                  <thead>
                    <tr>
                      <th scope="col">Daqui a</th>
                      <th scope="col" className="num">Saldo de hoje</th>
                      <th scope="col" className="num">Entradas</th>
                      <th scope="col" className="num">Saídas</th>
                      <th scope="col" className="num">Saldo estimado<TermHint term="saldoProjetado" /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {cfData.map((c) => (
                      <tr key={c.horizonDays}>
                        <td>{c.label}</td>
                        <td className="num">{brl(c.opening)}</td>
                        <td className="num val-pos">+{brl(c.expectedInflows)}</td>
                        <td className="num val-neg">−{brl(c.expectedOutflows)}</td>
                        <td className={`num${c.projected < 0 ? ' val-neg' : ''}`}><strong>{brl(c.projected)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Modal>
            </>
          )}
        </section>
      </div>

      {/* Linha 2: O que fazer aqui — Transferir (7/12) + coluna atalho/nova conta (5/12) */}
      <section className="home-sec rise rise-3">
        <div className="home-sec-head">
          <h2>O que fazer aqui</h2>
          <p>Anotar um dinheiro que passou de uma conta para outra, ou cadastrar uma nova conta.</p>
        </div>
        <div className={`tes-row3${accounts.length < 2 ? ' is-single' : ''}`}>
          {accounts.length >= 2 && (
          <Panel title="Registrar transferência entre contas">
            {/* Nota de natureza escritural: o Fidellis anota, não executa no banco. */}
            <p className="tes-note" role="note">
              <span className="tes-note-ico" aria-hidden="true"><IconInfo size={16} /></span>
              <span>Isto registra um movimento que você <strong>já fez no banco</strong>. O Fidellis não movimenta a sua conta bancária.</span>
            </p>

            {/* Atalhos de repasse recorrente: pré-preenchem o formulário num toque. */}
            {usableModels.length > 0 && (
              <div className="tes-models">
                <span className="tes-models-title">Repasses que você salvou</span>
                <ul className="tes-models-list">
                  {usableModels.map((m) => {
                    const mFrom = accounts.find((a) => a.id === m.fromId)?.name ?? '';
                    const mTo = accounts.find((a) => a.id === m.toId)?.name ?? '';
                    return (
                      <li key={m.id}>
                        <button type="button" className="tes-model-chip" onClick={() => applyModel(m)}>
                          <span className="tes-model-label">{m.label}</span>
                          <span className="tes-model-sub">{brl(m.amount)} · {mFrom} → {mTo}</span>
                        </button>
                        <button
                          type="button" className="tes-model-del"
                          onClick={() => removeModel(m.id)}
                          aria-label={`Remover o repasse salvo "${m.label}"`}
                        >
                          <IconClose size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <form onSubmit={reviewTransfer}>
              <div className="field">
                <label htmlFor="tr-from">Tirar de</label>
                <select id="tr-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
                  <option value="">Escolha a conta</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.id === toId}>{a.name}</option>
                  ))}
                </select>
                <p className="field-help">A conta de onde o dinheiro sai.</p>
              </div>
              <div className="field">
                <label htmlFor="tr-to">Colocar em</label>
                <select id="tr-to" value={toId} onChange={(e) => setToId(e.target.value)}>
                  <option value="">Escolha a conta</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.id === fromId}>{a.name}</option>
                  ))}
                </select>
                <p className="field-help">A conta que vai receber.</p>
              </div>
              <div className="field">
                <label htmlFor="tr-amt">Valor (R$)</label>
                <input
                  id="tr-amt" type="number" step="0.01" min="0.01"
                  value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)}
                />
              </div>

              {/* Preview "antes → depois": mostra como cada conta fica enquanto o valor é digitado. */}
              {showPreview && (
                <div className="tes-preview" aria-live="polite">
                  <span className="tes-preview-title">Como as contas ficam depois de registrar</span>
                  <div className={`tes-preview-row${fromBal - amountNum < 0 ? ' is-neg' : ''}`}>
                    <span className="tes-preview-name">{fromName}</span>
                    <span className="tes-preview-nums">
                      <span className="tes-preview-before">{brl(fromBal)}</span>
                      <span className="tes-preview-arrow" aria-hidden="true"><IconArrowRight size={15} /></span>
                      <span className="tes-preview-after">{brl(fromBal - amountNum)}</span>
                    </span>
                  </div>
                  <div className="tes-preview-row">
                    <span className="tes-preview-name">{toName}</span>
                    <span className="tes-preview-nums">
                      <span className="tes-preview-before">{brl(toBal)}</span>
                      <span className="tes-preview-arrow" aria-hidden="true"><IconArrowRight size={15} /></span>
                      <span className="tes-preview-after">{brl(toBal + amountNum)}</span>
                    </span>
                  </div>
                </div>
              )}

              {transferValidation && <p className="error-text" role="alert">{transferValidation}</p>}
              <button className="btn btn-primary" type="submit">Conferir antes de registrar</button>
            </form>

            {/* Passos da transferência (conferir → resultado) num modal amplo, em destaque. */}
            <Modal
              open={reviewing}
              onClose={closeTransfer}
              title={transferDone ? 'Transferência registrada' : 'Conferir antes de registrar'}
              size="lg"
            >
              {transferDone ? (
                <div className="tes-done" role="status" aria-live="polite">
                  <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
                  <p>{transferDone}</p>
                  {/* Oferece guardar como modelo reutilizável (repasse recorrente). */}
                  {modelSaved ? (
                    <p className="tes-model-ok" role="status">
                      <span className="tes-model-ok-ico" aria-hidden="true"><IconCheck size={18} /></span>
                      Repasse salvo. Da próxima vez ele aparece como atalho de um toque.
                    </p>
                  ) : (
                    <div className="tes-model-save">
                      <label htmlFor="tr-model">Faz esse repasse sempre? Salve para repetir num toque (opcional)</label>
                      <div className="tes-model-save-row">
                        <input
                          id="tr-model" value={modelName} onChange={(e) => setModelName(e.target.value)}
                          placeholder="ex.: Repasse mensal da secretaria"
                        />
                        <button className="btn btn-ghost" type="button" onClick={saveCurrentAsModel} disabled={!modelName.trim()}>
                          Salvar para repetir
                        </button>
                      </div>
                    </div>
                  )}
                  <button className="btn btn-primary" type="button" onClick={closeTransfer}>Fechar</button>
                </div>
              ) : (
                <div className="tes-confirm" role="group" aria-label="Conferir o registro da transferência">
                  <p className="tes-confirm-lead">
                    Você vai registrar <strong>{brl(Number(transferAmount))}</strong>{' '}
                    de <strong>{fromName}</strong> para <strong>{toName}</strong>. Isto apenas anota no Fidellis um
                    movimento que você já fez no banco — <strong>nenhum dinheiro é movimentado aqui</strong>. O total
                    da comunidade não muda.
                  </p>
                  {insufficient && (
                    <div className="tes-alert is-warn" role="status">
                      <span className="tes-alert-ico" aria-hidden="true"><IconWarning size={20} /></span>
                      <div className="tes-alert-body">
                        <span className="tes-alert-title">Esta conta ficará com saldo negativo: {fromName} tem {brl(fromBal)} e você está registrando {brl(Number(transferAmount))}.</span>
                        <span className="tes-alert-do">Dá para registrar assim, mas confira se o valor está certo ou se faltou registrar alguma entrada nessa conta.</span>
                      </div>
                    </div>
                  )}
                  {transferError && (
                    <div className="tes-alert is-critical" role="alert">
                      <span className="tes-alert-ico" aria-hidden="true"><IconCritical size={20} /></span>
                      <div className="tes-alert-body">
                        <span className="tes-alert-title">Não foi possível registrar a transferência.</span>
                        <span className="tes-alert-do">{transferError}</span>
                      </div>
                    </div>
                  )}
                  <div className="tes-confirm-actions">
                    <button className="btn btn-primary" type="button" onClick={confirmTransfer}>
                      {insufficient ? 'Registrar mesmo assim' : 'Confirmar registro'}
                    </button>
                    <button className="btn btn-ghost" type="button" onClick={closeTransfer}>Cancelar</button>
                  </div>
                </div>
              )}
            </Modal>

            {/* Referência: saldo de cada conta, para decidir de onde tirar sem subir a página. */}
            <div className="tes-tr-ref">
              <span className="tes-tr-ref-title">Saldo de cada conta, para consultar</span>
              <ul className="tes-tr-ref-list">
                {accounts.map((a) => (
                  <li key={a.id}>
                    <span className="tes-tr-ref-id">
                      <span className="tes-tr-ref-ico" aria-hidden="true">{a.kind === 'cash' ? <IconCash size={15} /> : <IconBank size={15} />}</span>
                      {a.name}
                    </span>
                    <strong>{brl(a.balance ?? 0)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
          )}

          <Panel title="Cadastrar uma conta nova" className="tes-newacc">
            <p className="field-help" style={{ marginTop: 0 }}>
              Use quando a comunidade abrir um banco ou começar um caixa que ainda não está aqui.
            </p>
            <form onSubmit={addAccount}>
              <div className="field">
                <OrganizationPicker token={token} value={organizationId} onChange={setOrganizationId} {...accountOwnerCopy} />
              </div>
              <div className="field">
                <label htmlFor="acc-name">Nome da conta</label>
                <input
                  id="acc-name" value={name} onChange={(e) => setName(e.target.value)}
                  placeholder="ex.: Banco do Brasil, Caixa da secretaria"
                />
              </div>
              <div className="field">
                <label htmlFor="acc-kind">É banco ou caixa?</label>
                <select id="acc-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="bank">Banco</option>
                  <option value="cash">Caixa (dinheiro físico)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="acc-open">Saldo inicial (R$)</label>
                <input
                  id="acc-open" type="number" step="0.01" placeholder="0,00"
                  value={opening} onChange={(e) => setOpening(e.target.value)}
                />
                <p className="field-help">quanto essa conta já tem hoje; deixe em branco se começa do zero</p>
              </div>
              {accountError && <p className="error-text" role="alert">{accountError}</p>}
              <button className="btn btn-primary" type="submit">Criar conta</button>
            </form>
          </Panel>
        </div>
      </section>
      </div>
      </>
      )}
    </div>
  );
}
