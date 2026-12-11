// Общая логика проверки данных: используется validate-data.mjs (весь набор) и validate-batch.mjs (пакеты от исполнителей).
import { readFileSync } from 'node:fs';

const CATEGORIES = ['alash', 'uprising', 'state', 'repression', 'science', 'culture', 'war', 'zheltoksan', 'independence'];
const KZ_BOX = { latMin: 40.4, latMax: 55.6, lngMin: 46.3, lngMax: 87.5 };
const LOOKALIKE = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', i: 'і', k: 'к', m: 'м', h: 'һ', t: 'т', b: 'в' };

/** Нормализация для поиска цитаты в тексте учебника: без пробелов/знаков, латинские двойники → кириллица. */
export function norm(s) {
  return [...s.toLowerCase()]
    .map((ch) => LOOKALIKE[ch] ?? ch)
    .filter((ch) => /[\p{L}\p{N}]/u.test(ch))
    .join('')
    .replace(/ә/g, 'а').replace(/ө/g, 'о').replace(/ү/g, 'у').replace(/ұ/g, 'у').replace(/қ/g, 'к').replace(/ғ/g, 'г')
    .replace(/ң/g, 'н').replace(/һ/g, 'х').replace(/і/g, 'и').replace(/ы/g, 'и').replace(/ё/g, 'е').replace(/й/g, 'и');
}

const bookCache = {};
export function bookPages(book) {
  if (bookCache[book]) return bookCache[book];
  const file = book === 'vso' ? 'vso-spec-2026-2027.md' : `textbook-${book}.md`;
  const raw = readFileSync(new URL(`../materials/${file}`, import.meta.url), 'utf8');
  const parts = raw.split(/^=== PDF-бет (\d+) ===$/m);
  const map = new Map();
  for (let i = 1; i < parts.length; i += 2) map.set(Number(parts[i]), norm(parts[i + 1]));
  return (bookCache[book] = map);
}

/** Цитата найдена на странице (допускаются «…» / «...» — каждый сегмент проверяется отдельно, соседние страницы ±1 допустимы). */
export function excerptFound(text, book, page) {
  const pages = bookPages(book);
  const hay = [page - 1, page, page + 1].map((p) => pages.get(p) ?? '').join('');
  const segs = text.split(/…|\.\.\.|\[…\]|\[\.\.\.\]/).map(norm).filter((x) => x.length >= 12);
  if (!segs.length) return false;
  return segs.every((s) => hay.includes(s));
}

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const filled = (v) => typeof v === 'string' && v.trim().length > 0;
const l10nOk = (v) => v && filled(v.kk) && filled(v.ru);

