// Screenshots da Tesouraria (/dashboard/tesouraria) nos 3 estados de severidade.
// Uso: BASE_URL=http://localhost:3000 OUT=./shots/tesouraria node shoot-tesouraria.mjs
// A tela exige sessão (sessionStorage) + chama o BFF /api/finance/treasury/*.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = process.env.OUT || './shots/tesouraria';
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

const accounts = [
  { id: 'a1', organizationId: 'org1', name: 'Banco do Brasil', kind: 'bank', openingBalance: 30000, balance: 30000, active: true },
  { id: 'a2', organizationId: 'org1', name: 'Caixa da secretaria', kind: 'cash', openingBalance: 12000, balance: 12000, active: true },
  { id: 'a3', organizationId: 'org1', name: 'Banco Caixa Econômica', kind: 'bank', openingBalance: 8000, balance: 8000, active: true },
];
const consolidated = 50000;

// cashflow por estado — horizontes 30/60/90 (opening = saldo de hoje).
const cf = (p30, p60, p90) => [
  { horizonDays: 30, opening: consolidated, expectedInflows: 9000, expectedOutflows: consolidated - p30 + 9000, projected: p30 },
  { horizonDays: 60, opening: consolidated, expectedInflows: 18000, expectedOutflows: consolidated - p60 + 18000, projected: p60 },
  { horizonDays: 90, opening: consolidated, expectedInflows: 27000, expectedOutflows: consolidated - p90 + 27000, projected: p90 },
];

const STATES = {
  ok:       { balance: consolidated, cashflow: cf(52000, 54000, 56000) }, // folga acima do colchão
  warn:     { balance: consolidated, cashflow: cf(48000, 20000, 3000) },  // 90d aperta (abaixo do colchão, positivo)
  critical: { balance: consolidated, cashflow: cf(-8000, -15000, -22000) }, // já no 30d o dinheiro não cobre
};

const organizations = [{ id: 'org1', name: 'Paróquia São João', parentId: null }];

// Contas a pagar em aberto → compõem o "comprometido" do card (R$ 12.000).
const payables = [
  { id: 'p1', payeeId: 'f1', description: 'Energia', amount: 4000, dueDate: '2027-01-10', status: 'approved', categoryId: null, paidAt: null },
  { id: 'p2', payeeId: 'f2', description: 'Fornecedor', amount: 8000, dueDate: '2027-01-20', status: 'pending', categoryId: null, paidAt: null },
  { id: 'p3', payeeId: 'f3', description: 'Já pago', amount: 5000, dueDate: '2026-12-01', status: 'paid', categoryId: null, paidAt: '2026-12-01' },
];

