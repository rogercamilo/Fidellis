// Screenshots do Caixa (/dashboard/caixa) — jornada guiada + contagem por denominação.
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

// Estados de sessão para os diferentes cenários da tela.
const S = {
  open: { id: 's-open', accountId: 'c1', eventLabel: 'Missa de domingo 10h', status: 'open', countedAmount: null, openedBy: 'Ivina', confirmedBy: null, closedAt: null, depositedMovementId: null },
  closed: { id: 's-closed', accountId: 'c1', eventLabel: 'Missa de sábado 19h', status: 'closed', countedAmount: 840, openedBy: 'Ivina', confirmedBy: 'Pedro', closedAt: '2027-01-01T12:00:00Z', depositedMovementId: null },
  deposited: { id: 's-dep', accountId: 'c1', eventLabel: 'Missa de domingo 8h', status: 'closed', countedAmount: 1260.5, openedBy: 'Ivina', confirmedBy: 'Pedro', closedAt: '2026-12-28T12:00:00Z', depositedMovementId: 'mov1' },
};

function mock(page, sessions) {
  return page.route('**/api/**', (route) => {
    const u = route.request().url();
    const m = route.request().method();
    if (u.includes('/cash-sessions') && u.includes('/close') && m === 'POST') return route.fulfill({ json: { ...S.open, status: 'closed', countedAmount: 840 } });
    if (u.includes('/cash-sessions') && u.includes('/deposit') && m === 'POST') return route.fulfill({ json: { id: 's-closed', depositedMovementId: 'mov9' } });
    if (u.includes('/cash-sessions/open') && m === 'POST') return route.fulfill({ json: S.open });
    if (u.includes('/cash-sessions')) return route.fulfill({ json: sessions });
    if (u.includes('/treasury/accounts')) return route.fulfill({ json: accounts });
    if (u.includes('/manual-entries') || u.includes('/manual')) return route.fulfill({ json: { id: 'me1' } });
    return route.fulfill({ json: {} });
  });
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

async function shoot(name, viewport, sessions, { theme = 'light', count = false, denom = false, deposit = false, extra = false } = {}) {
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
    if (denom) {
      await page.click('button:has-text("Contar cédula por cédula")');
      await page.waitForSelector('.cx-denom-grid');
      const inputs = page.locator('.cx-denom input');
      await inputs.nth(1).fill('4'); // 4 x R$ 100
      await inputs.nth(3).fill('10'); // 10 x R$ 20
      await inputs.nth(5).fill('8'); // 8 x R$ 5
    }
    await page.waitForTimeout(300);
  }
  if (deposit) {
    await page.click('button:has-text("Depositar no banco")');
    await page.waitForSelector('.tes-confirm');
    await page.waitForTimeout(250);
  }
  if (extra) {
    await page.click('.cx-extra > summary');
    await page.waitForTimeout(250);
  }
  const modal = count || deposit;
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: !modal });
  console.log('✓', `${OUT}/${name}.png`);
  await ctx.close();
}

// Estados principais (desktop + mobile)
await shoot('caixa-start-desktop', DESKTOP, []);
await shoot('caixa-start-mobile', MOBILE, []);
await shoot('caixa-open-desktop', DESKTOP, [S.open]);
await shoot('caixa-list-desktop', DESKTOP, [S.closed, S.deposited]);
await shoot('caixa-list-dark', DESKTOP, [S.closed, S.deposited], { theme: 'dark' });
// Fluxo contar e conferir
await shoot('caixa-count-light', DESKTOP, [S.open], { count: true });
await shoot('caixa-count-denom-light', DESKTOP, [S.open], { count: true, denom: true });
await shoot('caixa-count-denom-dark', DESKTOP, [S.open], { theme: 'dark', count: true, denom: true });
// Depósito
await shoot('caixa-deposit-light', DESKTOP, [S.closed], { deposit: true });
// Dinheiro por fora (secundário aberto)
await shoot('caixa-extra-light', DESKTOP, [], { extra: true });

await browser.close();
console.log('Pronto. Screenshots em', OUT);
