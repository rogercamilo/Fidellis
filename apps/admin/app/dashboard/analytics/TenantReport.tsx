'use client';

import { useEffect, useState } from 'react';
import { Funnel, getFunnel, getOverview, Overview } from '../../lib/api';

const FUNNELS = [
  { key: 'onboarding', label: 'Onboarding → 1ª entrada (F-ONB)' },
  { key: 'caixa', label: 'Fechar caixa (F-CAIXA)' },
];

function FunnelCard({ funnel }: { funnel: Funnel }) {
  const first = funnel.steps[0]?.actors ?? 0;
  return (
    <div className="card">
      <strong>Processo: {funnel.label}</strong>
      <table style={{ width: '100%', marginTop: 12, borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ textAlign: 'left', color: '#5b6b7b' }}>
            <th style={{ padding: '6px 0' }}>Etapa</th><th>Ação</th><th>Pessoas</th><th>Conversão</th><th>Desistência</th>
          </tr>
        </thead>
        <tbody>
          {funnel.steps.map((s) => (
            <tr key={s.step} style={{ borderTop: '1px solid #eee' }}>
              <td style={{ padding: '8px 0' }}>{s.step}</td>
              <td>{s.label}</td>
              <td>{s.actors}</td>
              <td>{s.conversionFromFirst}%</td>
              <td style={{ color: s.dropoffFromPrev > 0 ? '#d20a0a' : '#5b6b7b' }}>{s.dropoffFromPrev}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {first === 0 && <p className="page-sub" style={{ margin: '10px 0 0' }}>Sem dados neste período ainda.</p>}
    </div>
  );
}

/** Relatório de números: plataforma inteira (tenant vazio) ou um tenant específico. */
export default function TenantReport({ tenant }: { tenant?: string }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [funnels, setFunnels] = useState<Funnel[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getOverview(tenant), ...FUNNELS.map((f) => getFunnel(f.key, tenant))])
      .then(([ov, ...fs]) => { if (active) { setOverview(ov); setFunnels(fs); } })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Falha ao carregar.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tenant]);

  if (loading) return <p className="page-sub">Carregando…</p>;
  if (error) return <p className="error">{error}</p>;
  if (!overview) return null;

  return (
    <>
      <div className="card">
        <strong>Visão geral</strong>
        <p style={{ margin: '8px 0 0' }}>
          <span className="pill" style={{ marginRight: 8 }}>{overview.totalEvents} eventos</span>
          <span className="pill">{overview.distinctActors} usuários distintos</span>
        </p>
      </div>

      <div className="card">
        <strong>Uso por ação</strong>
        <table style={{ width: '100%', marginTop: 12, borderCollapse: 'collapse', fontSize: 14 }}>
          <thead><tr style={{ textAlign: 'left', color: '#5b6b7b' }}><th style={{ padding: '6px 0' }}>Ação</th><th>Total</th><th>Pessoas</th></tr></thead>
          <tbody>
            {overview.byEvent.map((e) => (
              <tr key={e.event} style={{ borderTop: '1px solid #eee' }}><td style={{ padding: '8px 0' }}>{e.label}</td><td>{e.total}</td><td>{e.actors}</td></tr>
            ))}
            {overview.byEvent.length === 0 && <tr><td colSpan={3} className="page-sub" style={{ padding: '10px 0' }}>Sem eventos no período.</td></tr>}
          </tbody>
        </table>
      </div>

      {overview.bySection.length > 0 && (
        <div className="card">
          <strong>Adoção por seção (telas vistas)</strong>
          <table style={{ width: '100%', marginTop: 12, borderCollapse: 'collapse', fontSize: 14 }}>
            <thead><tr style={{ textAlign: 'left', color: '#5b6b7b' }}><th style={{ padding: '6px 0' }}>Tela</th><th>Views</th><th>Pessoas</th></tr></thead>
            <tbody>
              {overview.bySection.map((s) => (
                <tr key={s.screen} style={{ borderTop: '1px solid #eee' }}><td style={{ padding: '8px 0' }}>{s.label}</td><td>{s.views}</td><td>{s.actors}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {funnels.map((f) => <FunnelCard key={f.funnel} funnel={f} />)}
    </>
  );
}