async function mock(page, state) {
  const orgList = [...organizations]; // stateful: um titular cadastrado passa a aparecer nas GETs
  await page.route('**/api/**', (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/treasury/transfers')) return route.fulfill({ json: { outflowId: 'o1', inflowId: 'i1', amount: 500 } });
    if (url.includes('/treasury/accounts') && method === 'POST') return route.fulfill({ json: { id: 'a9', organizationId: 'org1', name: 'Nova', kind: 'bank', openingBalance: 0, balance: 0, active: true } });
    if (url.includes('/treasury/accounts')) return route.fulfill({ json: accounts });
    if (url.includes('/treasury/balance')) return route.fulfill({ json: { organizationIds: ['org1'], balance: state.balance } });
    if (url.includes('/treasury/cashflow')) return route.fulfill({ json: state.cashflow });
    if (url.includes('/payables')) return route.fulfill({ json: payables });
    // Reproduz o backend real: o POST cria, mas o GET /mine NÃO devolve o novo (ainda não vinculado).
    // A correção do front deve, mesmo assim, mostrá-lo selecionado na lista.
    if (url.includes('/organizations') && method === 'POST') {
      return route.fulfill({ json: { id: 'org2', name: 'Missão Quixelô', parentId: 'org1' } });
    }
    if (url.includes('/organizations')) return route.fulfill({ json: orgList });
    return route.fulfill({ json: {} });
  });
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

async function shoot(name, viewport, stateKey, { theme = 'light', openModal = false, transfer = null, createAccount = false, addOwner = false, preview = false, seedModel = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  // injeta sessão + tema ANTES de qualquer script da página rodar
  await page.addInitScript(({ th, seed }) => {
    sessionStorage.setItem('fidellis.session', JSON.stringify({ accessToken: 'test-token', refreshToken: 'test', user: { email: 'ivina@paroquia.org.br', displayName: 'Ivina Souza' }, tenants: [], activeTenant: 'demo' }));
    localStorage.setItem('fidellis.theme', th);
    document.documentElement.dataset.theme = th;
    if (seed) {
      localStorage.setItem('fidellis.tes.transferModels', JSON.stringify([
        { id: 'm1', label: 'Repasse mensal da secretaria', fromId: 'a1', toId: 'a2', amount: 2000 },
      ]));
    } else {
      localStorage.removeItem('fidellis.tes.transferModels');
    }
  }, { th: theme, seed: seedModel });
  await mock(page, STATES[stateKey]);
  await page.goto(`${BASE}/dashboard/tesouraria`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800); // deixa o recharts animar e assentar
  if (openModal) {
    await page.click('.tes-proj-table-btn');
    await page.waitForSelector('.modal-panel');
    await page.waitForTimeout(300);
  }
  if (preview) {
    // Preenche o form para exibir o preview "antes → depois" inline (sem abrir modal).
    await page.selectOption('#tr-from', { index: 1 });
    await page.selectOption('#tr-to', { index: 2 });
    await page.fill('#tr-amt', '500');
    await page.waitForSelector('.tes-preview');
    await page.waitForTimeout(200);
  }
  if (transfer) {
    await page.selectOption('#tr-from', { index: 1 });
    await page.selectOption('#tr-to', { index: 2 });
    await page.fill('#tr-amt', '500');
    await page.click('button:has-text("Conferir antes de registrar")');
    await page.waitForSelector('.modal-panel');
    if (transfer === 'done') {
      await page.click('button:has-text("Confirmar registro")');
      await page.waitForSelector('.tes-done');
    }
    await page.waitForTimeout(300);
  }
  if (createAccount) {
    await page.selectOption('#org-select', 'org1');
    await page.fill('#acc-name', 'Conta nova de teste');
    await page.click('button:has-text("Criar conta")');
    await page.waitForSelector('.tes-done');
    await page.waitForTimeout(300);
  }
  if (addOwner) {
    await page.click('.org-new > summary');
    await page.fill('.org-new-row input', 'Missão Quixelô');
    await page.click('button:has-text("Adicionar")');
    await page.waitForSelector('.org-added');
    await page.waitForTimeout(300);
  }
  const file = `${OUT}/${name}.png`;
  // modal usa position:fixed → fullPage distorce; captura só a viewport nesses casos.
  await page.screenshot({ path: file, fullPage: !openModal && !transfer && !createAccount });
  // recorte do painel de transferência (nota + atalhos + preview) quando pedido.
  if (preview || seedModel) {
    const panel = page.locator('.panel', { hasText: 'Registrar transferência entre contas' }).first();
    await panel.screenshot({ path: `${OUT}/${name}-panel.png` }).catch(() => {});
  }

  console.log('✓', file);
  await ctx.close();
}

for (const st of ['ok', 'warn', 'critical']) {
  await shoot(`tes-${st}-desktop`, DESKTOP, st);
  await shoot(`tes-${st}-mobile`, MOBILE, st);
}
// Modal da tabela detalhada — tema escuro (desktop) e claro (desktop)
await shoot('tes-modal-dark-desktop', DESKTOP, 'warn', { theme: 'dark', openModal: true });
await shoot('tes-modal-light-desktop', DESKTOP, 'warn', { theme: 'light', openModal: true });
// Linha 1 com alturas igualadas, tema escuro
await shoot('tes-row1-dark-desktop', DESKTOP, 'warn', { theme: 'dark' });
// Fluxo de transferência no modal: conferência e sucesso (tema escuro)
await shoot('tes-transfer-review-dark', DESKTOP, 'ok', { theme: 'dark', transfer: 'review' });
await shoot('tes-transfer-done-dark', DESKTOP, 'ok', { theme: 'dark', transfer: 'done' });
// Degrau 1: preview "antes → depois" inline (claro) e atalhos de repasse salvos (claro + escuro)
await shoot('tes-transfer-preview-light', DESKTOP, 'ok', { theme: 'light', preview: true });
await shoot('tes-transfer-models-light', DESKTOP, 'ok', { theme: 'light', seedModel: true });
await shoot('tes-transfer-models-dark', DESKTOP, 'ok', { theme: 'dark', seedModel: true });
// Sucesso do criar conta no modal (tema escuro)
await shoot('tes-account-done-dark', DESKTOP, 'ok', { theme: 'dark', createAccount: true });
// Cadastro de titular (casa de missão/empreendimento) com confirmação (tema escuro)
await shoot('tes-add-owner-dark', DESKTOP, 'ok', { theme: 'dark', addOwner: true });

await browser.close();
console.log('Pronto. Screenshots em', OUT);
