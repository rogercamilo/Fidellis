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

// ---- Demonstrações contábeis (DRE/Balanço/DFC/DMPL + segregação) ----
const line = (code: string, name: string, balance: number) => ({ code, name, balance });
const reportIncome = {
  year: 2026, revenues: 48230.5, expenses: 31120, surplus: 17110.5,
  revenueLines: [line('3.1', 'Dízimos', 28400), line('3.2', 'Ofertas', 11830.5), line('3.3', 'Doações', 8000)],
  expenseLines: [line('4.1', 'Pastoral e missões', 14200), line('4.2', 'Manutenção', 9920), line('4.3', 'Administrativas', 7000)],
};
const reportBalanceSheet = {
  year: 2026, assets: 62110.5, liabilities: 5000, equityAccounts: 40000, surplus: 17110.5,
  totalLiabilitiesAndEquity: 62110.5, balanced: true,
  assetLines: [line('1.1', 'Caixa e bancos', 52110.5), line('1.2', 'A receber', 10000)],
  liabilityLines: [line('2.1', 'A pagar', 5000)],
  equityLines: [line('2.3', 'Patrimônio social', 40000)],
};
const block = (revenues: number, expenses: number) => ({ revenues, expenses, surplus: revenues - expenses });
const reportSegregated = { year: 2026, free: block(32000, 22000), restricted: block(16230.5, 9120), total: block(48230.5, 31120) };
const reportDmpl = { year: 2026, openingEquity: 40000, surplus: 17110.5, closingEquity: 57110.5, freeSurplus: 10000, restrictedSurplus: 7110.5 };
const reportCashFlow = { year: 2026, openingCash: 38000, inflows: 48230.5, outflows: 34120, netCash: 14110.5, closingCash: 52110.5 };
const snapshots = [
  { id: 's1', year: 2026, quarter: null, status: 'draft', hash: 'a1b2c3d4e5f6', generatedBy: 'Equipe Demo', approvedBy: null, approvedAt: null, createdAt: '2026-12-20T10:00:00Z' },
];

// ---- Tesouraria (estado em memória, para o demo ser funcional) ----
const treasuryAccounts = [
  { id: 'ta1', organizationId: 'org1', name: 'Banco do Brasil', kind: 'bank', openingBalance: 28000, balance: 28000, active: true },
  { id: 'ta2', organizationId: 'org1', name: 'Caixa Econômica', kind: 'bank', openingBalance: 5230.5, balance: 5230.5, active: true },
  { id: 'ta3', organizationId: 'org1', name: 'Caixa da secretaria', kind: 'cash', openingBalance: 3000, balance: 3000, active: true },
];
const treasuryConsolidated = () => treasuryAccounts.reduce((s, a) => s + a.balance, 0);
const treasuryBalanceData = () => ({ organizationIds: ['org1'], balance: treasuryConsolidated() });
// Projeção que aperta no fim (mostra o aviso âmbar, o BI colorido e a sparkline em queda).
const treasuryCashflowData = () => {
  const opening = treasuryConsolidated();
  return [
    { horizonDays: 30, opening, expectedInflows: 8200, expectedOutflows: 6000, projected: opening + 2200 },
    { horizonDays: 60, opening, expectedInflows: 8200, expectedOutflows: 16000, projected: opening - 7800 },
    { horizonDays: 90, opening, expectedInflows: 8200, expectedOutflows: 42000, projected: opening - 33800 },
  ];
};

// ---- Caixa (sessões) — estado em memória, para o demo ser funcional de ponta a ponta ----
type DemoCashSession = {
  id: string; accountId: string; eventLabel: string | null; status: string;
  countedAmount: number | null; openedBy: string; confirmedBy: string | null;
  closedAt: string | null; depositedMovementId: string | null;
};
const cashSessions: DemoCashSession[] = [];

let installed = false;

const PREVIEW_KEY = 'fidellis.preview';

