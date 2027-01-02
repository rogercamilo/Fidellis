'use client';

import { useEffect, useState } from 'react';
import {
  memberGive, memberPledge, portalMe, publicOrganizations, requestMagicLink,
  type DonationCheckout, type EntryType, type PortalData, type PublicOrg,
} from '../../lib/api';
import { installPreviewMock } from '../../lib/dev-preview';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Matriz F×A item #5: status tem fidelidade baixa (só exibe o dado) e atrito alto (inglês cru).
// Degrau 1 (traduzir) — o dado do backend não muda; só o rótulo exibido.
const STATUS = {
  paid: { label: 'Pago', tone: 'ok' as const },
  pending: { label: 'Aguardando pagamento', tone: 'warn' as const },
  failed: { label: 'Falhou', tone: 'err' as const },
  canceled: { label: 'Cancelado', tone: 'warn' as const },
  refunded: { label: 'Devolvido', tone: 'warn' as const },
};
function statusView(s: string) {
  return STATUS[s as keyof typeof STATUS] ?? { label: s, tone: 'warn' as const };
}

// Botão "Copiar" (matriz #1): o código do PIX/boleto é o passo que conclui a doação (F=5).
// Não removemos nem escondemos — suavizamos a interação para não exigir seleção manual.
function CopyButton({ text, label = 'Copiar código' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      /* clipboard indisponível: o texto segue selecionável no campo */
    }
  }
  return (
    <button type="button" className="btn btn-primary" onClick={copy} style={{ width: '100%' }} aria-live="polite">
      {done ? '✓ Copiado!' : label}
    </button>
  );
}

