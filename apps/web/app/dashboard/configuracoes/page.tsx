'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../../components/Fiori';
import { Panel } from '../../components/Panel';
import {
  createCategory, createCostCenter, createDonorType, createFund,
  getFinanceSettings, getIntegrationStatus, issueIntegrationKey,
  listCategories, listCostCenters, listDonorTypes, listFunds, listTeam,
  roleLabel, roleLabelWith, setMemberRole, teamRoles, updateFinanceSettings,
  type CostCenter, type Fund, type DonorTypeItem, type FinanceCategoryItem, type IntegrationStatus, type LoginResult, type TeamMember,
} from '../../lib/api';

export default function ConfiguracoesPage() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [titheLabel, setTitheLabel] = useState('Dízimo');
  const [offeringLabel, setOfferingLabel] = useState('Oferta');
  const [donationLabel, setDonationLabel] = useState('Doação');
  const [advancedManagement, setAdvancedManagement] = useState(false);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [donorTypes, setDonorTypes] = useState<DonorTypeItem[]>([]);
  const [categories, setCategories] = useState<FinanceCategoryItem[]>([]);

  const [ccCode, setCcCode] = useState('');
  const [ccName, setCcName] = useState('');
  const [fCode, setFCode] = useState('');
  const [fName, setFName] = useState('');
  const [fRestriction, setFRestriction] = useState('free');
  const [fPurpose, setFPurpose] = useState('');
  const [dtName, setDtName] = useState('');
  const [catKind, setCatKind] = useState('expense');
  const [catName, setCatName] = useState('');

  const [team, setTeam] = useState<TeamMember[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  const [integration, setIntegration] = useState<IntegrationStatus | null>(null);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);

  const refresh = useCallback(async (t: string, admin: boolean) => {
    try {
      const [s, cc, fn, dt, ct] = await Promise.all([
        getFinanceSettings(t), listCostCenters(t), listFunds(t), listDonorTypes(t), listCategories(t),
      ]);
      setTitheLabel(s.titheLabel);
      setOfferingLabel(s.offeringLabel);
      setDonationLabel(s.donationLabel);
      setAdvancedManagement(s.advancedManagement);
      setRoleLabels(s.roleLabels ?? {});
      setCostCenters(cc);
      setFunds(fn);
      setDonorTypes(dt);
      setCategories(ct);
      setIntegration(await getIntegrationStatus(t).catch(() => null));
      if (admin) {
        setTeam(await listTeam(t));
        setRoles(await teamRoles(t));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar.');
    }
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem('fidellis.session');
    if (raw) {
      const s = JSON.parse(raw) as LoginResult;
      const admin = s.tenants.find((x) => x.slug === s.activeTenant)?.role === 'admin';
      setToken(s.accessToken);
      setIsAdmin(admin);
      void refresh(s.accessToken, admin);
    }
  }, [refresh]);

  async function changeRole(userId: string, role: string) {
    if (!token) return;
    setError(null);
    try { await setMemberRole(token, userId, role); await refresh(token, isAdmin); }
    catch (err) { setError(err instanceof Error ? err.message : 'Erro ao atribuir papel.'); }
  }

  function guard<T>(fn: () => Promise<T>) {
    return async () => {
      if (!token) return setError('Sessão não encontrada.');
      setError(null);
      try { await fn(); await refresh(token, isAdmin); }
      catch (err) { setError(err instanceof Error ? err.message : 'Erro inesperado.'); }
    };
  }

  const saveSettings = guard(async () => {
    await updateFinanceSettings(token!, { titheLabel, offeringLabel, donationLabel, advancedManagement, roleLabels });
    setSavedMsg('Salvo.');
    setTimeout(() => setSavedMsg(null), 2000);
  });
  const addCostCenter = guard(async () => { await createCostCenter(token!, { code: ccCode, name: ccName }); setCcCode(''); setCcName(''); });
  const addFund = guard(async () => { await createFund(token!, { code: fCode, name: fName, restriction: fRestriction, purpose: fPurpose || undefined }); setFCode(''); setFName(''); setFPurpose(''); });
  const addDonorType = guard(async () => { await createDonorType(token!, { name: dtName }); setDtName(''); });
  const addCategory = guard(async () => { await createCategory(token!, { kind: catKind, name: catName }); setCatName(''); });

  async function generateIntegrationKey() {
    if (!token) return setError('Sessão não encontrada.');
    if (integration?.configured && !window.confirm('Isto gera uma nova chave e invalida a anterior. Continuar?')) return;
    setError(null);
    try {
      const r = await issueIntegrationKey(token);
      setGeneratedKey(r.key);
      await refresh(token, isAdmin);
    } catch (err) { setError(err instanceof Error ? err.message : 'Erro ao gerar chave.'); }
  }

  return (
    <>
      <PageHeader
        title="Configurações"
        subtitle="Nomenclatura, dimensões gerenciais (centros de custo, fundos), tipos de doador e rubricas do plano de contas."
      />

      {error && <p className="error-text">{error}</p>}

      <div className="grid cols-2 rise rise-2" style={{ alignItems: 'start' }}>
        <Panel title="Nomenclatura" actions={savedMsg && <span className="badge ok">{savedMsg}</span>}>
          <p className="muted" style={{ marginTop: 0 }}>Rótulos por tipo de entrada (D-06). As chaves internas são estáveis; aqui você define como sua comunidade chama cada tipo.</p>
          <div className="field">
            <label htmlFor="tl">Dízimo (só membro, recorrente)</label>
            <input id="tl" value={titheLabel} onChange={(e) => setTitheLabel(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="offl">Oferta (só membro, pontual)</label>
            <input id="offl" value={offeringLabel} onChange={(e) => setOfferingLabel(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="dl">Doação (não-membro)</label>
            <input id="dl" value={donationLabel} onChange={(e) => setDonationLabel(e.target.value)} />
          </div>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={advancedManagement} onChange={(e) => setAdvancedManagement(e.target.checked)} style={{ width: 'auto' }} />
              Gestão avançada (convênios/MROSC, projetos, NF)
            </label>
            <p className="muted" style={{ margin: '0.25rem 0 0', fontSize: '0.8rem' }}>Habilita recursos fora da curva do dia a dia. Desligado, some do menu.</p>
          </div>
          <button className="btn btn-primary" onClick={saveSettings}>Salvar</button>
        </Panel>

        <Panel title="Tipos de doador" flush>
          <div style={{ display: 'flex', gap: '0.5rem', padding: '0.75rem 1rem' }}>
            <input placeholder="Ex.: Membro" value={dtName} onChange={(e) => setDtName(e.target.value)} />
            <button className="btn btn-ghost btn-sm" onClick={addDonorType}>Adicionar</button>
          </div>
          <ul className="list">
            {donorTypes.map((d) => (
              <li key={d.id}>{d.name}{d.isRecurringDefault && <span className="badge ok" style={{ marginLeft: 6 }}>recorrente-default</span>}</li>
            ))}
          </ul>
        </Panel>

        <Panel title="Centros de custo" flush>
          <div style={{ display: 'flex', gap: '0.5rem', padding: '0.75rem 1rem' }}>
            <input placeholder="Código" style={{ width: 110 }} value={ccCode} onChange={(e) => setCcCode(e.target.value)} />
            <input placeholder="Nome" value={ccName} onChange={(e) => setCcName(e.target.value)} />
            <button className="btn btn-ghost btn-sm" onClick={addCostCenter}>Adicionar</button>
          </div>
          <ul className="list">
            {costCenters.map((c) => (
              <li key={c.id}><code>{c.code}</code> {c.name}{c.isDefault && <span className="badge muted" style={{ marginLeft: 6 }}>default</span>}</li>
            ))}
          </ul>
        </Panel>

        <Panel title="Fundos (com/sem restrição)" flush>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '0.75rem 1rem' }}>
            <input placeholder="Código" style={{ width: 90 }} value={fCode} onChange={(e) => setFCode(e.target.value)} />
            <input placeholder="Nome" style={{ flex: 1 }} value={fName} onChange={(e) => setFName(e.target.value)} />
            <select aria-label="Restrição do fundo" value={fRestriction} onChange={(e) => setFRestriction(e.target.value)}>
              <option value="free">Livre</option>
              <option value="restricted">Restrito</option>
            </select>
            {fRestriction === 'restricted' && (
              <input placeholder="Finalidade (obrigatória)" style={{ flexBasis: '100%' }} value={fPurpose} onChange={(e) => setFPurpose(e.target.value)} />
            )}
            <button className="btn btn-ghost btn-sm" onClick={addFund}>Adicionar</button>
          </div>
          <ul className="list">
            {funds.map((f) => (
              <li key={f.id}>
                <code>{f.code}</code> {f.name}{' '}
                <span className={`badge ${f.restriction === 'restricted' ? 'warn' : 'muted'}`}>{f.restriction === 'restricted' ? 'restrito' : 'livre'}</span>
                {f.purpose && <span className="muted" style={{ marginLeft: 6, fontSize: '0.8rem' }}>· {f.purpose}</span>}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Rubricas (receita/despesa)" flush>
          <div style={{ display: 'flex', gap: '0.5rem', padding: '0.75rem 1rem' }}>
            <select aria-label="Tipo da rubrica" value={catKind} onChange={(e) => setCatKind(e.target.value)}>
              <option value="expense">Despesa</option>
              <option value="revenue">Receita</option>
            </select>
            <input placeholder="Nome da rubrica" style={{ flex: 1 }} value={catName} onChange={(e) => setCatName(e.target.value)} />
            <button className="btn btn-ghost btn-sm" onClick={addCategory}>Adicionar</button>
          </div>
          <ul className="list">
            {categories.map((c) => (
              <li key={c.id}><span className={`badge ${c.kind === 'revenue' ? 'ok' : 'warn'}`}>{c.kind === 'revenue' ? 'receita' : 'despesa'}</span> {c.name}</li>
            ))}
          </ul>
        </Panel>

        <Panel title="Integração Formattio">
          <p className="muted" style={{ marginTop: 0 }}>
            Chave de serviço que o Formattio usa para lançar dízimo/oferta dos membros no Fidellis. Gere aqui e
            cole no Formattio (Configurações → Integração Fidellis). A chave aparece <strong>uma única vez</strong>.
          </p>
          <p style={{ margin: '0.25rem 0 0.75rem' }}>
            Status:{' '}
            {integration?.configured
              ? <span className="badge ok">configurada{integration.enabled ? '' : ' (desabilitada)'}</span>
              : <span className="badge muted">não configurada</span>}
          </p>
          {generatedKey ? (
            <div className="field">
              <label>Chave — copie agora (não será exibida de novo)</label>
              <textarea readOnly value={generatedKey} rows={2} className="mono" style={{ fontSize: '0.8rem' }} />
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(generatedKey)}>Copiar</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setGeneratedKey(null)}>Ocultar</button>
              </div>
            </div>
          ) : (
            <button className="btn btn-primary" onClick={generateIntegrationKey}>
              {integration?.configured ? 'Rotacionar chave' : 'Gerar chave'}
            </button>
          )}
        </Panel>
      </div>

      {isAdmin && (
        <div className="grid cols-2 rise rise-3" style={{ marginTop: '1rem', alignItems: 'start' }}>
          <Panel title="Equipe e papéis" flush>
            <p className="muted" style={{ padding: '0.75rem 1rem 0' }}>
              O papel define o RBAC financeiro e as alçadas de aprovação. Somente admin atribui papéis.
            </p>
            <table className="table">
              <thead><tr><th>Usuário</th><th>E-mail</th><th>Papel</th></tr></thead>
              <tbody>
                {team.map((m) => (
                  <tr key={m.userId}>
                    <td>{m.displayName || '—'}</td>
                    <td className="muted">{m.email}</td>
                    <td>
                      <select aria-label="Papel do membro" value={m.role} onChange={(e) => changeRole(m.userId, e.target.value)}>
                        {roles.map((r) => <option key={r} value={r}>{roleLabelWith(roleLabels, r)}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title="Rótulos de papéis" actions={savedMsg && <span className="badge ok">{savedMsg}</span>}>
            <p className="muted" style={{ marginTop: 0 }}>
              Como sua comunidade chama cada papel (ex.: coordenador → &quot;ecônomo&quot;). Só exibição — as
              regras de RBAC e alçadas não mudam. Em branco = rótulo padrão.
            </p>
            {roles.map((r) => (
              <div className="field" key={r}>
                <label htmlFor={`rl-${r}`}>{roleLabel(r)} <code className="muted" style={{ fontSize: '0.75rem' }}>{r}</code></label>
                <input
                  id={`rl-${r}`}
                  value={roleLabels[r] ?? ''}
                  placeholder={roleLabel(r)}
                  onChange={(e) => setRoleLabels((prev) => ({ ...prev, [r]: e.target.value }))}
                />
              </div>
            ))}
            <button className="btn btn-primary" onClick={saveSettings}>Salvar rótulos</button>
          </Panel>
        </div>
      )}
    </>
  );
}