// Persiste o demo mode: uma vez ativado por ?preview=1, segue valendo em reloads e
// navegação (os <Link> do shell perdem a query). ?preview=0 desliga.
function isPreview(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (typeof window === 'undefined') return false;
  const flag = new URLSearchParams(window.location.search).get('preview');
  try {
    if (flag === '0') { localStorage.removeItem(PREVIEW_KEY); return false; }
    if (flag === '1') { localStorage.setItem(PREVIEW_KEY, '1'); return true; }
    return localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return flag === '1';
  }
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

    // Tesouraria — estado em memória (criar/transferir funcionam no demo).
    if (url.includes('/api/finance/treasury/accounts')) {
      if ((init?.method ?? 'GET').toString().toUpperCase() === 'POST') {
        try {
          const b = JSON.parse(String(init?.body ?? '{}'));
          const open = Number(b.openingBalance ?? 0) || 0;
          const acc = {
            id: `ta${Date.now()}`, organizationId: b.organizationId ?? 'org1',
            name: b.name ?? 'Conta', kind: b.kind ?? 'bank', openingBalance: open, balance: open, active: true,
          };
          treasuryAccounts.push(acc);
          return json(acc, 201);
        } catch { return json({ message: 'Corpo inválido.' }, 400); }
      }
      return json(treasuryAccounts);
    }
    if (url.includes('/api/finance/treasury/balance')) return json(treasuryBalanceData());
    if (url.includes('/api/finance/treasury/cashflow')) return json(treasuryCashflowData());
    if (url.includes('/api/finance/treasury/transfers')) {
      try {
        const b = JSON.parse(String(init?.body ?? '{}'));
        const amt = Number(b.amount ?? 0) || 0;
        const from = treasuryAccounts.find((a) => a.id === b.fromAccountId);
        const to = treasuryAccounts.find((a) => a.id === b.toAccountId);
        if (from) from.balance -= amt;
        if (to) to.balance += amt;
        return json({ outflowId: 'o1', inflowId: 'i1', amount: amt });
      } catch { return json({ message: 'Corpo inválido.' }, 400); }
    }

    // Caixa — sessões (abrir → contar/fechar → depositar) com estado em memória.
    // NB: isto simula o fluxo para o estúdio renderizar as telas; NÃO valida as regras
    // de negócio reais (segregação de funções, dupla-entrada, razão) — essas vivem no core.
    if (url.includes('/api/finance/cash-sessions')) {
      const method = (init?.method ?? 'GET').toString().toUpperCase();
      const closeM = url.match(/cash-sessions\/([^/?]+)\/close/);
      if (closeM && method === 'POST') {
        const s = cashSessions.find((x) => x.id === closeM[1]);
        if (s) {
          try { const b = JSON.parse(String(init?.body ?? '{}')); s.countedAmount = Number(b.countedAmount ?? 0) || 0; } catch { /* corpo vazio */ }
          s.status = 'closed'; s.confirmedBy = 'Conselho (demo)'; s.closedAt = new Date().toISOString();
        }
        return json(s ?? {}, 200);
      }
      const depM = url.match(/cash-sessions\/([^/?]+)\/deposit/);
      if (depM && method === 'POST') {
        const s = cashSessions.find((x) => x.id === depM[1]);
        if (s && !s.depositedMovementId) {
          s.depositedMovementId = `mov-${Date.now()}`;
          // Reflete o depósito na Tesouraria: sai do caixa, entra no banco escolhido.
          try {
            const b = JSON.parse(String(init?.body ?? '{}'));
            const cash = treasuryAccounts.find((a) => a.id === s.accountId);
            const bank = treasuryAccounts.find((a) => a.id === b.bankAccountId);
            const amt = s.countedAmount ?? 0;
            if (cash) cash.balance -= amt;
            if (bank) bank.balance += amt;
          } catch { /* corpo vazio */ }
        }
        return json({ id: depM[1], depositedMovementId: s?.depositedMovementId ?? null }, 200);
      }
      if (url.includes('/cash-sessions/open') && method === 'POST') {
        try {
          const b = JSON.parse(String(init?.body ?? '{}'));
          const s: DemoCashSession = {
            id: `cs${Date.now()}`, accountId: b.accountId ?? 'ta3', eventLabel: b.eventLabel ?? null,
            status: 'open', countedAmount: null, openedBy: 'Equipe Demo', confirmedBy: null,
            closedAt: null, depositedMovementId: null,
          };
          cashSessions.unshift(s);
          return json(s, 201);
        } catch { return json({ message: 'Corpo inválido.' }, 400); }
      }
      return json(cashSessions);
    }
    // Lançamento manual de entrada (D-05) — recebimento fora do PSP.
    if (url.includes('/api/finance/entries')) {
      return json({ id: `me${Date.now()}`, amount: 0, source: 'manual', status: 'confirmed' }, 201);
    }

    // Área interna (dashboard) — específicos primeiro, depois um default seguro.
    if (url.includes('/api/finance/settings')) return json(financeSettings);
    if (url.includes('/api/finance/team/bootstrap')) return json(bootstrap);
    if (url.includes('/api/reporting/overview')) return json(overview);
    if (url.includes('/api/reporting/timeseries')) return json(timeseries);
    if (url.includes('/api/reporting/by-unit')) return json(byUnit);
    if (url.includes('/api/crm/donors')) return json(donors);
    if (/\/receipts(\?|$|\/)/.test(url)) return json(receipts);
    if (url.includes('/api/organizations')) {
      if ((init?.method ?? 'GET').toString().toUpperCase() === 'POST') {
        try {
          const b = JSON.parse(String(init?.body ?? '{}'));
          // Igual ao backend: sem parentId, aninha sob a raiz da comunidade.
          const root = myOrgs.find((o) => o.parentId == null);
          const org = { id: `org${Date.now()}`, name: String(b.name ?? 'Unidade'), parentId: b.parentId ?? root?.id ?? null, slug: 'demo' };
          myOrgs.push(org);
          return json(org, 201);
        } catch { return json({ message: 'Corpo inválido.' }, 400); }
      }
      return json(myOrgs);
    }
    if (url.includes('/organizations')) return json(myOrgs);

    // Demonstrações — "income-segregated" contém "income"; testar primeiro.
    if (url.includes('/reports/income-segregated')) return json(reportSegregated);
    if (url.includes('/reports/income')) return json(reportIncome);
    if (url.includes('/reports/balance-sheet')) return json(reportBalanceSheet);
    if (url.includes('/reports/dmpl')) return json(reportDmpl);
    if (url.includes('/reports/cashflow')) return json(reportCashFlow);
    if (url.includes('/reports/snapshots')) return json(snapshots);

    // Qualquer outra rota do BFF: default seguro (lista vazia) — as telas tratam .catch.
    if (url.includes('/api/') || url.includes('/auth/')) return json([]);

    return real(input, init);
  };
  return true;
}
