// Verifica o fluxo de criar titular NO MODO DEMO real (?preview=1, dev-preview.ts),
// sem mocks próprios. Uso: BASE_URL=http://localhost:3000 node verify-demo-org.mjs
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(`${BASE}/dashboard/tesouraria?preview=1`, { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
const before = await p.$$eval('#org-select option', (os) => os.map((o) => o.textContent));
console.log('opções ANTES:', JSON.stringify(before));
await p.click('.org-new > summary');
await p.fill('.org-new-row input', 'Casa de Missão Belém');
await p.click('button:has-text("Adicionar")');
await p.waitForSelector('.org-added', { timeout: 5000 });
await p.waitForTimeout(400);
const after = await p.$$eval('#org-select option', (os) => os.map((o) => o.textContent));
const selected = await p.$eval('#org-select', (s) => s.options[s.selectedIndex]?.textContent);
console.log('opções DEPOIS:', JSON.stringify(after));
console.log('selecionado:', JSON.stringify(selected));
await b.close();
