// Помощник для поиска по учебникам: node scripts/tb.mjs <9|10|vso> <regex> [контекст-символов]
// Печатает: PDF-бет, печатный номер страницы (если найден), фрагменты вокруг совпадений.
import { readFileSync } from 'node:fs';
const [, , which, pattern, ctxArg] = process.argv;
const file = which === 'vso' ? 'vso-spec-2026-2027.md' : `textbook-${which}.md`;
const raw = readFileSync(new URL(`../materials/${file}`, import.meta.url), 'utf8');
export function pages() {
  const parts = raw.split(/^=== PDF-бет (\d+) ===$/m);
  const out = [];
  for (let i = 1; i < parts.length; i += 2) {
    const pdf = Number(parts[i]);
    const text = parts[i + 1];
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    // печатный номер: отдельная строка из цифр в конце (или начале) страницы
    let printed = null;
    for (const cand of [lines[lines.length - 1], lines[lines.length - 2], lines[0], lines[1]]) {
      if (cand && /^\d{1,3}$/.test(cand) && Number(cand) <= 200) { printed = Number(cand); break; }
    }
    out.push({ pdf, printed, text });
  }
  return out;
}
if (process.argv[1].endsWith('tb.mjs') && pattern) {
  const re = new RegExp(pattern, 'gi');
  const ctx = Number(ctxArg ?? 120);
  for (const p of pages()) {
    const flat = p.text.replace(/\s+/g, ' ');
    const hits = [...flat.matchAll(re)];
    if (!hits.length) continue;
    console.log(`--- PDF ${p.pdf} | печатная ${p.printed ?? '?'} | совпадений ${hits.length}`);
    for (const h of hits.slice(0, 3)) {
      const a = Math.max(0, h.index - ctx);
      console.log('   …' + flat.slice(a, h.index + h[0].length + ctx) + '…');
    }
  }
}
