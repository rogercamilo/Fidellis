// Auditoria AAA (axe-core) do Caixa nos estados-chave (lista + modal de contagem por forma), 2 temas.
// Uso: BASE_URL=http://localhost:3000 node axe-caixa.mjs
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const accounts = [
  { id: 'c1', organizationId: 'org1', name: 'Caixa da secretaria', kind: 'cash', openingBalance: 0, balance: 1200, active: true },
  { id: 'b1', organizationId: 'org1', name: 'Banco do Brasil', kind: 'bank', openingBalance: 0, balance: 30000, active: true },
];
// Camada 4: origem + formas de recebimento + depósito 2 fases + trilha.
const base = {
  accountId: 'c1', originType: 'collection', originOccurredAt: '2027-01-01',
  amountCredit: 0, amountDebit: 0, amountPix: 0, destinationAccountId: null,
  openedBy: 'Ivina', openedAt: '2027-01-01T10:00:00Z', confirmedBy: null, closedAt: null,
  depositedMovementId: null, depositStatus: 'none', depositedBy: null, depositedAt: null,
  depositConfirmedBy: null, depositConfirmedAt: null,
};
const open = { ...base, id: 's-open', eventLabel: 'Missa de domingo 10h', status: 'open', countedAmount: null };
const toDeposit = { ...base, id: 's-dep', eventLabel: 'Festa junina', status: 'closed', countedAmount: 320, confirmedBy: 'Pedro', closedAt: '2027-01-01T12:00:00Z' };
const inTransit = { ...base, id: 's-tr', eventLabel: 'Retiro', originType: 'retreat', status: 'closed', countedAmount: 500, amountPix: 90, destinationAccountId: 'b1', confirmedBy: 'Pedro', closedAt: '2027-01-01T12:00:00Z', depositedMovementId: 'm1', depositStatus: 'in_transit', depositedBy: 'Ivina', depositedAt: '2027-01-02T09:00:00Z' };
const confirmed = { ...base, id: 's-cf', eventLabel: 'Missa de sábado 19h', status: 'closed', countedAmount: 840, amountCredit: 120, amountDebit: 60, amountPix: 200, destinationAccountId: 'b1', confirmedBy: 'Pedro', closedAt: '2026-12-30T12:00:00Z', depositedMovementId: 'm2', depositStatus: 'confirmed', depositedBy: 'Ivina', depositedAt: '2026-12-31T09:00:00Z', depositConfirmedBy: 'Pedro', depositConfirmedAt: '2027-01-01T09:00:00Z' };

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
  for (const [name, sessions, mode] of [
    ['inicio', [], 'none'],
    ['lista', [toDeposit, inTransit, confirmed], 'none'],
    ['contagem', [open], 'count'],
    ['trilha', [confirmed], 'trail'],
    ['editar', [open], 'edit'],
    ['excluir', [open], 'delete'],
  ]) {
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
    let include = '.caixa';
    if (mode === 'count') {
      await page.click('button:has-text("Contar e conferir")');
      await page.waitForSelector('.cx-count');
      await page.click('summary:has-text("cartão ou PIX")');
      await page.waitForSelector('.cx-forms');
      await page.waitForTimeout(200);
      include = '.modal-panel';
    }
    if (mode === 'trail') {
      await page.click('button:has-text("Ver trilha")');
      await page.waitForSelector('.cx-trail');
      await page.waitForTimeout(200);
      include = '.modal-panel';
    }
    if (mode === 'edit') {
      await page.click('.cx-hero-minor button:has-text("Editar")');
      await page.waitForSelector('.cx-edit');
      await page.waitForTimeout(200);
      include = '.modal-panel';
    }
    if (mode === 'delete') {
      await page.click('.cx-hero-minor button:has-text("Excluir")');
      await page.waitForSelector('button:has-text("Sim, excluir")');
      await page.waitForTimeout(200);
      include = '.modal-panel';
    }
    const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag2aaa', 'wcag21aaa']);
    const results = await builder.include(include).analyze();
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
