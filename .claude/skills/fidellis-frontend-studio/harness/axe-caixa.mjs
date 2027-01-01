// Auditoria AAA (axe-core) do Caixa nos estados-chave (lista + modal de contagem), 2 temas.
// Uso: BASE_URL=http://localhost:3000 node axe-caixa.mjs
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const accounts = [
  { id: 'c1', organizationId: 'org1', name: 'Caixa da secretaria', kind: 'cash', openingBalance: 0, balance: 1200, active: true },
  { id: 'b1', organizationId: 'org1', name: 'Banco do Brasil', kind: 'bank', openingBalance: 0, balance: 30000, active: true },
];
const open = { id: 's-open', accountId: 'c1', eventLabel: 'Missa de domingo 10h', status: 'open', countedAmount: null, openedBy: 'Ivina', confirmedBy: null, closedAt: null, depositedMovementId: null };
const closed = { id: 's-closed', accountId: 'c1', eventLabel: 'Missa de sábado 19h', status: 'closed', countedAmount: 840, openedBy: 'Ivina', confirmedBy: 'Pedro', closedAt: '2027-01-01T12:00:00Z', depositedMovementId: null };

function mock(page, sessions) {
  return page.route('**/api/**', (route) => {
    const u = route.request().url();
    if (u.includes('/cash-sessions')) return route.fulfill({ json: sessions });
    if (u.includes('/treasury/accounts')) return route.fulfill({ json: accounts });
    return route.fulfill({ json: {} });
  });
}

const browser = await chromium.launch();
for (const theme of ['light', 'dark']) {
  for (const [name, sessions, openModal] of [['inicio', [], false], ['lista', [open, closed], false], ['contagem', [open], true]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.addInitScript((th) => {
      sessionStorage.setItem('fidellis.session', JSON.stringify({ accessToken: 't', user: { email: 'i@x.org', displayName: 'Ivina' }, tenants: [{ tenantId: 't1', slug: 'demo', name: 'P', role: 'admin' }], activeTenant: 'demo' }));
      localStorage.setItem('fidellis.theme', th);
      if (document.documentElement) document.documentElement.dataset.theme = th;
    }, theme);
    await mock(page, sessions);
    await page.goto(`${BASE}/dashboard/caixa`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    if (openModal) {
      await page.click('button:has-text("Contar e conferir")');
      await page.waitForSelector('.cx-count');
      await page.click('button:has-text("Contar cédula por cédula")');
      await page.waitForSelector('.cx-denom-grid');
      await page.waitForTimeout(200);
    }
    const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag2aaa', 'wcag21aaa']);
    const results = await (openModal ? builder.include('.modal-panel') : builder.include('.caixa')).analyze();
    const by = (imp) => results.violations.filter((v) => v.impact === imp).length;
    console.log(`\n== ${theme} / ${name} ==`);
    console.log(`violações: ${results.violations.length} (crítico ${by('critical')}, sério ${by('serious')}, moderado ${by('moderate')}, leve ${by('minor')})`);
    for (const v of results.violations) {
      console.log(`  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nós)`);
      if (v.id.startsWith('color-contrast')) for (const n of v.nodes) console.log(`      · ${n.target.join(' ')}`);
    }
    await ctx.close();
  }
}
await browser.close();
