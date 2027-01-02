'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../components/Fiori';
import { Modal } from '../../components/Modal';
import { TermHint } from '../../components/TermHint';
import { IconArrowRight, IconBank, IconCash, IconCheck, IconInfo, IconWarning } from '../../components/icons';
import {
  closeCashSession, confirmDepositCashSession, deleteCashSession, depositCashSession, listCashSessions,
  listTreasuryAccounts, openCashSession, updateCashSession,
  ORIGIN_TYPES, PAYMENT_METHODS,
  type CashLine, type CashSession, type LoginResult, type OriginType, type TreasuryAccount,
} from '../../lib/api';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dt = (s: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const dateOnly = (s: string | null) => {
  if (!s) return '—';
  const [y, m, d] = s.split('T')[0].split('-');
  return d && m && y ? `${d}/${m}/${y}` : s;
};
const today = () => new Date().toISOString().slice(0, 10);
const LAUNCHER_ROLES = ['admin', 'coordinator'];

// Cédulas e moedas do real, para contar "valor × quantidade" sem somar de cabeça.
const NOTES = [200, 100, 50, 20, 10, 5, 2];
const COINS = [1, 0.5, 0.25, 0.1, 0.05];

const originLabel = (v: string) => ORIGIN_TYPES.find((o) => o.value === v)?.label ?? 'Coleta';
// Campanha se lança no módulo próprio (fora do fluxo de caixa) — não é origem desta tela.
const ORIGINS_SELECTABLE = ORIGIN_TYPES.filter((o) => o.value !== 'campaign');

// Um GUID (responsável vindo da API real) não é nome de gente; nesse caso mostramos só o "quando".
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i;
const actorName = (v: string | null) => (v && !UUID_RE.test(v) ? v : null);

// Mensagens de erro em linguagem clara.
const ERR = {
  load: 'Não conseguimos carregar o caixa agora. Verifique a conexão e tente de novo.',
  noCash: 'Escolha o caixa de onde veio o dinheiro.',
  nameRequired: 'Dê um nome de identificação para este caixa.',
  countPositive: 'Informe ao menos um valor recebido (em espécie, cartão ou PIX).',
  noDest: 'Escolha em qual conta do banco o cartão/PIX caiu.',
  noBank: 'Escolha a conta do banco para onde o dinheiro vai.',
  generic: 'Algo deu errado e a ação não foi concluída. Tente de novo em instantes.',
};

// Uma entrada só tem etapas de depósito se sobrou dinheiro EM ESPÉCIE (cartão/PIX já caem na conta).
const hasCash = (s: CashSession) => (s.countedAmount ?? 0) > 0;

type StepState = 'done' | 'current' | 'pending' | 'na';
interface Step { label: string; state: StepState; actor: string | null; at: string | null; note?: string }

// A jornada da entrada, na língua de quem usa — cada etapa com quem/quando (trilha de auditoria).
function journeyOf(s: CashSession): Step[] {
  const closed = s.status !== 'open';
  // Enquanto aberta não sabemos as formas: mostramos o roteiro completo (depósito como etapa a fazer).
  // Só depois de contada é que, sem espécie, as etapas de depósito viram "em conta".
  const cash = !closed || hasCash(s);
  const inTransit = s.depositStatus === 'in_transit';
  const confirmed = s.depositStatus === 'confirmed';
  const deposit: Step[] = cash
    ? [
        {
          label: 'Depósito registrado', actor: actorName(s.depositedBy), at: s.depositedAt,
          state: confirmed || inTransit ? 'done' : closed ? 'current' : 'pending',
          note: inTransit ? 'em trânsito — aguardando cair no banco' : undefined,
        },
        {
          label: 'Depósito confirmado no banco', actor: actorName(s.depositConfirmedBy), at: s.depositConfirmedAt,
          state: confirmed ? 'done' : inTransit ? 'current' : 'pending',
        },
      ]
    : [{ label: 'Cartão/PIX na conta', state: closed ? 'done' : 'pending', actor: null, at: s.closedAt, note: 'cai direto na conta — sem depósito' }];
  return [
    { label: 'Registrada', state: 'done', actor: actorName(s.openedBy), at: s.openedAt },
    { label: 'Contada e conferida', state: closed ? 'done' : 'current', actor: actorName(s.confirmedBy), at: s.closedAt },
    ...deposit,
  ];
}

function statusOf(s: CashSession): { label: string; tone: 'ok' | 'info' | 'warn' | 'attention'; at: string | null } {
  if (s.status === 'open') return { label: 'Em contagem', tone: 'warn', at: s.openedAt };
  if (!hasCash(s)) return { label: 'Concluída — em conta', tone: 'ok', at: s.closedAt };
  if (s.depositStatus === 'confirmed') return { label: 'Depósito confirmado', tone: 'ok', at: s.depositConfirmedAt };
  if (s.depositStatus === 'in_transit') return { label: 'Depósito em trânsito', tone: 'attention', at: s.depositedAt };
  return { label: 'Contada — falta depositar', tone: 'info', at: s.closedAt };
}

// Régua de progresso (acessível: o estado vem de texto + marca, nunca só da cor).
function Steps({ session }: { session: CashSession }) {
  const steps = journeyOf(session).filter((st) => st.state !== 'na');
  return (
    <ol className="cx-steps" aria-label="Etapas da entrada">
      {steps.map((st, i) => (
        <li key={st.label} className={`cx-step is-${st.state}`} aria-current={st.state === 'current' ? 'step' : undefined}>
          <span className="cx-step-mark" aria-hidden="true">{st.state === 'done' ? <IconCheck size={16} /> : i + 1}</span>
          <span className="cx-step-label">{st.label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function CaixaPage() {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<CashSession[]>([]);
  const [accounts, setAccounts] = useState<TreasuryAccount[]>([]);

  // Passo 1 — registrar a entrada (origem)
  const [cashAccountId, setCashAccountId] = useState('');
  const [eventLabel, setEventLabel] = useState('');
  const [originType, setOriginType] = useState<OriginType>('collection');
  const [originDate, setOriginDate] = useState(today());
  const [openDone, setOpenDone] = useState<string | null>(null);

  // Passo 2 — contar e conferir (por forma de recebimento)
  const [counting, setCounting] = useState<CashSession | null>(null);
  const [useDenom, setUseDenom] = useState(false);
  const [denomQty, setDenomQty] = useState<Record<string, string>>({});
  const [counted, setCounted] = useState('');
  const [otherOpen, setOtherOpen] = useState(false);
  const [credit, setCredit] = useState('');
  const [debit, setDebit] = useState('');
  const [pix, setPix] = useState('');
  const [destAccountId, setDestAccountId] = useState('');
  const [countDone, setCountDone] = useState<string | null>(null);

  // Passo 3 — depósito da espécie (fase 1: registrar)
  const [depositing, setDepositing] = useState<CashSession | null>(null);
  const [bankAccountId, setBankAccountId] = useState('');
  const [depositDone, setDepositDone] = useState<string | null>(null);

  // Passo 4 — confirmar que caiu no banco (fase 2)
  const [confirming, setConfirming] = useState<CashSession | null>(null);
  const [confirmDone, setConfirmDone] = useState<string | null>(null);

  // Trilha de auditoria (drill-down)
  const [timeline, setTimeline] = useState<CashSession | null>(null);

  // Editar / excluir a entrada ainda não contada
  const [editing, setEditing] = useState<CashSession | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editOrigin, setEditOrigin] = useState<OriginType>('collection');
  const [editDate, setEditDate] = useState(today());
  const [deleting, setDeleting] = useState<CashSession | null>(null);

  const canLaunch = !role || LAUNCHER_ROLES.includes(role);
  const cashAccounts = useMemo(() => accounts.filter((a) => a.kind === 'cash'), [accounts]);
  const bankAccounts = useMemo(() => accounts.filter((a) => a.kind === 'bank'), [accounts]);
  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const refresh = useCallback(async (t: string) => {
    try {
      const [ss, ac] = await Promise.all([listCashSessions(t), listTreasuryAccounts(t)]);
      setSessions(Array.isArray(ss) ? ss : []);
      setAccounts(Array.isArray(ac) ? ac : []);
    } catch { setError(ERR.load); }
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem('fidellis.session');
    if (raw) {
      const s = JSON.parse(raw) as LoginResult;
      setToken(s.accessToken);
      setRole(s.tenants.find((x) => x.slug === s.activeTenant)?.role);
      void refresh(s.accessToken);
    }
  }, [refresh]);

  // Auto-seleção do primeiro caixa/banco só quando nada está escolhido (não clobbera seleção — lição C).
  useEffect(() => {
    if (!cashAccountId && cashAccounts[0]) setCashAccountId(cashAccounts[0].id);
  }, [cashAccounts, cashAccountId]);
  useEffect(() => {
    if (!bankAccountId && bankAccounts[0]) setBankAccountId(bankAccounts[0].id);
    if (!destAccountId && bankAccounts[0]) setDestAccountId(bankAccounts[0].id);
  }, [bankAccounts, bankAccountId, destAccountId]);

  const openSession = sessions.find((s) => s.status === 'open') ?? null;
  const toDeposit = sessions.filter((s) => s.status !== 'open' && hasCash(s) && s.depositStatus === 'none');
  const toConfirm = sessions.filter((s) => s.depositStatus === 'in_transit');

  // Total por forma. Só a espécie é "conferida" na contagem; cartão/PIX são totais declarados.
  const denomTotal = useMemo(
    () => [...NOTES, ...COINS].reduce((acc, d) => acc + d * (Number(denomQty[String(d)] || 0) || 0), 0),
    [denomQty],
  );
  const num = (v: string) => Number((v || '').replace(',', '.')) || 0;
  const cashValue = useDenom ? denomTotal : num(counted);
  const creditV = num(credit);
  const debitV = num(debit);
  const pixV = num(pix);
  const nonCashTotal = creditV + debitV + pixV;
  const grandTotal = cashValue + nonCashTotal;
  const needDest = nonCashTotal > 0;

  function resetCounting() {
    setCounting(null); setUseDenom(false); setDenomQty({}); setCounted('');
    setOtherOpen(false); setCredit(''); setDebit(''); setPix(''); setCountDone(null);
  }

  async function submitOpen(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (!cashAccountId) return setError(ERR.noCash);
    if (!eventLabel.trim()) return setError(ERR.nameRequired);
    setError(null);
    try {
      await openCashSession(token, {
        accountId: cashAccountId, eventLabel: eventLabel.trim(),
        originType, originOccurredAt: originDate || undefined,
      });
      const label = eventLabel.trim();
      setEventLabel('');
      await refresh(token);
      setOpenDone(`"${label}" registrada. Quando terminar de recolher, clique em Contar e conferir.`);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  function startEdit(s: CashSession) {
    setError(null);
    setEditLabel(s.eventLabel ?? '');
    setEditOrigin((s.originType as OriginType) ?? 'collection');
    setEditDate(s.originOccurredAt ? s.originOccurredAt.slice(0, 10) : today());
    setEditing(s);
  }

  async function submitEdit() {
    if (!token || !editing) return;
    if (!editLabel.trim()) return setError(ERR.nameRequired);
    setError(null);
    try {
      await updateCashSession(token, editing.id, { eventLabel: editLabel.trim(), originType: editOrigin, originOccurredAt: editDate || undefined });
      setEditing(null);
      await refresh(token);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  async function submitDelete() {
    if (!token || !deleting) return;
    setError(null);
    try {
      await deleteCashSession(token, deleting.id);
      setDeleting(null);
      await refresh(token);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  async function submitCount() {
    if (!token || !counting) return;
    if (!(grandTotal > 0)) return setError(ERR.countPositive);
    if (needDest && !destAccountId) return setError(ERR.noDest);
    const lines: CashLine[] = [];
    if (cashValue > 0) lines.push({ entryType: 'offering', amount: cashValue, method: 'cash' });
    if (creditV > 0) lines.push({ entryType: 'offering', amount: creditV, method: 'credit_card' });
    if (debitV > 0) lines.push({ entryType: 'offering', amount: debitV, method: 'debit_card' });
    if (pixV > 0) lines.push({ entryType: 'offering', amount: pixV, method: 'pix' });
    setError(null);
    try {
      await closeCashSession(token, counting.id, {
        countedAmount: cashValue, lines, destinationAccountId: needDest ? destAccountId : undefined,
      });
      await refresh(token);
      const extra = nonCashTotal > 0
        ? ` ${brl(cashValue)} em espécie${cashValue > 0 ? ' (para depositar)' : ''} e ${brl(nonCashTotal)} em cartão/PIX (já na conta).`
        : '';
      setCountDone(`Contagem confirmada: ${brl(grandTotal)}.${extra}`);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  async function confirmDeposit() {
    if (!token || !depositing) return;
    if (!bankAccountId) return setError(ERR.noBank);
    setError(null);
    try {
      await depositCashSession(token, depositing.id, { bankAccountId });
      const amount = depositing.countedAmount ?? 0;
      const bank = accountName.get(bankAccountId) ?? 'o banco';
      await refresh(token);
      setDepositDone(`Depósito registrado: ${brl(amount)} a caminho de ${bank}. Ainda não está confirmado — quando aparecer no extrato, volte e confirme.`);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  async function submitConfirm() {
    if (!token || !confirming) return;
    setError(null);
    try {
      await confirmDepositCashSession(token, confirming.id);
      const amount = confirming.countedAmount ?? 0;
      await refresh(token);
      setConfirmDone(`Confirmado. ${brl(amount)} caiu no banco e a entrada está conciliada.`);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  function closeDeposit() { setDepositing(null); setDepositDone(null); }
  function closeConfirm() { setConfirming(null); setConfirmDone(null); }

  const entryName = (s: CashSession) => s.eventLabel || originLabel(s.originType);

  return (
    <div className="home-v2 portal caixa">
      <PageHeader
        title="Caixa"
        subtitle="O fluxo de caixa das coletas: registre a origem, conte por forma de recebimento e confira, e acompanhe a espécie até cair no banco."
      />

      {error && <p className="error-text" role="alert">{error}</p>}

      {/* Sucesso de registrar a entrada (modal). */}
      <Modal open={!!openDone} onClose={() => setOpenDone(null)} title="Entrada registrada" size="md">
        <div className="tes-done" role="status" aria-live="polite">
          <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
          <p>{openDone}</p>
          <button className="btn btn-primary" type="button" onClick={() => setOpenDone(null)}>Fechar</button>
        </div>
      </Modal>

      {/* ===== PASSO ATUAL (herói) ===== */}
      {openSession ? (
        <section className="cx-hero rise rise-2" aria-label="Entrada em andamento">
          <div className="cx-hero-head">
            <div>
              <span className="cx-hero-kicker">{originLabel(openSession.originType)} de agora</span>
              <h2>{openSession.eventLabel || 'Entrada'}</h2>
              <p className="cx-hero-sub">
                {openSession.originOccurredAt ? `${originLabel(openSession.originType)} de ${dateOnly(openSession.originOccurredAt)}. ` : ''}
                Terminou de recolher? Conte por forma de recebimento e confira para guardar o valor.
              </p>
            </div>
            <div className="cx-hero-actions">
              <button className="btn btn-primary cx-hero-cta" type="button" onClick={() => { setError(null); setCounting(openSession); }}>
                Contar e conferir
              </button>
              {canLaunch && (
                <div className="cx-hero-minor">
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => startEdit(openSession)}>Editar</button>
                  <button className="btn btn-ghost btn-sm cx-danger" type="button" onClick={() => { setError(null); setDeleting(openSession); }}>Excluir</button>
                </div>
              )}
            </div>
          </div>
          <Steps session={openSession} />
        </section>
      ) : cashAccounts.length === 0 ? (
        <section className="cx-hero is-empty rise rise-2">
          <span className="cx-hero-ico" aria-hidden="true"><IconCash size={40} /></span>
          <h2>Primeiro, crie um caixa</h2>
          <p>O caixa é onde você guarda o dinheiro em espécie (da secretaria, da sacristia). Crie um em <strong>Tesouraria</strong> e depois volte aqui para registrar a entrada.</p>
        </section>
      ) : (
        <section className="cx-hero is-start rise rise-2" aria-label="Registrar a entrada">
          <div className="cx-hero-grid">
            <div className="cx-hero-col-main">
              <span className="cx-hero-kicker">Começar</span>
              <h2>Registrar uma entrada</h2>
              <p className="cx-hero-sub">Recebeu o dinheiro de uma missa, evento ou campanha? Registre a origem para começar a contagem.</p>
              {canLaunch ? (
                <form className="cx-start-form" onSubmit={submitOpen}>
                  <div className="cx-row">
                    <div className="field" style={{ flex: '1 1 180px' }}>
                      <label htmlFor="cx-origin">De onde veio</label>
                      <select id="cx-origin" value={originType} onChange={(e) => setOriginType(e.target.value as OriginType)}>
                        {ORIGINS_SELECTABLE.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div className="field" style={{ flex: '1 1 160px' }}>
                      <label htmlFor="cx-date">Quando foi</label>
                      <input id="cx-date" type="date" value={originDate} max={today()} onChange={(e) => setOriginDate(e.target.value)} />
                      <p className="field-help">a data em que a arrecadação aconteceu</p>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="cx-ev">Identifique esse caixa <span className="field-opt">(Nome de identificação do caixa)</span></label>
                    <input id="cx-ev" placeholder="Ex.: Missa de domingo 10h" value={eventLabel} onChange={(e) => setEventLabel(e.target.value)} required />
                    <p className="field-help">dê um nome para reconhecer esta entrada na lista depois</p>
                  </div>
                  {cashAccounts.length > 1 && (
                    <div className="field">
                      <label htmlFor="cx-acc">Guardar em qual conta de caixa</label>
                      <select id="cx-acc" value={cashAccountId} onChange={(e) => setCashAccountId(e.target.value)}>
                        {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                      <p className="field-help">o caixa físico (da Tesouraria) onde o dinheiro fica guardado</p>
                    </div>
                  )}
                  <button className="btn btn-primary" type="submit">Registrar a entrada</button>
                </form>
              ) : (
                <p className="muted">Seu perfil não registra entradas. Fale com a coordenação.</p>
              )}
            </div>
            {/* Companheiro pedagógico: ensina a jornada e preenche a largura (gate de composição). */}
            <aside className="cx-guide" aria-label="Como funciona a entrada">
              <h3>Como funciona, passo a passo</h3>
              <ol className="cx-guide-steps">
                <li>
                  <span className="cx-guide-num is-now" aria-hidden="true">1</span>
                  <span className="cx-guide-txt"><strong>Registrar a entrada</strong>Você está aqui: diga de onde veio, quando foi e comece.</span>
                </li>
                <li>
                  <span className="cx-guide-num" aria-hidden="true">2</span>
                  <span className="cx-guide-txt"><strong>Contar e conferir</strong>Conte a espécie — cédula por cédula, se quiser — e some cartão e PIX. Confira com uma segunda pessoa.</span>
                </li>
                <li>
                  <span className="cx-guide-num" aria-hidden="true">3</span>
                  <span className="cx-guide-txt"><strong>Depositar a espécie</strong>Leve o dinheiro ao banco e registre. Cartão e PIX já caem na conta sozinhos.</span>
                </li>
                <li>
                  <span className="cx-guide-num" aria-hidden="true">4</span>
                  <span className="cx-guide-txt"><strong>Confirmar no banco</strong>Quando aparecer no extrato, confirme — aí a entrada está conciliada.</span>
                </li>
              </ol>
            </aside>
          </div>
        </section>
      )}

      {/* ===== Depósitos (ações contextuais por fase) ===== */}
      {(toDeposit.length > 0 || toConfirm.length > 0) && (
        <section className="cx-deposits rise rise-3" aria-label="Depósitos da espécie">
          {toDeposit.length > 0 && (
            <div className="cx-pending">
              <div className="cx-pending-head">
                <span className="cx-pending-ico" aria-hidden="true"><IconBank size={20} /></span>
                <span>{toDeposit.length === 1 ? 'Uma entrada já contada tem espécie para levar ao banco.' : `${toDeposit.length} entradas já contadas têm espécie para levar ao banco.`}</span>
              </div>
              <ul className="cx-pending-list">
                {toDeposit.map((s) => (
                  <li key={s.id}>
                    <span className="cx-pending-name">
                      {entryName(s)}
                      <span className="cx-pending-meta">{brl(s.countedAmount ?? 0)} em espécie · contada em {dt(s.closedAt)}</span>
                    </span>
                    <button className="btn btn-primary btn-sm" type="button" onClick={() => { setError(null); setDepositing(s); }}>
                      Registrar depósito
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {toConfirm.length > 0 && (
            <div className="cx-pending is-attention">
              <div className="cx-pending-head">
                <span className="cx-pending-ico cx-pulse" aria-hidden="true"><IconWarning size={20} /></span>
                <span>Depósito em trânsito: ainda <strong>não confirmado</strong> no banco. Quando cair no extrato, confirme.</span>
              </div>
              <ul className="cx-pending-list">
                {toConfirm.map((s) => (
                  <li key={s.id}>
                    <span className="cx-pending-name">
                      {entryName(s)}
                      <span className="cx-pending-meta">{brl(s.countedAmount ?? 0)} · registrado em {dt(s.depositedAt)}</span>
                    </span>
                    <button className="btn btn-primary btn-sm" type="button" onClick={() => { setError(null); setConfirming(s); }}>
                      Confirmar que caiu
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* ===== Histórico de entradas ===== */}
      <section className="home-sec rise rise-3">
        <div className="home-sec-head">
          <h2>Entradas</h2>
          <p>Todas as entradas registradas, com a etapa em que cada uma está. Clique em uma para ver a trilha completa.</p>
        </div>
        <div className="panel">
          {sessions.length === 0 ? (
            <p className="muted" style={{ padding: '1.25rem' }}>Nenhuma entrada ainda. Registre a primeira acima.</p>
          ) : (
            <table className="table">
              <thead><tr>
                <th scope="col">Entrada</th><th scope="col">Origem</th><th scope="col">Etapa</th>
                <th scope="col" className="num">Total</th><th scope="col">Atualizada</th><th scope="col"><span className="sr-only">Trilha</span></th>
              </tr></thead>
              <tbody>
                {sessions.map((s) => {
                  const st = statusOf(s);
                  const total = (s.countedAmount ?? 0) + s.amountCredit + s.amountDebit + s.amountPix;
                  return (
                    <tr key={s.id}>
                      <td>{s.eventLabel || '—'}</td>
                      <td>{originLabel(s.originType)}<br /><span className="muted" style={{ fontSize: '0.75rem' }}>{dateOnly(s.originOccurredAt)}</span></td>
                      <td><span className={`badge ${st.tone === 'attention' ? 'warn cx-badge-attention' : st.tone}`}>
                        {st.tone === 'attention' && <span className="cx-pulse" aria-hidden="true"><IconWarning size={13} /></span>}
                        {st.label}
                      </span></td>
                      <td className="num">{s.status === 'open' ? '—' : brl(total)}</td>
                      <td className="muted">{s.status === 'open' ? 'em andamento' : dt(st.at)}</td>
                      <td><button className="btn btn-ghost btn-sm" type="button" onClick={() => setTimeline(s)}>Ver trilha</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* ===== Modal: contar e conferir (por forma) ===== */}
      <Modal open={!!counting} onClose={resetCounting} title={countDone ? 'Contagem confirmada' : 'Contar e conferir'} size="lg">
        {countDone ? (
          <div className="tes-done" role="status" aria-live="polite">
            <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
            <p>{countDone}</p>
            <button className="btn btn-primary" type="button" onClick={resetCounting}>Fechar</button>
          </div>
        ) : counting && (
          <div className="cx-count">
            {/* Conferência a dois — pedagogia do controle interno. */}
            <p className="tes-note" role="note">
              <span className="tes-note-ico" aria-hidden="true"><IconWarning size={16} /></span>
              <span>
                Boa prática: <strong>uma pessoa conta e outra confere</strong> o dinheiro junto
                <TermHint term="conferenciaDois" />. Protege quem cuida do caixa.
              </span>
            </p>

            <h4 className="cx-sec-title">Dinheiro em espécie</h4>
            <div className="cx-how">
              <span className="cx-how-label" id="cx-how-label">Como você quer contar a espécie? Escolha uma opção:</span>
              <div className="cx-count-toggle" role="radiogroup" aria-labelledby="cx-how-label">
                <button type="button" role="radio" aria-checked={!useDenom} className={`cx-seg ${!useDenom ? 'is-on' : ''}`} onClick={() => setUseDenom(false)}>
                  <span className="cx-seg-title">Já sei o total</span>
                  <span className="cx-seg-sub">digito o valor contado</span>
                </button>
                <button type="button" role="radio" aria-checked={useDenom} className={`cx-seg ${useDenom ? 'is-on' : ''}`} onClick={() => setUseDenom(true)}>
                  <span className="cx-seg-title">Contar cédula por cédula</span>
                  <span className="cx-seg-sub">o sistema soma para mim</span>
                </button>
              </div>
            </div>

            {useDenom ? (
              <div className="cx-denoms">
                <p className="field-help" style={{ marginTop: 0 }}>Digite quantas de cada; o total soma sozinho — você não precisa fazer conta.</p>
                <div className="cx-denom-grid">
                  {[...NOTES, ...COINS].map((d) => {
                    const qty = Number(denomQty[String(d)] || 0) || 0;
                    return (
                      <div className="cx-denom" key={d}>
                        <span className="cx-denom-face">{brl(d)}</span>
                        <span className="cx-denom-x" aria-hidden="true">×</span>
                        <input
                          type="number" min="0" step="1" inputMode="numeric"
                          aria-label={`Quantas de ${brl(d)}`}
                          value={denomQty[String(d)] ?? ''}
                          onChange={(e) => setDenomQty({ ...denomQty, [String(d)]: e.target.value })}
                        />
                        <span className="cx-denom-sub">{brl(d * qty)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="field cx-counted-field">
                <label htmlFor="cx-counted">Quanto você contou em espécie (R$)</label>
                <div className="cx-money">
                  <span className="cx-money-cur" aria-hidden="true">R$</span>
                  <input
                    id="cx-counted" type="text" inputMode="decimal" placeholder="0,00"
                    value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d.,]/g, ''))} autoFocus
                  />
                </div>
              </div>
            )}

            {/* Outras formas — revelação progressiva (a maioria das coletas é só espécie). */}
            <details className="cx-split" open={otherOpen} onToggle={(e) => setOtherOpen((e.target as HTMLDetailsElement).open)}>
              <summary>Recebeu também em cartão ou PIX?</summary>
              <p className="field-help">Some aqui o que entrou pela maquininha e por PIX. Esse dinheiro <strong>já cai na conta</strong> — não passa pelo depósito.</p>
              <div className="cx-forms">
                <div className="cx-form-row">
                  <label htmlFor="cx-credit">{PAYMENT_METHODS[1].label}</label>
                  <div className="cx-money"><span className="cx-money-cur" aria-hidden="true">R$</span>
                    <input id="cx-credit" type="text" inputMode="decimal" placeholder="0,00" value={credit} onChange={(e) => setCredit(e.target.value.replace(/[^\d.,]/g, ''))} /></div>
                </div>
                <div className="cx-form-row">
                  <label htmlFor="cx-debit">{PAYMENT_METHODS[2].label}</label>
                  <div className="cx-money"><span className="cx-money-cur" aria-hidden="true">R$</span>
                    <input id="cx-debit" type="text" inputMode="decimal" placeholder="0,00" value={debit} onChange={(e) => setDebit(e.target.value.replace(/[^\d.,]/g, ''))} /></div>
                </div>
                <div className="cx-form-row">
                  <label htmlFor="cx-pix">{PAYMENT_METHODS[3].label}</label>
                  <div className="cx-money"><span className="cx-money-cur" aria-hidden="true">R$</span>
                    <input id="cx-pix" type="text" inputMode="decimal" placeholder="0,00" value={pix} onChange={(e) => setPix(e.target.value.replace(/[^\d.,]/g, ''))} /></div>
                </div>
              </div>
              {needDest && (
                <div className="field" style={{ marginTop: '0.8rem' }}>
                  <label htmlFor="cx-dest">Em qual conta do banco o cartão/PIX caiu</label>
                  <select id="cx-dest" value={destAccountId} onChange={(e) => setDestAccountId(e.target.value)}>
                    <option value="">Escolha a conta</option>
                    {bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <p className="field-help">é onde o dinheiro da maquininha/PIX é depositado — serve para conferir com o extrato depois</p>
                </div>
              )}
            </details>

            <div className="cx-total" aria-live="polite">
              <span>Total da entrada</span>
              <strong>{brl(grandTotal)}</strong>
            </div>
            {nonCashTotal > 0 && (
              <p className="cx-total-break" aria-live="polite">
                {brl(cashValue)} em espécie{cashValue > 0 ? ' (vai para depósito)' : ''} · {brl(nonCashTotal)} em cartão/PIX (já na conta)
              </p>
            )}

            <div className="cx-count-actions">
              <button className="btn btn-primary" type="button" onClick={submitCount} disabled={!(grandTotal > 0) || (needDest && !destAccountId)}>
                Confirmar a contagem
              </button>
              <button className="btn btn-ghost" type="button" onClick={resetCounting}>Cancelar</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal: registrar depósito (fase 1) ===== */}
      <Modal open={!!depositing} onClose={closeDeposit} title={depositDone ? 'Depósito registrado' : 'Registrar depósito'} size="md">
        {depositDone ? (
          <div className="tes-done" role="status" aria-live="polite">
            <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
            <p>{depositDone}</p>
            <button className="btn btn-primary" type="button" onClick={closeDeposit}>Fechar</button>
          </div>
        ) : depositing && (
          <div className="tes-confirm" role="group" aria-label="Registrar depósito">
            <p className="tes-note" role="note">
              <span className="tes-note-ico" aria-hidden="true"><IconInfo size={16} /></span>
              <span>Isto <strong>registra</strong> o depósito que você fez (ou vai fazer) no banco. O Fidellis não movimenta sua conta: ele anota para bater com o extrato depois.</span>
            </p>
            <p className="tes-confirm-lead">
              Você vai registrar o depósito de <strong>{brl(depositing.countedAmount ?? 0)}</strong> em espécie de{' '}
              <strong>{depositing.eventLabel || 'este caixa'}</strong>: o dinheiro sai do caixa e fica <strong>em trânsito</strong> até você confirmar que caiu.
            </p>
            <div className="field">
              <label htmlFor="cx-bank">Para qual conta do banco</label>
              <select id="cx-bank" value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)}>
                <option value="">Escolha a conta</option>
                {bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <p className="field-help">a conta do banco para onde você leva o dinheiro da espécie</p>
            </div>
            <div className="cx-count-actions">
              <button className="btn btn-primary" type="button" onClick={confirmDeposit} disabled={!bankAccountId}>
                Registrar depósito <IconArrowRight size={16} />
              </button>
              <button className="btn btn-ghost" type="button" onClick={closeDeposit}>Cancelar</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal: confirmar depósito (fase 2) ===== */}
      <Modal open={!!confirming} onClose={closeConfirm} title={confirmDone ? 'Depósito confirmado' : 'Confirmar que caiu no banco'} size="md">
        {confirmDone ? (
          <div className="tes-done" role="status" aria-live="polite">
            <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
            <p>{confirmDone}</p>
            <button className="btn btn-primary" type="button" onClick={closeConfirm}>Fechar</button>
          </div>
        ) : confirming && (
          <div className="tes-confirm" role="group" aria-label="Confirmar depósito">
            <p className="tes-note" role="note">
              <span className="tes-note-ico" aria-hidden="true"><IconInfo size={16} /></span>
              <span>Confirme <strong>só depois</strong> de ver o valor no extrato do banco. É a conferência (conciliação<TermHint term="conciliacao" />) que fecha a entrada.</span>
            </p>
            <p className="tes-confirm-lead">
              Confirmar que os <strong>{brl(confirming.countedAmount ?? 0)}</strong> de{' '}
              <strong>{confirming.eventLabel || 'este caixa'}</strong>, registrados em {dt(confirming.depositedAt)}, já caíram no banco?
            </p>
            <div className="cx-count-actions">
              <button className="btn btn-primary" type="button" onClick={submitConfirm}>
                Sim, caiu no banco <IconCheck size={16} />
              </button>
              <button className="btn btn-ghost" type="button" onClick={closeConfirm}>Ainda não</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal: editar entrada (antes da contagem) ===== */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar entrada" size="md">
        {editing && (
          <div className="cx-edit">
            <p className="field-help" style={{ marginTop: 0 }}>Você pode ajustar ou corrigir esta entrada enquanto ela ainda não foi contada.</p>
            <div className="field">
              <label htmlFor="cx-ed-label">Identifique esse caixa <span className="field-opt">(Nome de identificação do caixa)</span></label>
              <input id="cx-ed-label" value={editLabel} onChange={(e) => setEditLabel(e.target.value)} placeholder="Ex.: Missa de domingo 10h" required />
            </div>
            <div className="cx-row">
              <div className="field" style={{ flex: '1 1 180px' }}>
                <label htmlFor="cx-ed-origin">De onde veio</label>
                <select id="cx-ed-origin" value={editOrigin} onChange={(e) => setEditOrigin(e.target.value as OriginType)}>
                  {ORIGINS_SELECTABLE.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="field" style={{ flex: '1 1 160px' }}>
                <label htmlFor="cx-ed-date">Quando foi</label>
                <input id="cx-ed-date" type="date" value={editDate} max={today()} onChange={(e) => setEditDate(e.target.value)} />
              </div>
            </div>
            <div className="cx-count-actions">
              <button className="btn btn-primary" type="button" onClick={submitEdit} disabled={!editLabel.trim()}>Salvar alterações</button>
              <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal: excluir entrada (antes da contagem) ===== */}
      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Excluir entrada" size="md">
        {deleting && (
          <div className="tes-confirm" role="group" aria-label="Excluir entrada">
            <p className="tes-note" role="note">
              <span className="tes-note-ico" aria-hidden="true"><IconWarning size={16} /></span>
              <span>Esta entrada ainda <strong>não foi contada</strong> — nada foi lançado. Excluir é seguro e não deixa registro no razão.</span>
            </p>
            <p className="tes-confirm-lead">
              Tem certeza que quer excluir <strong>{deleting.eventLabel || 'esta entrada'}</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="cx-count-actions">
              <button className="btn btn-danger" type="button" onClick={submitDelete}>Sim, excluir</button>
              <button className="btn btn-ghost" type="button" onClick={() => setDeleting(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal: trilha de auditoria (drill-down) ===== */}
      <Modal open={!!timeline} onClose={() => setTimeline(null)} title="Trilha da entrada" size="md">
        {timeline && (
          <div className="cx-trail">
            <p className="cx-trail-head">
              <strong>{timeline.eventLabel || originLabel(timeline.originType)}</strong>
              <span className="muted"> · {originLabel(timeline.originType)} de {dateOnly(timeline.originOccurredAt)}</span>
            </p>
            {(timeline.amountCredit > 0 || timeline.amountDebit > 0 || timeline.amountPix > 0) && (
              <p className="cx-trail-forms muted">
                Formas: {brl(timeline.countedAmount ?? 0)} espécie · {brl(timeline.amountCredit)} crédito · {brl(timeline.amountDebit)} débito · {brl(timeline.amountPix)} PIX
              </p>
            )}
            <ol className="cx-trail-list">
              {journeyOf(timeline).map((st) => (
                <li key={st.label} className={`cx-trail-item is-${st.state}`}>
                  <span className="cx-trail-mark" aria-hidden="true">{st.state === 'done' ? <IconCheck size={14} /> : ''}</span>
                  <span className="cx-trail-body">
                    <span className="cx-trail-label">{st.label}</span>
                    <span className="cx-trail-meta">
                      {st.state === 'done'
                        ? <>{dt(st.at)}{st.actor ? ` · ${st.actor}` : ''}{st.note ? ` · ${st.note}` : ''}</>
                        : st.state === 'current' ? <span className="cx-trail-wait">{st.note ?? 'a fazer'}</span>
                        : <span className="cx-trail-wait">{st.note ?? 'ainda não'}</span>}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="cx-count-actions">
              <button className="btn btn-ghost" type="button" onClick={() => setTimeline(null)}>Fechar</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
