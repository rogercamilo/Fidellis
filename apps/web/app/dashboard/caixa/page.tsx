'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../components/Fiori';
import { Modal } from '../../components/Modal';
import { TermHint } from '../../components/TermHint';
import { IconArrowRight, IconBank, IconCash, IconCheck, IconWarning } from '../../components/icons';
import {
  closeCashSession, createManualEntry, depositCashSession, listCashSessions, listTreasuryAccounts, openCashSession,
  ENTRY_TYPES, type CashLine, type CashSession, type EntryType, type LoginResult, type TreasuryAccount,
} from '../../lib/api';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dt = (s: string | null) => (s ? new Date(s).toLocaleString('pt-BR') : '—');
const LAUNCHER_ROLES = ['admin', 'coordinator'];

// Cédulas e moedas do real, para contar "valor × quantidade" sem somar de cabeça.
const NOTES = [200, 100, 50, 20, 10, 5, 2];
const COINS = [1, 0.5, 0.25, 0.1, 0.05];

// Mensagens de erro em linguagem clara.
const ERR = {
  load: 'Não conseguimos carregar o caixa agora. Verifique a conexão e tente de novo.',
  noCash: 'Escolha o caixa de onde veio o dinheiro.',
  countPositive: 'Informe quanto você contou (um valor maior que zero).',
  splitMismatch: 'A soma de dízimo + oferta + doação precisa bater com o total contado.',
  meAccount: 'Escolha onde o dinheiro entrou.',
  mePositive: 'Informe um valor maior que zero.',
  noBank: 'Escolha a conta do banco para onde o dinheiro vai.',
  generic: 'Algo deu errado e a ação não foi concluída. Tente de novo em instantes.',
};

// A jornada do caixa, na língua de quem usa. O "estado" de cada coleta anda por aqui.
const STEPS = ['Registrada', 'Em contagem', 'Contada e conferida', 'Depositada'];
function stepStateOf(i: number, s: CashSession): 'done' | 'current' | 'pending' {
  const deposited = !!s.depositedMovementId;
  const closed = s.status !== 'open';
  if (deposited) return 'done';
  if (closed) return i <= 2 ? 'done' : 'current'; // falta só depositar
  return i === 0 ? 'done' : i === 1 ? 'current' : 'pending'; // aberta: em contagem
}
function statusLabel(s: CashSession): string {
  if (s.depositedMovementId) return 'Depositada';
  if (s.status !== 'open') return 'Contada e conferida';
  return 'Em contagem';
}

