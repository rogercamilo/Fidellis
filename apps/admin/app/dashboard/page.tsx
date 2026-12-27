export default function DashboardHome() {
  return (
    <div>
      <h1 className="page-title">Visão geral</h1>
      <p className="page-sub">Área privativa do super-admin do produto. Host confinado em <code>admin.fidellis.com.br</code>.</p>
      <div className="card">
        <strong>Analytics de uso</strong>
        <p className="page-sub" style={{ margin: '8px 0 0' }}>
          Em construção. A coleta de eventos (funis F-ONB e F-CAIXA) é a próxima entrega; os painéis aparecerão na seção Analytics.
        </p>
      </div>
    </div>
  );
}
