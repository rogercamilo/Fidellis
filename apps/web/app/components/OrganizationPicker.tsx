'use client';

import { useCallback, useEffect, useState } from 'react';
import { createOrganization, listMyOrganizations, type Organization } from '../lib/api';
import { IconCheck } from './icons';

/**
 * Seletor de unidade/titular (organization). Lista as unidades do tenant e permite criar uma nova
 * inline — evita que o usuário precise digitar um uuid (causa do erro 400 anterior).
 * Os textos são configuráveis por contexto (ex.: na Tesouraria, "titular = CNPJ"); os defaults
 * preservam o vocabulário usado nas demais telas.
 */
export function OrganizationPicker({
  token,
  value,
  onChange,
  label = 'Unidade (paróquia/comunidade)',
  help = 'É a comunidade dona dessa conta — a sua já vem marcada.',
  addSummary = 'Não encontrei minha comunidade',
  addPlaceholder = 'Nome da nova comunidade (ex.: Paróquia São José)',
  addHelp = 'a comunidade ou setor dono dessa conta',
}: {
  token: string | null;
  value: string;
  onChange: (id: string) => void;
  label?: string;
  help?: string;
  addSummary?: string;
  addPlaceholder?: string;
  addHelp?: string;
}) {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null); // confirmação do último cadastro
  const [open, setOpen] = useState(false); // disclosure controlado (fecha ao cadastrar)

  const load = useCallback(
    async (t: string) => {
      try {
        const list = await listMyOrganizations(t);
        setOrgs(list);
        if (!value && list[0]) onChange(list[0].id);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao carregar unidades.');
      }
    },
    [value, onChange],
  );

  useEffect(() => {
    if (token) void load(token);
  }, [token, load]);

  async function add() {
    if (!token || !newName.trim()) return;
    setCreating(true);
    setError(null);
    const name = newName.trim();
    try {
      const created = await createOrganization(token, name);
      setNewName('');
      const list = await listMyOrganizations(token);
      setOrgs(list);
      onChange(created.id);
      setOpen(false);
      setAdded(name); // mostra que entrou e já ficou selecionado
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao criar unidade.');
    } finally {
      setCreating(false);
    }
  }

  const newRow = (
    <div className="org-new-row">
      <input
        placeholder={addPlaceholder}
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        style={{ minHeight: 44 }}
      />
      <button
        type="button"
        className="btn"
        onClick={add}
        disabled={creating || !newName.trim()}
        style={{ background: 'transparent', color: 'var(--accent)', border: '1px solid var(--border)', whiteSpace: 'nowrap', minHeight: 44 }}
      >
        {creating ? '…' : 'Adicionar'}
      </button>
    </div>
  );

  return (
    <div>
      <label htmlFor="org-select">{label}</label>
      {orgs.length > 0 ? (
        <>
          <select id="org-select" value={value} onChange={(e) => onChange(e.target.value)}>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <p className="field-help">{help}</p>
        </>
      ) : (
        <p className="muted" style={{ fontSize: '0.85rem', margin: '0.25rem 0' }}>
          Nenhuma unidade cadastrada — crie a primeira abaixo.
        </p>
      )}

      {/* Confirmação do cadastro: o usuário vê que entrou e já está selecionado. */}
      {added && (
        <p className="org-added" role="status" aria-live="polite">
          <span className="org-added-ico" aria-hidden="true"><IconCheck size={16} /></span>
          <span><strong>{added}</strong> foi cadastrado e já está selecionado como titular desta conta.</span>
        </p>
      )}

      {/* Cadastrar nova unidade é raro — fica fora do caminho para não confundir com "criar conta". */}
      {orgs.length > 0 ? (
        <details className="org-new" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
          <summary>{addSummary}</summary>
          {newRow}
          <p className="field-help">{addHelp}</p>
        </details>
      ) : (
        <div style={{ marginTop: '0.5rem' }}>
          {newRow}
          <p className="field-help">{addHelp}</p>
        </div>
      )}

      {error && <p className="error-text" role="alert" style={{ fontSize: '0.85rem' }}>{error}</p>}
    </div>
  );
}