// Régua de progresso da coleta (acessível: o estado vem de texto, não só da cor).
function Steps({ session }: { session: CashSession }) {
  return (
    <ol className="cx-steps" aria-label="Etapas da coleta">
      {STEPS.map((label, i) => {
        const st = stepStateOf(i, session);
        return (
          <li key={label} className={`cx-step is-${st}`} aria-current={st === 'current' ? 'step' : undefined}>
            <span className="cx-step-mark" aria-hidden="true">{st === 'done' ? <IconCheck size={16} /> : i + 1}</span>
            <span className="cx-step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function CaixaPage() {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<CashSession[]>([]);
  const [accounts, setAccounts] = useState<TreasuryAccount[]>([]);

  // Passo 1 — registrar a coleta
  const [cashAccountId, setCashAccountId] = useState('');
  const [eventLabel, setEventLabel] = useState('');
  const [openDone, setOpenDone] = useState<string | null>(null);

  // Passo 2 — contar e conferir
  const [counting, setCounting] = useState<CashSession | null>(null);
  const [useDenom, setUseDenom] = useState(false);
  const [denomQty, setDenomQty] = useState<Record<string, string>>({});
  const [counted, setCounted] = useState('');
  const [splitOpen, setSplitOpen] = useState(false);
  const [tithe, setTithe] = useState('');
  const [offering, setOffering] = useState('');
  const [donation, setDonation] = useState('');
  const [countDone, setCountDone] = useState<string | null>(null);

  // Passo 3 — depositar
  const [depositing, setDepositing] = useState<CashSession | null>(null);
  const [bankAccountId, setBankAccountId] = useState('');
  const [depositDone, setDepositDone] = useState<string | null>(null);

  // Secundário — dinheiro que chegou por fora
  const [meAccountId, setMeAccountId] = useState('');
  const [meAmount, setMeAmount] = useState('');
  const [meType, setMeType] = useState<EntryType>('donation');
  const [meDonor, setMeDonor] = useState('');
  const [meMsg, setMeMsg] = useState<string | null>(null);

  const canLaunch = !role || LAUNCHER_ROLES.includes(role);
  const cashAccounts = useMemo(() => accounts.filter((a) => a.kind === 'cash'), [accounts]);
  const bankAccounts = useMemo(() => accounts.filter((a) => a.kind === 'bank'), [accounts]);
  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const refresh = useCallback(async (t: string) => {
    try {
      const [ss, ac] = await Promise.all([listCashSessions(t), listTreasuryAccounts(t)]);
      setSessions(Array.isArray(ss) ? ss : []);
      setAccounts(Array.isArray(ac) ? ac : []);
      setCashAccountId((prev) => prev || ac.find((a) => a.kind === 'cash')?.id || '');
      setBankAccountId((prev) => prev || ac.find((a) => a.kind === 'bank')?.id || '');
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

  const openSession = sessions.find((s) => s.status === 'open') ?? null;
  const toDeposit = sessions.filter((s) => s.status !== 'open' && !s.depositedMovementId);

  // Total contado: soma das cédulas/moedas quando se conta por denominação; senão, o digitado.
  const denomTotal = useMemo(
    () => [...NOTES, ...COINS].reduce((acc, d) => acc + d * (Number(denomQty[String(d)] || 0) || 0), 0),
    [denomQty],
  );
  const countedValue = useDenom ? denomTotal : Number((counted || '').replace(',', '.')) || 0;
  const splitSum = [tithe, offering, donation].reduce((a, v) => a + (Number((v || '').replace(',', '.')) || 0), 0);
  const splitMismatch = splitOpen && splitSum > 0 && Math.abs(splitSum - countedValue) > 0.005;

  function resetCounting() {
    setCounting(null); setUseDenom(false); setDenomQty({}); setCounted('');
    setSplitOpen(false); setTithe(''); setOffering(''); setDonation(''); setCountDone(null);
  }

  async function submitOpen(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (!cashAccountId) return setError(ERR.noCash);
    setError(null);
    try {
      await openCashSession(token, { accountId: cashAccountId, eventLabel: eventLabel || undefined });
      const label = eventLabel;
      setEventLabel('');
      await refresh(token);
      setOpenDone(label ? `Coleta "${label}" registrada. Quando terminar de contar, clique em Contar e conferir.` : 'Coleta registrada. Quando terminar de contar, clique em Contar e conferir.');
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  async function submitCount() {
    if (!token || !counting) return;
    if (!(countedValue > 0)) return setError(ERR.countPositive);
    const num = (v: string) => Number((v || '').replace(',', '.')) || 0;
    const raw: { entryType: EntryType; amount: number }[] = [
      { entryType: 'tithe', amount: num(tithe) },
      { entryType: 'offering', amount: num(offering) },
      { entryType: 'donation', amount: num(donation) },
    ];
    const lines: CashLine[] = splitOpen ? raw.filter((l) => l.amount > 0) : [];
    if (lines.length > 0 && Math.abs(splitSum - countedValue) > 0.005) return setError(ERR.splitMismatch);
    setError(null);
    try {
      await closeCashSession(token, counting.id, { countedAmount: countedValue, lines: lines.length ? lines : undefined });
      await refresh(token);
      setCountDone(`Contagem confirmada: ${brl(countedValue)}. Quando for ao banco, é só depositar.`);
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
      setDepositDone(`Pronto. ${brl(amount)} saiu do caixa e entrou em ${bank}.`);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const value = Number((meAmount || '').replace(',', '.'));
    if (!meAccountId) return setError(ERR.meAccount);
    if (!(value > 0)) return setError(ERR.mePositive);
    setError(null); setMeMsg(null);
    try {
      await createManualEntry(token, { treasuryAccountId: meAccountId, amount: value, entryType: meType, donorName: meDonor || undefined });
      setMeAmount(''); setMeDonor('');
      setMeMsg('Anotado. O valor já entrou na conta escolhida.');
      setTimeout(() => setMeMsg(null), 3000);
      await refresh(token);
    } catch (err) { setError(err instanceof Error ? err.message : ERR.generic); }
  }

  function closeDeposit() { setDepositing(null); setDepositDone(null); }

  return (
    <div className="home-v2 portal caixa">
      <PageHeader
        title="Caixa"
        subtitle="O dinheiro da coleta: registre, conte e confira, e deposite no banco."
      />

      {error && <p className="error-text" role="alert">{error}</p>}

      {/* Sucesso de registrar a coleta (modal). */}
      <Modal open={!!openDone} onClose={() => setOpenDone(null)} title="Coleta registrada" size="md">
        <div className="tes-done" role="status" aria-live="polite">
          <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
          <p>{openDone}</p>
          <button className="btn btn-primary" type="button" onClick={() => setOpenDone(null)}>Fechar</button>
        </div>
      </Modal>

      {/* ===== PASSO ATUAL (herói) ===== */}
      {openSession ? (
        <section className="cx-hero rise rise-2" aria-label="Coleta em andamento">
          <div className="cx-hero-head">
            <div>
              <span className="cx-hero-kicker">Coleta de agora</span>
              <h2>{openSession.eventLabel || accountName.get(openSession.accountId) || 'Coleta'}</h2>
              <p className="cx-hero-sub">
                No caixa {accountName.get(openSession.accountId) ?? '—'}. Terminou de recolher o dinheiro?
                Conte e confira para guardar o valor da coleta.
              </p>
            </div>
            <button className="btn btn-primary cx-hero-cta" type="button" onClick={() => { setError(null); setCounting(openSession); }}>
              Contar e conferir
            </button>
          </div>
          <Steps session={openSession} />
        </section>
      ) : cashAccounts.length === 0 ? (
        <section className="cx-hero is-empty rise rise-2">
          <span className="cx-hero-ico" aria-hidden="true"><IconCash size={40} /></span>
          <h2>Primeiro, crie um caixa</h2>
          <p>O caixa é onde você guarda o dinheiro em espécie (da secretaria, da sacristia). Crie um em <strong>Tesouraria</strong> e depois volte aqui para registrar a coleta.</p>
        </section>
      ) : (
        <section className="cx-hero is-start rise rise-2" aria-label="Registrar a coleta">
          <div className="cx-hero-grid">
            <div className="cx-hero-col-main">
              <span className="cx-hero-kicker">Começar</span>
              <h2>Registrar a coleta de hoje</h2>
              <p className="cx-hero-sub">Recebeu o dinheiro da missa? Registre a coleta para começar a contagem.</p>
              {canLaunch ? (
                <form className="cx-start-form" onSubmit={submitOpen}>
                  {cashAccounts.length > 1 && (
                    <div className="field">
                      <label htmlFor="cx-acc">De qual caixa</label>
                      <select id="cx-acc" value={cashAccountId} onChange={(e) => setCashAccountId(e.target.value)}>
                        {cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="field">
                    <label htmlFor="cx-ev">Qual missa ou evento? <span className="field-opt">(opcional)</span></label>
                    <input id="cx-ev" placeholder="Ex.: Missa de domingo 10h" value={eventLabel} onChange={(e) => setEventLabel(e.target.value)} />
                    <p className="field-help">ajuda a reconhecer esta coleta na lista depois</p>
                  </div>
                  <button className="btn btn-primary" type="submit">Registrar a coleta</button>
                </form>
              ) : (
                <p className="muted">Seu perfil não registra coletas. Fale com a coordenação.</p>
              )}
            </div>
            {/* Companheiro pedagógico: ensina a jornada e preenche a largura (gate de composição). */}
            <aside className="cx-guide" aria-label="Como funciona a coleta">
              <h3>Como funciona, passo a passo</h3>
              <ol className="cx-guide-steps">
                <li>
                  <span className="cx-guide-num is-now" aria-hidden="true">1</span>
                  <span className="cx-guide-txt"><strong>Registrar a coleta</strong>Você está aqui: dê um nome e comece a contagem.</span>
                </li>
                <li>
                  <span className="cx-guide-num" aria-hidden="true">2</span>
                  <span className="cx-guide-txt"><strong>Contar e conferir</strong>Conte o dinheiro — cédula por cédula, se quiser — e confira com uma segunda pessoa.</span>
                </li>
                <li>
                  <span className="cx-guide-num" aria-hidden="true">3</span>
                  <span className="cx-guide-txt"><strong>Depositar no banco</strong>Quando levar o dinheiro ao banco, anote aqui que depositou.</span>
                </li>
              </ol>
            </aside>
          </div>
        </section>
      )}

      {/* ===== Falta depositar (ação contextual, só quando há coleta conferida) ===== */}
      {toDeposit.length > 0 && (
        <section className="cx-pending rise rise-3" aria-label="Coletas prontas para depositar">
          <div className="cx-pending-head">
            <span className="cx-pending-ico" aria-hidden="true"><IconBank size={20} /></span>
            <span>{toDeposit.length === 1 ? 'Uma coleta já contada espera o depósito no banco.' : `${toDeposit.length} coletas já contadas esperam o depósito no banco.`}</span>
          </div>
          <ul className="cx-pending-list">
            {toDeposit.map((s) => (
              <li key={s.id}>
                <span className="cx-pending-name">
                  {s.eventLabel || accountName.get(s.accountId) || 'Coleta'}
                  <span className="cx-pending-meta">{brl(s.countedAmount ?? 0)} · contada em {dt(s.closedAt)}</span>
                </span>
                <button className="btn btn-primary btn-sm" type="button" onClick={() => { setError(null); setDepositing(s); }}>
                  Depositar no banco
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ===== Histórico de coletas ===== */}
      <section className="home-sec rise rise-3">
        <div className="home-sec-head">
          <h2>Coletas</h2>
          <p>Todas as coletas registradas, com em que etapa cada uma está.</p>
        </div>
        <div className="panel">
          {sessions.length === 0 ? (
            <p className="muted" style={{ padding: '1.25rem' }}>Nenhuma coleta ainda. Registre a primeira acima.</p>
          ) : (
            <table className="table">
              <thead><tr><th scope="col">Coleta</th><th scope="col">Etapa</th><th scope="col" className="num">Contado</th><th scope="col">Quando</th></tr></thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>{s.eventLabel || accountName.get(s.accountId) || '—'}<br /><span className="muted" style={{ fontSize: '0.75rem' }}>{accountName.get(s.accountId) ?? '—'}</span></td>
                    <td>
                      <span className={`badge ${s.depositedMovementId ? 'ok' : s.status === 'open' ? 'warn' : 'info'}`}>{statusLabel(s)}</span>
                    </td>
                    <td className="num">{s.countedAmount != null ? brl(s.countedAmount) : '—'}</td>
                    <td className="muted">{s.status === 'open' ? 'em andamento' : dt(s.closedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* ===== Secundário: dinheiro que chegou por fora (recolhido) ===== */}
      {canLaunch && (
        <details className="cx-extra rise rise-3">
          <summary>Anotar um dinheiro que entrou fora da coleta</summary>
          <div className="cx-extra-body">
            <p className="field-help" style={{ marginTop: 0 }}>
              Para quando um dízimo ou doação entra sem ser na coleta nem pela maquininha — por exemplo, uma
              transferência direta na conta. {meMsg && <span className="badge ok" style={{ marginLeft: 8 }}>{meMsg}</span>}
            </p>
            <form onSubmit={submitManual}>
              <div className="field">
                <label htmlFor="me-acc">Onde o dinheiro entrou</label>
                <select id="me-acc" value={meAccountId} onChange={(e) => setMeAccountId(e.target.value)} required>
                  <option value="">—</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind === 'cash' ? 'caixa' : 'banco'})</option>)}
                </select>
              </div>
              <div className="cx-row">
                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="me-amt">Valor (R$)</label>
                  <div className="cx-money">
                    <span className="cx-money-cur" aria-hidden="true">R$</span>
                    <input id="me-amt" type="text" inputMode="decimal" placeholder="0,00" value={meAmount} onChange={(e) => setMeAmount(e.target.value.replace(/[^\d.,]/g, ''))} required />
                  </div>
                </div>
                <div className="field" style={{ width: 160 }}>
                  <label htmlFor="me-type">É o quê?</label>
                  <select id="me-type" value={meType} onChange={(e) => setMeType(e.target.value as EntryType)}>
                    {ENTRY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="me-donor">Em nome de quem contribuiu <span className="field-opt">(opcional)</span></label>
                <input id="me-donor" value={meDonor} onChange={(e) => setMeDonor(e.target.value)} placeholder="deixe em branco se não souber ou for anônimo" />
                <p className="field-help">com o nome, o Fidellis pode emitir a declaração de contribuição; em branco, entra como anônimo</p>
              </div>
              <button className="btn btn-primary" type="submit">Anotar entrada</button>
            </form>
          </div>
        </details>
      )}

      {/* ===== Modal: contar e conferir ===== */}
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

            <div className="cx-how">
              <span className="cx-how-label" id="cx-how-label">Como você quer contar o dinheiro? Escolha uma opção:</span>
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
                <label htmlFor="cx-counted">Quanto você contou no total (R$)</label>
                <div className="cx-money">
                  <span className="cx-money-cur" aria-hidden="true">R$</span>
                  <input
                    id="cx-counted" type="text" inputMode="decimal" placeholder="0,00"
                    value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d.,]/g, ''))} autoFocus
                  />
                </div>
              </div>
            )}

            <div className="cx-total" aria-live="polite">
              <span>Total contado</span>
              <strong>{brl(countedValue)}</strong>
            </div>

            {/* Separar por tipo (opcional) — revelação progressiva. */}
            <details className="cx-split" open={splitOpen} onToggle={(e) => setSplitOpen((e.target as HTMLDetailsElement).open)}>
              <summary>Separar quanto foi de dízimo, oferta e doação (opcional)</summary>
              <p className="field-help">Pode separar agora ou deixar para depois — deixar em branco não é problema, entra tudo junto. Se preencher, a soma precisa bater com o total contado.</p>
              <div className="cx-row">
                <div className="field"><label htmlFor="cx-tithe">Dízimo</label><input id="cx-tithe" type="number" step="0.01" min="0" value={tithe} onChange={(e) => setTithe(e.target.value)} /></div>
                <div className="field"><label htmlFor="cx-off">Oferta</label><input id="cx-off" type="number" step="0.01" min="0" value={offering} onChange={(e) => setOffering(e.target.value)} /></div>
                <div className="field"><label htmlFor="cx-don">Doação</label><input id="cx-don" type="number" step="0.01" min="0" value={donation} onChange={(e) => setDonation(e.target.value)} /></div>
              </div>
              {splitMismatch && (
                <div className="tes-alert is-warn" role="status">
                  <span className="tes-alert-ico" aria-hidden="true"><IconWarning size={20} /></span>
                  <div className="tes-alert-body">
                    <span className="tes-alert-title">A soma separada ({brl(splitSum)}) está diferente do total contado ({brl(countedValue)}).</span>
                    <span className="tes-alert-do">Ajuste os valores até bater, ou deixe tudo em branco para lançar junto.</span>
                  </div>
                </div>
              )}
            </details>

            <div className="cx-count-actions">
              <button className="btn btn-primary" type="button" onClick={submitCount} disabled={splitMismatch || !(countedValue > 0)}>
                Confirmar a contagem
              </button>
              <button className="btn btn-ghost" type="button" onClick={resetCounting}>Cancelar</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal: depositar no banco ===== */}
      <Modal open={!!depositing} onClose={closeDeposit} title={depositDone ? 'Depósito registrado' : 'Depositar no banco'} size="md">
        {depositDone ? (
          <div className="tes-done" role="status" aria-live="polite">
            <span className="tes-done-ico" aria-hidden="true"><IconCheck size={40} /></span>
            <p>{depositDone}</p>
            <button className="btn btn-primary" type="button" onClick={closeDeposit}>Fechar</button>
          </div>
        ) : depositing && (
          <div className="tes-confirm" role="group" aria-label="Confirmar depósito">
            <p className="tes-confirm-lead">
              Você vai registrar o depósito de <strong>{brl(depositing.countedAmount ?? 0)}</strong>: o dinheiro sai do
              caixa <strong>{accountName.get(depositing.accountId) ?? '—'}</strong> e entra na conta do banco. Isto anota
              um depósito que você fez (ou vai fazer) no banco.
            </p>
            <div className="field">
              <label htmlFor="cx-bank">Para qual conta do banco</label>
              <select id="cx-bank" value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)}>
                <option value="">Escolha a conta</option>
                {bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <p className="field-help">a conta do banco para onde você leva o dinheiro da coleta</p>
            </div>
            <div className="cx-count-actions">
              <button className="btn btn-primary" type="button" onClick={confirmDeposit} disabled={!bankAccountId}>
                Confirmar depósito <IconArrowRight size={16} />
              </button>
              <button className="btn btn-ghost" type="button" onClick={closeDeposit}>Cancelar</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
