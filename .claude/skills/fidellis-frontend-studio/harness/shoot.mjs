// Captura screenshots dos estados-chave de uma tela do apps/web, com API/sessão mockadas.
// Uso: BASE_URL=http://localhost:3000 OUT=./shots node shoot.mjs
// Pré-requisito: o apps/web rodando (next dev) no BASE_URL.
import { chromium } from 'playwright';
import { mockApi, tenant } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = process.env.OUT || './shots';
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

async function shoot(name, viewport, prepare) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await mockApi(page);
  await prepare(page);
  await page.waitForTimeout(500);
  const file = `${OUT}/${name}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log('✓', file);
  await ctx.close();
}

const gotoMember = (p) => p.goto(`${BASE}/portal/${tenant}?token=test`, { waitUntil: 'networkidle' });
const gotoLogin = (p) => p.goto(`${BASE}/portal/${tenant}`, { waitUntil: 'networkidle' });

// 1. Login (sem token)
await shoot('portal-login-desktop', DESKTOP, gotoLogin);
await shoot('portal-login-mobile', MOBILE, gotoLogin);

// 2. Membro logado (visão padrão: dízimo mensal)
await shoot('portal-member-desktop', DESKTOP, gotoMember);
await shoot('portal-member-mobile', MOBILE, gotoMember);

// 3. Checkout PIX (preenche uma oferta e envia → tela de pagamento)
await shoot('portal-checkout-pix-mobile', MOBILE, async (p) => {
  await gotoMember(p);
  await p.selectOption('#g-type', 'offering');
  await p.fill('#g-amt', '50');
  await p.selectOption('#g-method', 'pix');
  await p.click('button[type="submit"]');
  await p.waitForSelector('#pix-code');
});

await browser.close();
console.log('Pronto. Screenshots em', OUT);
