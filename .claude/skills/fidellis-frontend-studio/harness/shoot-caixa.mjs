// Screenshots do Caixa (/dashboard/caixa) — Camada 4: origem, formas de recebimento, depósito 2 fases, trilha.
// Uso: BASE_URL=http://localhost:3000 OUT=./shots/caixa node shoot-caixa.mjs
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = process.env.OUT || './shots/caixa';
const DESKTOP = { width: 1280, height: 900 };
const MOBILE = { width: 390, height: 844 };

const accounts = [
  { id: 'c1', organizationId: 'org1', name: 'Caixa da secretaria', kind: 'cash', openingBalance: 0, balance: 1200, active: true },
  { id: 'b1', organizationId: 'org1', name: 'Banco do Brasil', kind: 'bank', openingBalance: 0, balance: 30000, active: true },
];

const base = {
  accountId: 'c1', originType: 'collection', originOccurredAt: '2027-01-01',
  amountCredit: 0, amountDebit: 0, amountPix: 0, destinationAccountId: null,
  openedBy: 'Ivina', openedAt: '2027-01-01T10:00:00Z', confirmedBy: null, closedAt: null,
  depositedMovementId: null, depositStatus: 'none', depositedBy: null, depositedAt: null,
  depositConfirmedBy: null, depositConfirmedAt: null,
};
const S = {
  open: { ...base, id: 's-open', eventLabel: 'Missa de domingo 10h', status: 'open', countedAmount: null },
  toDeposit: { ...base, id: 's-dep', eventLabel: 'Festa junina', originType: 'event', status: 'closed', countedAmount: 320, confirmedBy: 'Pedro', closedAt: '2027-01-01T12:00:00Z' },
  inTransit: { ...base, id: 's-tr', eventLabel: 'Retiro de Carnaval', originType: 'retreat', status: 'closed', countedAmount: 500, amountPix: 90, destinationAccountId: 'b1', confirmedBy: 'Pedro', closedAt: '2027-01-01T12:00:00Z', depositedMovementId: 'm1', depositStatus: 'in_transit', depositedBy: 'Ivina', depositedAt: '2027-01-02T09:00:00Z' },
  confirmed: { ...base, id: 's-cf', eventLabel: 'Missa de sábado 19h', status: 'closed', countedAmount: 840, amountCredit: 120, amountDebit: 60, amountPix: 200, destinationAccountId: 'b1', confirmedBy: 'Pedro', closedAt: '2026-12-30T12:00:00Z', depositedMovementId: 'm2', depositStatus: 'confirmed', depositedBy: 'Ivina', depositedAt: '2026-12-31T09:00:00Z', depositConfirmedBy: 'Pedro', depositConfirmedAt: '2027-01-01T09:00:00Z' },
};

