// Быстрая проверка доступности (axe-core) на ключевых экранах: node scripts/a11y.mjs (нужен запущенный vite preview на :4173)
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1400, height: 850 }, serviceWorkers: 'block' });
const page = await ctx.newPage();
const shots = [
  ['главная', 'http://localhost:4173/', null],
  ['карточка', 'http://localhost:4173/#/p/tashenev', null],
  ['ВСО', 'http://localhost:4173/#/vso', null],
  ['тест', 'http://localhost:4173/#/quiz', null],
  ['credits', 'http://localhost:4173/#/credits', null],
  ['admin', 'http://localhost:4173/admin.html', null],
];
for (const [name, url] of shots) {
  await page.goto(url);
  await page.waitForTimeout(1200);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  console.log(`== ${name}: ${r.violations.length} нарушений`);
  for (const v of r.violations) console.log(`  [${v.impact}] ${v.id}: ${v.help} — ${v.nodes.length} шт. (${v.nodes[0].target.join(' ')})`);
}
await b.close();