/** Возвращает массив ошибок для одной личности. places — словарь мест (общий). */
export function checkPerson(p, places, { personIds, topicIds, strict = true } = {}) {
  const e = [];
  const E = (m) => e.push(`${p.id}: ${m}`);
  if (!/^[a-z][a-z0-9_]*$/.test(p.id ?? '')) E('bad id');
  if (!CATEGORIES.includes(p.category)) E(`bad category ${p.category}`);
  if (![9, 10].includes(p.grade)) E('bad grade');
  if (!['core', 'extra', 'draft'].includes(p.status)) E('bad status');
  if (!Number.isInteger(p.born) || p.born < 1700 || p.born > 2010) E('bad born');
  if (p.died !== null && (!Number.isInteger(p.died) || p.died < p.born)) E('bad died');
  if (!Array.isArray(p.path) || p.path.length === 0) { E('empty path'); return e; }
  for (const s of p.path) {
    if (!s.text?.trim()) E(`path ${s.n}: empty text`);
    if (strict && !s.textRu?.trim()) E(`path ${s.n}: textRu empty`);
    for (const k of s.places ?? []) if (!places[k]) E(`path ${s.n}: unknown place ${k}`);
    if (s.year != null && (s.year < 1700 || s.year > 2026)) E(`path ${s.n}: bad year ${s.year}`);
  }
  const mapped = new Set(p.path.flatMap((s) => s.places));
  if (mapped.size < 1) E('no mappable place');
  if (p.status === 'extra' && mapped.size < 2) E('extra: path needs >=2 distinct places');
  if (p.status === 'core') {
    if (p.path.some((s) => !s.places.length)) E('core: every path step must be linked to a place');
  }
  if (!strict) return e;
  for (const f of ['name', 'role', 'bio', 'works', 'contribution', 'twoSided', 'vsoQuestion']) {
    if (!l10nOk(p[f])) E(`${f}: kk/ru must both be non-empty`);
  }
  if (p.bio?.kk && (p.bio.kk.match(/[.!?»)]\s|[.!?]$/g) || []).length < 3) E('bio.kk: expected 3–5 sentences');
  // источник
  const se = p.sourceExcerpt;
  if (!se) E('sourceExcerpt missing');
  else {
    if (!l10nOk(se.text) || !l10nOk(se.origin) || !l10nOk(se.question)) E('sourceExcerpt: kk/ru fields must be non-empty');
    else {
      if (wordCount(se.text.kk) > 80) E(`sourceExcerpt.text.kk > 80 words (${wordCount(se.text.kk)})`);
      if (!['9', '10', 'vso'].includes(se.book) || !Number.isInteger(se.page)) E('sourceExcerpt: book/page required');
      else if (!excerptFound(se.text.kk, se.book, se.page)) E(`sourceExcerpt: text NOT FOUND in ${se.book} p.${se.page} (цитата должна быть дословной)`);
      if (!/құндылығ/.test(se.question.kk) || !/шектеулігі/.test(se.question.kk)) E('sourceExcerpt.question.kk must ask about құндылығы мен шектеулігі');
    }
  }
  // quiz
  if (!Array.isArray(p.quiz) || p.quiz.length !== 3) E('quiz: exactly 3 questions required');
  else
    p.quiz.forEach((q, i) => {
      if (!l10nOk(q.q)) E(`quiz ${i}: question kk/ru`);
      if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some((o) => !l10nOk(o))) E(`quiz ${i}: need 4 options with kk/ru`);
      else if (new Set(q.options.map((o) => o.kk)).size !== 4) E(`quiz ${i}: duplicate options`);
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) E(`quiz ${i}: bad answer index`);
    });
  if (!/сынып оқулығы|ВСО/.test(p.textbookRefs ?? '')) E('textbookRefs must cite pages');
  if (p.portrait && !(p.portrait.src && p.portrait.credit && p.portrait.license)) E('portrait: src+credit+license required');
  for (const r of p.related ?? []) {
    if (personIds && !personIds.has(r)) E(`related ${r} not found`);
    if (r === p.id) E('related to self');
  }
  if (topicIds && p.topics) for (const t of p.topics) if (!topicIds.has(t)) E(`unknown topic ${t}`);
  return e;
}

export function checkPlaces(places) {
  const e = [];
  const seen = [];
  for (const [k, v] of Object.entries(places)) {
    if (typeof v.lat !== 'number' || typeof v.lng !== 'number') { e.push(`place ${k}: bad coords`); continue; }
    if (!v.name?.kk || !v.name?.ru) e.push(`place ${k}: name kk/ru required`);
    if (typeof v.approx !== 'boolean') e.push(`place ${k}: approx must be boolean`);
    const inKz = v.lat >= KZ_BOX.latMin && v.lat <= KZ_BOX.latMax && v.lng >= KZ_BOX.lngMin && v.lng <= KZ_BOX.lngMax;
    if (Math.abs(v.lat) > 90 || Math.abs(v.lng) > 180) e.push(`place ${k}: coords out of range`);
    seen.push([k, v, inKz]);
  }
  // дубли: одно и то же имя с разными координатами
  const byName = new Map();
  for (const [k, v] of seen) {
    const key = v.name.kk.toLowerCase().replace(/\s*\(.*?\)\s*/g, '').trim();
    if (byName.has(key)) {
      const [k2, v2] = byName.get(key);
      const d = Math.hypot(v.lat - v2.lat, (v.lng - v2.lng) * Math.cos((v.lat * Math.PI) / 180));
      if (d > 0.2) e.push(`duplicate place name "${v.name.kk}" with different coords: ${k} vs ${k2}`);
    } else byName.set(key, [k, v]);
  }
  return e;
}