function mock(page, sessions) {
  return page.route('**/api/**', (route) => {
    const u = route.request().url();
    const m = route.request().method();
    if (u.includes('/cash-sessions') && u.includes('/close') && m === 'POST') return route.fulfill({ json: { ...S.open, status: 'closed', countedAmount: 840 } });
    if (u.includes('/cash-sessions') && u.includes('/confirm-deposit') && m === 'POST') return route.fulfill({ json: { ...S.inTransit, depositStatus: 'confirmed' } });
    if (u.includes('/cash-sessions') && u.includes('/deposit') && m === 'POST') return route.fulfill({ json: { ...S.toDeposit, depositStatus: 'in_transit', depositedAt: '2027-01-02T09:00:00Z' } });
    if (u.includes('/cash-sessions/open') && m === 'POST') return route.fulfill({ json: S.open });
    if (m === 'PATCH' && /cash-sessions\/[^/?]+$/.test(u.split('?')[0])) return route.fulfill({ json: { ...S.open, eventLabel: 'Missa das 19h' } });
    if (m === 'DELETE') return route.fulfill({ status: 204, body: '' });
    if (u.includes('/cash-sessions')) return route.fulfill({ json: sessions });
    if (u.includes('/treasury/accounts')) return route.fulfill({ json: accounts });
    return route.fulfill({ json: {} });
  });
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

async function shoot(name, viewport, sessions, { theme = 'light', count = false, forms = false, deposit = false, confirm = false, trail = false, edit = false, del = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.addInitScript((th) => {
    sessionStorage.setItem('fidellis.session', JSON.stringify({ accessToken: 't', refreshToken: 't', user: { email: 'ivina@paroquia.org.br', displayName: 'Ivina Souza' }, tenants: [{ tenantId: 't1', slug: 'demo', name: 'Paróquia', role: 'admin' }], activeTenant: 'demo' }));
    localStorage.setItem('fidellis.theme', th);
    if (document.documentElement) document.documentElement.dataset.theme = th;
  }, theme);
  await mock(page, sessions);
  await page.goto(`${BASE}/dashboard/caixa`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  if (count) {
    await page.click('button:has-text("Contar e conferir")');
    await page.waitForSelector('.cx-count');
    await page.click('button:has-text("Contar cédula por cédula")');
    await page.waitForSelector('.cx-denom-grid');
    const inputs = page.locator('.cx-denom input');
    await inputs.nth(1).fill('4'); await inputs.nth(3).fill('10'); await inputs.nth(5).fill('8');
    if (forms) {
      await page.click('summary:has-text("cartão ou PIX")');
      await page.waitForSelector('.cx-forms');
      await page.locator('#cx-credit').fill('120');
      await page.locator('#cx-pix').fill('200');
    }
    await page.waitForTimeout(300);
  }
  if (deposit) { await page.click('button:has-text("Registrar depósito")'); await page.waitForSelector('.tes-confirm'); await page.waitForTimeout(250); }
  if (confirm) { await page.click('button:has-text("Confirmar que caiu")'); await page.waitForSelector('.tes-confirm'); await page.waitForTimeout(250); }
  if (trail) { await page.click('button:has-text("Ver trilha")'); await page.waitForSelector('.cx-trail'); await page.waitForTimeout(250); }
  if (edit) { await page.click('.cx-hero-minor button:has-text("Editar")'); await page.waitForSelector('.cx-edit'); await page.waitForTimeout(250); }
  if (del) { await page.click('.cx-hero-minor button:has-text("Excluir")'); await page.waitForSelector('button:has-text("Sim, excluir")'); await page.waitForTimeout(250); }
  const modal = count || deposit || confirm || trail || edit || del;
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: !modal });
  console.log('✓', `${OUT}/${name}.png`);
  await ctx.close();
}

const LIST = [S.toDeposit, S.inTransit, S.confirmed];
// Estados principais (desktop + mobile)
await shoot('caixa-start-desktop', DESKTOP, []);
await shoot('caixa-start-mobile', MOBILE, []);
await shoot('caixa-open-desktop', DESKTOP, [S.open]);
await shoot('caixa-edit-light', DESKTOP, [S.open], { edit: true });
await shoot('caixa-delete-light', DESKTOP, [S.open], { del: true });
await shoot('caixa-list-desktop', DESKTOP, LIST);
await shoot('caixa-list-mobile', MOBILE, LIST);
await shoot('caixa-list-dark', DESKTOP, LIST, { theme: 'dark' });
// Fluxo contar e conferir (espécie + formas)
await shoot('caixa-count-light', DESKTOP, [S.open], { count: true });
await shoot('caixa-count-forms-light', DESKTOP, [S.open], { count: true, forms: true });
await shoot('caixa-count-forms-dark', DESKTOP, [S.open], { theme: 'dark', count: true, forms: true });
// Depósito 2 fases
await shoot('caixa-deposit-light', DESKTOP, LIST, { deposit: true });
await shoot('caixa-confirm-light', DESKTOP, LIST, { confirm: true });
// Trilha de auditoria
await shoot('caixa-trail-light', DESKTOP, LIST, { trail: true });
await shoot('caixa-trail-dark', DESKTOP, LIST, { theme: 'dark', trail: true });

await browser.close();
console.log('Pronto. Screenshots em', OUT);
