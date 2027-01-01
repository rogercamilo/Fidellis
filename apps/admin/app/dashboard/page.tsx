export default function DashboardHome() {
  return (
    <div>
      <h1 className="page-title">Visão geral</h1>
      <p className="page-sub">Área privativa do super-admin do produto. Host confinado em <code>admin.fidellis.com.br</code>.</p>

      <div className="alert alert-warn" role="alert">
        <p className="alert-title">
          <span className="badge">Ação pendente</span>
          Conformidade com a Reforma Tributária (IBS/CBS)
        </p>
        <p>
          A plataforma precisa de uma atualização de conformidade com a reforma tributária
          (EC&nbsp;132/2023 + LC&nbsp;214/2025). As comunidades seguem <strong>imunes no que
          recebem</strong>, mas há impacto no <strong>custo das aquisições</strong> e novos deveres
          técnicos (campos CBS/IBS no documento fiscal, split&nbsp;payment). Prazo legal crítico:
          <strong> janeiro/2027</strong> (CBS definitiva + início do split&nbsp;payment).
        </p>
        <p>Itens de roadmap a tratar (spec: <em>Roadmap de conformidade — reforma tributária</em>):</p>
        <ul>
          <li><strong>RT-01</strong> — classificação imune × tributável das entradas <em>(alta)</em></li>
          <li><strong>RT-02</strong> — custo não-creditável do IBS/CBS na DRE <em>(alta — congelado até PLPs 26/45/2026)</em></li>
          <li><strong>RT-03</strong> — campos CBS/IBS no documento fiscal <em>(média)</em></li>
          <li><strong>RT-04</strong> — split payment <em>(média — congelado até PLPs 26/45/2026)</em></li>
          <li><strong>RT-05</strong> — novas obrigações acessórias IBS/CBS <em>(média)</em></li>
          <li><strong>RT-06</strong> — pedagogia da reforma na UI <em>(baixa)</em></li>
          <li><strong>RT-07</strong> — convivência do sistema duplo 2026–2033 <em>(baixa/média)</em></li>
        </ul>
        <p className="alert-meta">
          Revisão automática trimestral ativa (1º de jan/abr/jul/out). RT-02 e RT-04 permanecem
          congelados até a decisão das PLPs 26/2026 e 45/2026 (crédito nas aquisições).
        </p>
      </div>

      <div className="card">
        <strong>Analytics de uso</strong>
        <p className="page-sub" style={{ margin: '8px 0 0' }}>
          Em construção. A coleta de eventos (funis F-ONB e F-CAIXA) é a próxima entrega; os painéis aparecerão na seção Analytics.
        </p>
      </div>
    </div>
  );
}
