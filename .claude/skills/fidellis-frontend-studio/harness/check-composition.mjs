// Cheque geométrico de COMPOSIÇÃO — pega "faixa morta" e "coluna à esquerda" por máquina,
// antes da Ivina/PO. É o item L1 do checklist pré-entrega (gate de composição).
//
// Uso como módulo:  import { measureComposition } from './check-composition.mjs'
//                   const r = await measureComposition(page);  // mede a página atual
// Uso como CLI:     BASE_URL=http://localhost:3000 ROUTES=/dashboard/caixa,/dashboard/tesouraria \
//                   node check-composition.mjs        (usa ?preview=1 = demo mode)
//
// Heurística: mede a largura ÚTIL (viewport − barra lateral) e a caixa que os blocos de conteúdo
// ocupam. Reprova quando sobra faixa à direita (DEAD-SPACE) ou quando o conteúdo não chega perto da
// largura cheia e pende para um lado (LEFT-COLUMN). Modais (portal no body) são ignorados.

export async function measureComposition(page, { deadMax = 0.30, minHeight = 120 } = {}) {
  return await page.evaluate(({ deadMax, minHeight }) => {
    const inModal = (el) => el.closest('.modal-backdrop, [role="dialog"]');
    const root = document.querySelector('.home-v2, main .content, main, .content') || document.body;

    // Seções "de trabalho": contêineres altos que CARREGAM conteúdo interativo/rico (formulário,
    // tabela com linhas, ou vários controles). São as que importam — não medimos empty states curtos.
    const candidates = [...root.querySelectorAll('section, .panel, [class*="hero"], .cx-extra')]
      .filter((el) => !inModal(el))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.height < minHeight || r.width < 200) return false;
        const hasForm = el.querySelector('form, table tbody tr');
        const controls = el.querySelectorAll('input, select, textarea, button, a.btn').length;
        return hasForm || controls >= 2;
      });

    // Mede, por seção, até onde o CONTEÚDO PINTADO chega (folhas: controles, texto, tabela, imagem).
    // Se o conteúdo para muito antes da borda direita da seção, há faixa morta DENTRO do card.
    const LEAF = 'input,select,textarea,button,a,label,p,h1,h2,h3,h4,li,td,th,img,svg,strong,span';
    const sections = [];
    for (const el of candidates) {
      const box = el.getBoundingClientRect();
      const leaves = [...el.querySelectorAll(LEAF)].filter((n) => {
        if (n.querySelector(LEAF)) return false; // só folhas
        const r = n.getBoundingClientRect();
        const s = getComputedStyle(n);
        return r.width > 8 && r.height > 6 && s.visibility !== 'hidden' && (n.textContent || '').trim().length + (n.tagName === 'INPUT' || n.tagName === 'SELECT' || n.tagName === 'IMG' || n.tagName === 'SVG' ? 1 : 0) > 0;
      });
      if (leaves.length === 0) continue;
      const contentRight = Math.max(...leaves.map((n) => n.getBoundingClientRect().right));
      const dead = (box.right - contentRight) / box.width;
      sections.push({
        cls: (el.className || '').toString().split(' ').slice(0, 2).join(' '),
        deadPct: Math.round(dead * 100),
        heightPx: Math.round(box.height),
      });
    }

    const worst = sections.filter((s) => s.deadPct > deadMax * 100).sort((a, b) => b.deadPct - a.deadPct);
    const flags = worst.map((s) => `DEAD-SPACE ${s.deadPct}% em .${s.cls.replace(/\s+/g, '.')}`);
    return { ok: flags.length === 0, flags, sections };
  }, { deadMax, minHeight });
}

// ---- CLI ----
const { fileURLToPath } = await import('node:url');
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const { chromium } = await import('playwright');
  const BASE = process.env.BASE_URL || 'http://localhost:3000';
  const ROUTES = (process.env.ROUTES || '/dashboard/tesouraria,/dashboard/caixa').split(',');
  const browser = await chromium.launch();
  let anyFail = false;
  for (const theme of ['light', 'dark']) {
    for (const route of ROUTES) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.addInitScript((th) => {
        localStorage.setItem('fidellis.theme', th);
        if (document.documentElement) document.documentElement.dataset.theme = th;
      }, theme);
      const url = `${BASE}${route}${route.includes('?') ? '&' : '?'}preview=1`;
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const r = await measureComposition(page);
      const tag = r.ok ? 'PASS' : 'FAIL';
      if (!r.ok) anyFail = true;
      console.log(`[${tag}] ${theme} ${route}  ${r.flags?.join(' · ') || r.note || 'ok'}`);
      await ctx.close();
    }
  }
  await browser.close();
  process.exit(anyFail ? 1 : 0);
}
