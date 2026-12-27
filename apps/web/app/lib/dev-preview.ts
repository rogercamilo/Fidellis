// Modo de PREVIEW/DEMO apenas em desenvolvimento, ativado por ?preview=1 na URL.
// Permite navegar a aplicação inteira (login, shell, dashboard e telas internas)
// localmente SEM backend e SEM credenciais: semeia uma sessão de exemplo e
// patcha window.fetch para responder às rotas do BFF com dados de exemplo.
// Em produção (NODE_ENV=production) é um no-op e o bundler elimina o código morto.

// ---- Sessão de exemplo (admin, vê todos os módulos) ----
const demoSession = {
  accessToken: 'preview',
  refreshToken: 'preview',
  user: { id: 'u-demo', email: 'demo@fidellis.app', displayName: 'Equipe Demo' },
  tenants: [{ tenantId: 't-demo', slug: 'demo', name: 'Paróquia São João (demo)', role: 'admin' }],
  activeTenant: 'demo',
};

// ---- Fixtures do portal público (membro) ----
const portalMe = {
  donor: { name: 'Ivina Souza', email: 'ivina@paroquia.org.br', isMember: true },
  donations: [
    { id: 'd1', amount: 150, status: 'paid', method: 'pix', createdAt: '2026-12-05T10:00:00Z', paidAt: '2026-12-05T10:02:00Z' },
    { id: 'd2', amount: 150, status: 'pending', method: 'boleto', createdAt: '2026-12-20T10:00:00Z' },
  ],
  receipts: [{ id: 'r1', number: '2026/000123', amount: 150, issuedAt: '2026-12-05T10:05:00Z' }],
};
const organizations = [{ id: 'org1', name: 'Paróquia São João', parentId: null }];
const checkoutPix = {
  donationId: 'd3', status: 'pending', method: 'pix',
  qrCode: '00020126580014br.gov.bcb.pix0136a1b2c3d4-e5f6-7890-abcd-ef1234567890520400005303986540510.005802BR5913PAROQUIA SJ6009SAO PAULO62070503***6304AB12',
  qrCodeUrl: null, expiresAt: '2026-12-27T23:59:00Z',
};

// ---- Fixtures da área interna (dashboard) ----
const financeSettings = { titheLabel: 'Dízimo', offeringLabel: 'Oferta', donationLabel: 'Doação', advancedManagement: false, roleLabels: {} };
const bootstrap = { onboardingCompletedAt: '2026-01-10T00:00:00Z', approverCount: 3, teamReady: true, inBootstrap: false };
const overview = { totalRaised: 48230.5, donationsCount: 312, avgTicket: 154.58, activeDonors: 128, activeRecurring: 41, byMethod: [{ method: 'pix', total: 36120.5, count: 240 }, { method: 'boleto', total: 12110, count: 72 }] };
const timeseries = ['07', '08', '09', '10', '11', '12'].map((m, i) => ({ month: `2026-${m}`, total: 5200 + i * 900, count: 38 + i * 6 }));
const byUnit = [{ organizationId: 'org1', name: 'Paróquia São João', parentId: null, total: 48230.5, count: 312 }];
const myOrgs = [{ id: 'org1', name: 'Paróquia São João', parentId: null, slug: 'demo' }];
const donors = [
  { id: 'dn1', name: 'Ivina Souza', email: 'ivina@paroquia.org.br', document: null, phone: null, isMember: true, totalPaid: 1800, donations: 12, lastPaidAt: '2026-12-05T10:00:00Z', situacao: 'recorrente' },
  { id: 'dn2', name: 'Carlos Mendes', email: 'carlos@example.com', document: null, phone: null, isMember: false, totalPaid: 450, donations: 3, lastPaidAt: '2026-11-18T10:00:00Z', situacao: 'ativo' },
];
const receipts = [
  { id: 'r1', number: '2026/000123', donorName: 'Ivina Souza', amount: 150, issuedAt: '2026-12-05T10:05:00Z' },
  { id: 'r2', number: '2026/000124', donorName: 'Carlos Mendes', amount: 450, issuedAt: '2026-11-18T10:05:00Z' },
];

let installed = false;

function isPreview(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('preview') === '1';
}

/** Ativa o demo mode (idempotente): semeia sessão + patcha fetch. Só age em dev + ?preview=1. */
export function installPreviewMock(): boolean {
  if (!isPreview()) return false;
  if (installed) return true;
  installed = true;

  // Semeia a sessão para o AppShell e as telas internas (não sobrescreve uma real).
  try {
    if (!sessionStorage.getItem('fidellis.session')) {
      sessionStorage.setItem('fidellis.session', JSON.stringify(demoSession));
    }
  } catch { /* storage indisponível */ }

  const real = window.fetch.bind(window);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    // Portal público (membro)
    if (url.includes('/api/public/')) {
      if (url.includes('/member/give')) return json(checkoutPix);
      if (url.includes('/member/pledge')) return json({ id: 'p1', amount: 150, dayOfMonth: 10, status: 'active', nextChargeAt: '2027-01-10T00:00:00Z', method: 'pix' });
      if (url.includes('/organizations')) return json(organizations);
      if (url.includes('/magic-link')) return new Response('', { status: 204 });
      if (/\/me(\?|$)/.test(url)) return json(portalMe);
    }

    // Autenticação
    if (url.includes('/auth/login') || url.includes('/auth/refresh')) return json(demoSession);

    // Área interna (dashboard) — específicos primeiro, depois um default seguro.
    if (url.includes('/api/finance/settings')) return json(financeSettings);
    if (url.includes('/api/finance/team/bootstrap')) return json(bootstrap);
    if (url.includes('/api/reporting/overview')) return json(overview);
    if (url.includes('/api/reporting/timeseries')) return json(timeseries);
    if (url.includes('/api/reporting/by-unit')) return json(byUnit);
    if (url.includes('/api/crm/donors')) return json(donors);
    if (/\/receipts(\?|$|\/)/.test(url)) return json(receipts);
    if (url.includes('/organizations')) return json(myOrgs);

    // Qualquer outra rota do BFF: default seguro (lista vazia) — as telas tratam .catch.
    if (url.includes('/api/') || url.includes('/auth/')) return json([]);

    return real(input, init);
  };
  return true;
}
