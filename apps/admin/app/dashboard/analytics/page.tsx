'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Assessment, Finding, getAssessment } from '../../lib/api';

const SEV: Record<string, { bg: string; fg: string; label: string }> = {
  bad: { bg: '#fdecec', fg: '#d20a0a', label: 'Crítico' },
  warn: { bg: '#fff4e5', fg: '#e76500', label: 'Atenção' },
  good: { bg: '#eaf6ec', fg: '#30914c', label: 'Ok' },
  info: { bg: '#eef4ff', fg: '#0057d2', label: 'Info' },
};

function StatusColor(status: string): string {
  if (status === 'atenção') return '#d20a0a';
  if (status === 'observar') return '#e76500';
  return '#30914c';
}

function FindingRow({ f }: { f: Finding }) {
  const s = SEV[f.severity] ?? SEV.info;
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0', borderTop: '1px solid #eee' }}>
      <span style={{ background: s.bg, color: s.fg, fontSize: 12, fontWeight: 600, padding: '2px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>{s.label}</span>
      <div>
        <div style={{ fontSize: 13, color: '#5b6b7b' }}>{f.area}</div>
        <div style={{ fontSize: 14 }}>{f.message}</div>
      </div>
    </div>
  );
}

export default function AnalyticsOverviewPage() {
  const [a, setA] = useState<Assessment | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAssessment()
      .then(setA)
      .catch((e) => setError(e instanceof Error ? e.message : 'Falha ao carregar.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="page-title">Analytics — visão da plataforma</h1>
      <p className="page-sub">Parecer automático a partir dos hábitos de uso de todos os tenants. Últimos 30 dias.</p>

      {loading && <p className="page-sub">Carregando…</p>}
      {error && <p className="error">{error}</p>}

      {a && (
        <>
          <div className="card" style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
            <div style={{ textAlign: 'center', minWidth: 110 }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: StatusColor(a.status) }}>{a.score}</div>
              <div style={{ fontSize: 12, color: '#5b6b7b' }}>saúde (0–100)</div>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: StatusColor(a.status), textTransform: 'capitalize' }}>{a.status}</div>
              <div style={{ fontSize: 14, margin: '4px 0 10px' }}>{a.headline}</div>
              <span className="pill" style={{ marginRight: 8 }}>{a.activeTenants} tenants ativos</span>
              <span className="pill" style={{ marginRight: 8 }}>{a.totalEvents} eventos</span>
              <span className="pill">{a.distinctActors} usuários</span>
            </div>
          </div>

          <div className="card">
            <strong>O que precisa de atenção</strong>
            {a.findings.length === 0
              ? <p className="page-sub" style={{ margin: '8px 0 0' }}>Nenhum ponto relevante no período.</p>
              : a.findings.map((f, i) => <FindingRow key={i} f={f} />)}
          </div>

          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>Dados por tenant</strong>
              <p className="page-sub" style={{ margin: '4px 0 0' }}>Veja os números específicos de cada instituição.</p>
            </div>
            <Link className="btn" style={{ width: 'auto', padding: '10px 18px' }} href="/dashboard/analytics/tenants">Ver tenants →</Link>
          </div>
        </>
      )}
    </div>
  );
}
