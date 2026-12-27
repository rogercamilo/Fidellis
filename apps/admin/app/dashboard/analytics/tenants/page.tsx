'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getTenants, TenantSummary } from '../../../lib/api';

export default function TenantsListPage() {
  const [rows, setRows] = useState<TenantSummary[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTenants()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Falha ao carregar.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <p className="page-sub" style={{ margin: 0 }}><Link href="/dashboard/analytics">← Visão da plataforma</Link></p>
      <h1 className="page-title">Dados por tenant</h1>
      <p className="page-sub">Selecione uma instituição para ver seus números. Últimos 30 dias.</p>

      {loading && <p className="page-sub">Carregando…</p>}
      {error && <p className="error">{error}</p>}

      {!loading && !error && (
        <div className="card">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#5b6b7b' }}>
                <th style={{ padding: '6px 0' }}>Instituição</th><th>Eventos</th><th>Usuários</th><th>Última atividade</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.slug} style={{ borderTop: '1px solid #eee' }}>
                  <td style={{ padding: '10px 0' }}>
                    <div style={{ fontWeight: 600 }}>{t.name}</div>
                    <div style={{ color: '#5b6b7b', fontSize: 12 }}>{t.slug}</div>
                  </td>
                  <td>{t.events}{t.events === 0 && <span style={{ color: '#e76500', marginLeft: 6, fontSize: 12 }}>nunca usou</span>}</td>
                  <td>{t.actors}</td>
                  <td>{t.lastActivity ? new Date(t.lastActivity).toLocaleDateString('pt-BR') : '—'}</td>
                  <td style={{ textAlign: 'right' }}><Link href={`/dashboard/analytics/tenants/${encodeURIComponent(t.slug)}`}>Ver →</Link></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="page-sub" style={{ padding: '10px 0' }}>Nenhum tenant.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