export default function PortalPage({ params }: { params: { tenant: string } }) {
  const { tenant } = params;
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<PortalData | null>(null);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Contribuição do membro (#75): o membro escolhe tipo, valor, recorrência e forma de pagamento.
  const [orgs, setOrgs] = useState<PublicOrg[]>([]);
  const [orgId, setOrgId] = useState('');
  const [gType, setGType] = useState<EntryType>('tithe');
  const [gAmount, setGAmount] = useState('');
  const [recurrence, setRecurrence] = useState<'once' | 'monthly'>('monthly');
  const [pDay, setPDay] = useState('5');
  const [method, setMethod] = useState('pix');
  const [checkout, setCheckout] = useState<DonationCheckout | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    // Preview de desenvolvimento (?preview=1): loga direto como membro de exemplo,
    // sem link mágico nem backend. No-op em produção.
    const preview = installPreviewMock();
    const t = sp.get('token') || (preview ? 'preview' : null);
    setToken(t);
    if (t) {
      portalMe(tenant, t)
        .then((d) => {
          setData(d);
          if (d.donor.isMember) publicOrganizations(tenant).then((o) => { setOrgs(o); if (o[0]) setOrgId(o[0].id); }).catch(() => {});
        })
        .catch((e) => setError(e instanceof Error ? e.message : 'Não conseguimos abrir o seu acesso. O link pode ter expirado — peça um novo.'));
    }
  }, [tenant]);

  async function onRequest(e: React.FormEvent) {
    e.preventDefault();
    await requestMagicLink(tenant, email);
    setSent(true);
  }

  // Oferta é sempre pontual (taxonomia); dízimo pode ser recorrente (esperado) ou pontual — o membro decide.
  function changeType(t: EntryType) {
    setGType(t);
    setRecurrence(t === 'tithe' ? 'monthly' : 'once');
  }

  const isRecurring = gType === 'tithe' && recurrence === 'monthly';

  async function contribute(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (!orgId) return setError('Escolha a comunidade para onde vai sua contribuição.');
    const amount = Number(gAmount);
    if (!(amount > 0)) return setError('Informe um valor maior que zero.');
    setError(null); setMsg(null); setSubmitting(true);
    try {
      if (isRecurring) {
        const r = await memberPledge(tenant, token, { organizationId: orgId, amount, dayOfMonth: Number(pDay), method });
        setGAmount('');
        setMsg(`Pronto! Seu dízimo mensal de ${brl(amount)} está ativo. Todo dia ${r.dayOfMonth} geramos a cobrança por ${r.method === 'boleto' ? 'boleto' : 'PIX'} e avisamos você por e-mail. Você pode cancelar quando quiser.`);
      } else {
        const r = await memberGive(tenant, token, { organizationId: orgId, amount, entryType: gType, method });
        setCheckout(r); setGAmount('');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Algo não saiu como esperado. Tente de novo em instantes.'); }
    finally { setSubmitting(false); }
  }

  const typeHelp = gType === 'tithe'
    ? 'Dízimo: a contribuição regular que você tem o costume de dar.'
    : 'Oferta: uma doação pontual, no valor e no momento que você escolher.';

  return (
    <div className="auth-wrap" style={{ alignItems: 'start', paddingTop: '3rem' }}>
      <div style={{ width: '100%', maxWidth: token ? 640 : 420 }}>
        <div className="auth-brand" style={{ justifyContent: 'center' }}>
          <span className="mark">F</span> Fidellis
        </div>

        {!token ? (
          <main className="portal auth-card rise">
            <h1 style={{ fontSize: '1.4rem' }}>Seus recibos e doações</h1>
            <p className="hint" style={{ marginTop: '-0.25rem' }}>Entre com o seu e-mail — sem senha. Enviaremos um link de acesso.</p>
            {sent ? (
              <div className="rise" style={{ marginTop: '1rem' }} role="status" aria-live="polite">
                <p style={{ fontWeight: 600, margin: 0 }}>Verifique o seu e-mail.</p>
                <p className="hint" style={{ marginTop: '0.35rem' }}>
                  Se encontrarmos doações ligadas a esse endereço, enviamos um link de acesso em instantes.
                  Não achou? Vale olhar a caixa de spam.
                </p>
              </div>
            ) : (
              <form onSubmit={onRequest} style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label htmlFor="email">E-mail</label>
                  <input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>Enviar link de acesso</button>
              </form>
            )}
          </main>
        ) : error && !data ? (
          <main className="portal auth-card rise">
            <h1 style={{ fontSize: '1.3rem' }}>Não conseguimos abrir o seu acesso</h1>
            <p className="error-text" role="alert" style={{ marginTop: '0.5rem' }}>{error}</p>
            <p className="hint" style={{ marginTop: '0.5rem' }}>Peça um novo link informando o seu e-mail na página do portal.</p>
          </main>
        ) : !data ? (
          <div className="auth-card rise"><p className="muted">Carregando suas informações…</p></div>
        ) : (
          <main className="portal rise" style={{ display: 'grid', gap: '1rem' }}>
            <div className="panel">
              <div className="panel-header"><h1 className="panel-title" style={{ fontSize: '1.05rem' }}>Olá, {data.donor.name}</h1></div>
              <div className="panel-body"><p className="muted" style={{ margin: 0 }}>{data.donor.email}{data.donor.isMember && <span className="badge ok" style={{ marginLeft: 8 }}>membro da comunidade</span>}</p></div>
            </div>

            {data.donor.isMember && (
              <section className="panel" aria-labelledby="contribuir-h">
                <div className="panel-header"><h2 className="panel-title" id="contribuir-h">Contribuir</h2></div>
                <div className="panel-body">
                  {/* Avisos anunciados a leitores de tela (matriz #7: confirmar que deu certo) */}
                  <div aria-live="assertive">{error && <p className="error-text" role="alert" style={{ marginTop: 0 }}>{error}</p>}</div>
                  <div aria-live="polite">{msg && <p className="badge ok" style={{ display: 'inline-block', marginBottom: '0.75rem', whiteSpace: 'normal', lineHeight: 1.4 }}>{msg}</p>}</div>

                  {checkout ? (
                    <div style={{ display: 'grid', gap: '0.75rem' }}>
                      {checkout.method === 'boleto' ? (
                        <>
                          <h3 style={{ margin: 0, fontSize: '1rem' }}>Pague pelo boleto</h3>
                          <p className="pay-steps">Copie o código abaixo e pague pelo app do seu banco, em <strong>Pagar › Boleto</strong>. O prazo de vencimento vem no boleto.</p>
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="boleto-code">Código do boleto</label>
                            <textarea id="boleto-code" readOnly value={checkout.boletoLine ?? ''} rows={2} className="mono pay-code" />
                          </div>
                          <CopyButton text={checkout.boletoLine ?? ''} />
                          {checkout.boletoUrl && (
                            <a className="btn btn-ghost btn-sm" href={checkout.boletoUrl} target="_blank" rel="noreferrer" style={{ justifySelf: 'start' }}>Ver boleto completo (PDF)</a>
                          )}
                        </>
                      ) : (
                        <>
                          <h3 style={{ margin: 0, fontSize: '1rem' }}>Pague pelo PIX</h3>
                          <p className="pay-steps">Abra o app do seu banco, escolha <strong>PIX › Pagar com QR Code</strong> e aponte para a imagem. Ou copie o código e cole em <strong>PIX Copia e Cola</strong>.</p>
                          {checkout.qrCodeUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={checkout.qrCodeUrl} alt="QR Code para pagar pelo PIX" style={{ width: 200, height: 200, background: '#fff', borderRadius: 10, border: '1px solid var(--border)', padding: 8, justifySelf: 'center' }} />
                          )}
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="pix-code">Código PIX (copia e cola)</label>
                            <textarea id="pix-code" readOnly value={checkout.qrCode} rows={3} className="mono pay-code" />
                          </div>
                          <CopyButton text={checkout.qrCode} label="Copiar código PIX" />
                        </>
                      )}
                      <button className="btn btn-ghost btn-sm" onClick={() => setCheckout(null)} style={{ justifySelf: 'start' }}>Fazer outra contribuição</button>
                    </div>
                  ) : (
                    <form onSubmit={contribute}>
                      {orgs.length > 1 && (
                        <div className="field">
                          <label htmlFor="p-org">Comunidade</label>
                          <select id="p-org" value={orgId} onChange={(e) => setOrgId(e.target.value)}>
                            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                          </select>
                          <p className="field-help">Para onde vai a sua contribuição.</p>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <div className="field" style={{ width: 160 }}>
                          <label htmlFor="g-type">Tipo</label>
                          <select id="g-type" value={gType} onChange={(e) => changeType(e.target.value as EntryType)}>
                            <option value="tithe">Dízimo</option>
                            <option value="offering">Oferta</option>
                          </select>
                        </div>
                        <div className="field" style={{ flex: 1, minWidth: 130 }}>
                          <label htmlFor="g-amt">Valor (R$)</label>
                          <input id="g-amt" type="number" inputMode="decimal" step="0.01" min="0.01" value={gAmount} onChange={(e) => setGAmount(e.target.value)} required />
                        </div>
                      </div>
                      <p className="field-help" style={{ marginTop: '-0.5rem', marginBottom: '0.9rem' }}>{typeHelp}</p>

                      {/* Recorrência: opcional e indicada pelo membro — só para dízimo (oferta é sempre pontual). */}
                      {gType === 'tithe' && (
                        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                          <div className="field" style={{ width: 200 }}>
                            <label htmlFor="g-rec">Com que frequência?</label>
                            <select id="g-rec" value={recurrence} onChange={(e) => setRecurrence(e.target.value as 'once' | 'monthly')}>
                              <option value="monthly">Todo mês</option>
                              <option value="once">Só desta vez</option>
                            </select>
                            {isRecurring && <p className="field-help">Você define o dia e nós geramos a cobrança todo mês.</p>}
                          </div>
                          {isRecurring && (
                            <div className="field" style={{ width: 130 }}>
                              <label htmlFor="g-day">Dia do mês</label>
                              <input id="g-day" type="number" inputMode="numeric" min="1" max="31" value={pDay} onChange={(e) => setPDay(e.target.value)} required />
                              <p className="field-help">Dia em que a cobrança será gerada (1 a 31).</p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="field" style={{ maxWidth: 220 }}>
                        <label htmlFor="g-method">Como você quer pagar?</label>
                        <select id="g-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                          <option value="pix">PIX — na hora, pelo app do banco</option>
                          <option value="boleto">Boleto — pague em alguns dias</option>
                        </select>
                      </div>

                      <button className="btn btn-primary" type="submit" disabled={submitting} style={{ width: '100%' }}>
                        {submitting ? 'Enviando…' : isRecurring ? 'Ativar dízimo mensal' : 'Contribuir agora'}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            )}

            <section className="panel" aria-labelledby="recibos-h">
              <div className="panel-header"><h2 className="panel-title" id="recibos-h">Seus recibos</h2></div>
              <div className="panel-body flush">
                {data.receipts.length === 0 ? (
                  <div style={{ padding: '1rem' }}>
                    <p style={{ margin: 0, fontWeight: 600 }}>Você ainda não tem recibos.</p>
                    <p className="hint" style={{ margin: '0.25rem 0 0' }}>Assim que uma contribuição for confirmada, o comprovante aparece aqui.</p>
                  </div>
                ) : (
                  <table className="table">
                    <caption className="sr-only">Seus recibos — comprovantes das suas contribuições</caption>
                    <thead><tr><th scope="col">Nº do recibo</th><th scope="col" className="num">Valor</th><th scope="col" className="num">Data</th></tr></thead>
                    <tbody>
                      {data.receipts.map((r) => (
                        <tr key={r.id}>
                          <td className="mono">{r.number}</td>
                          <td className="num">{brl(r.amount)}</td>
                          <td className="num muted">{new Date(r.issuedAt).toLocaleDateString('pt-BR')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className="panel" aria-labelledby="hist-h">
              <div className="panel-header"><h2 className="panel-title" id="hist-h">Histórico de doações</h2></div>
              <div className="panel-body flush">
                {data.donations.length === 0 ? (
                  <div style={{ padding: '1rem' }}>
                    <p style={{ margin: 0, fontWeight: 600 }}>Nenhuma doação por aqui ainda.</p>
                    <p className="hint" style={{ margin: '0.25rem 0 0' }}>Quando você contribuir, o histórico aparece nesta lista.</p>
                  </div>
                ) : (
                  <table className="table">
                    <caption className="sr-only">Histórico das suas doações</caption>
                    <thead><tr><th scope="col">Data</th><th scope="col">Situação</th><th scope="col" className="num">Valor</th></tr></thead>
                    <tbody>
                      {data.donations.map((d) => {
                        const s = statusView(d.status);
                        return (
                          <tr key={d.id}>
                            <td className="muted">{new Date(d.createdAt).toLocaleDateString('pt-BR')}</td>
                            <td><span className="status-cell"><span className={`status-dot ${s.tone}`} aria-hidden="true" /><span className={`badge ${s.tone}`}>{s.label}</span></span></td>
                            <td className="num">{brl(d.amount)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
