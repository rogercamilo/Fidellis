// Auditoria AAA (axe-core) da Tesouraria nos estados-chave, com sessão + BFF mockados.
// Uso: BASE_URL=http://localhost:3000 node axe-tesouraria.mjs
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const BASE = process.env.BASE_URL || 'http://localhost:3000';

const accounts = [
  { id: 'a1', organizationId: 'org1', name: 'Banco do Brasil', kind: 'bank', openingBalance: 30000, balance: 30000, active: true },
  { id: 'a2', organizationId: 'org1', name: 'Caixa da secretaria', kind: 'cash', openingBalance: 12000, balance: 12000, active: true },
  { id: 'a3', organizationId: 'org1', name: 'Banco Caixa Econômica', kind: 'bank', openingBalance: 8000, balance: 8000, active: true },
];
const cf = (p30, p60, p90) => [
  { horizonDays: 30, opening: 50000, expectedInflows: 9000, expectedOutflows: 0, projected: p30 },
  { horizonDays: 60, opening: 50000, expectedInflows: 18000, expectedOutflows: 0, projected: p60 },
  { horizonDays: 90, opening: 50000, expectedInflows: 27000, expectedOutflows: 0, projected: p90 },
];
const STATES = {
  ok: cf(52000, 54000, 56000),
  critical: cf(-8000, -15000, -22000),
};
const payables = [{ id: 'p1', payeeId: 'f1', description: 'Energia', amount: 12000, dueDate: '2027-01-10', status: 'approved', categoryId: null, paidAt: null }];
const organizations = [{ id: 'org1', name: 'Paróquia São João', parentId: null }];

async function mock(page, cashflow) {
  await page.route('**/api/**', (route) => {
    const u = route.request().url();
    if (u.includes('/treasury/accounts')) return route.fulfill({ json: accounts });
    if (u.includes('/treasury/balance')) return route.fulfill({ json: { organizationIds: ['org1'], balance: 50000 } });
    if (u.includes('/treasury/cashflow')) return route.fulfill({ json: cashflow });
    if (u.includes('/payables')) return route.fulfill({ json: payables });
    if (u.includes('/organizations')) return route.fulfill({ json: organizations });
    return route.fulfill({ json: {} });
  });
}

const browser = await chromium.launch();
for (const theme of ['light', 'dark']) {
  for (const [name, cashflow] of Object.entries(STATES)) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.addInitScript((th) => {
      sessionStorage.setItem('fidellis.session', JSON.stringify({ accessToken: 't', user: { email: 'i@x.org', displayName: 'Ivina' }, tenants: [], activeTenant: 'demo' }));
      localStorage.setItem('fidellis.theme', th);
      if (document.documentElement) document.documentElement.dataset.theme = th;
      // Semeia um repasse salvo para auditar os chips de atalho.
      localStorage.setItem('fidellis.tes.transferModels', JSON.stringify([{ id: 'm1', label: 'Repasse mensal da secretaria', fromId: 'a1', toId: 'a2', amount: 2000 }]));
    }, theme);
    await mock(page, cashflow);
    await page.goto(`${BASE}/dashboard/tesouraria`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    // Preenche o form para auditar também a nota e o preview "antes → depois".
    await page.selectOption('#tr-from', { index: 1 }).catch(() => {});
    await page.selectOption('#tr-to', { index: 2 }).catch(() => {});
    await page.fill('#tr-amt', '500').catch(() => {});
    await page.waitForTimeout(200);
    const results = await new AxeBuilder({ page })
      .include('.tes')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag2aaa', 'wcag21aaa'])
      .analyze();
    const by = (imp) => results.violations.filter((v) => v.impact === imp).length;
    console.log(`\n== ${theme} / ${name} ==`);
    console.log(`violações: ${results.violations.length} (crítico ${by('critical')}, sério ${by('serious')}, moderado ${by('moderate')}, leve ${by('minor')})`);
    for (const v of results.violations) {
      console.log(`  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nós)`);
      if (v.id === 'color-contrast' || v.id === 'color-contrast-enhanced') {
        for (const n of v.nodes) console.log(`      · ${n.target.join(' ')}`);
      }
    }
    await ctx.close();
  }
}
await browser.close();
