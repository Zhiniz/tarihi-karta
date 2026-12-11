// Одноразовое слияние пакетов от исполнителей в src/data/*.json (идемпотентно: всегда стартует с base/).
// node scripts/merge-batches.mjs <base-dir> <batches-dir>
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const [, , baseDir, batchDir] = process.argv;
const out = new URL('../src/data/', import.meta.url);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const persons = read(join(baseDir, 'persons.json'));
const places = read(join(baseDir, 'places.json'));
const topics = read(join(baseDir, 'topics.json'));

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

const files = readdirSync(batchDir).filter((f) => /^(core|extra)-.*\.json$/.test(f)).sort();
const byId = new Map(persons.map((p) => [p.id, p]));
const review = [];
const rejected = [];
const warnings = [];
const topicLinks = {};
const placeSources = {};
for (const f of files) {
  const b = read(join(batchDir, f));
  for (const [k, v] of Object.entries(b.places ?? {})) {
    if (places[k] && placeSources[k]) {
      const o = places[k];
      if (Math.hypot(o.lat - v.lat, o.lng - v.lng) > 0.15) warnings.push(`place ${k}: ${placeSources[k]} (${o.lat},${o.lng}) vs ${f} (${v.lat},${v.lng}) — оставлено первое`);
      else if (!o.name.ru && v.name.ru) o.name.ru = v.name.ru;
      continue;
    }
    if (places[k] && Math.hypot(places[k].lat - v.lat, places[k].lng - v.lng) > 0.15) warnings.push(`place ${k}: base→${f} coords changed (${places[k].lat},${places[k].lng})→(${v.lat},${v.lng})`);
    places[k] = v;
    placeSources[k] = f;
  }
  for (const p of b.persons) {
    const old = byId.get(p.id);
    if (p.status === 'core') {
      if (!old) { warnings.push(`${f}: core ${p.id} not in base`); continue; }
      Object.assign(old, p, { order: old.order, sections: old.sections, objectives: old.objectives });
    } else {
      if (old) { warnings.push(`${f}: duplicate id ${p.id}`); continue; }
      const q = { ...p, order: 0 };
      persons.push(q); byId.set(q.id, q);
    }
  }
  Object.assign(topicLinks, b.topicLinks ?? {});
  for (const r of b.teacherReview ?? []) review.push({ batch: f, text: r });
  for (const r of b.rejected ?? []) rejected.push({ batch: f, ...r });
}

// порядок: core как есть; extras — по классу и году рождения
const core = persons.filter((p) => p.status === 'core').sort((a, b) => a.order - b.order);
const extra = persons.filter((p) => p.status !== 'core').sort((a, b) => a.grade - b.grade || a.born - b.born);
const all = [...core, ...extra];
all.forEach((p, i) => (p.order = i + 1));

// темы: связи персон → темы
const tById = new Map(topics.map((t) => [t.id, t]));
for (const [pid, tids] of Object.entries(topicLinks)) {
  const p = byId.get(pid);
  if (!p) continue;
  for (const tid of tids) {
    const t = tById.get(tid);
    if (!t) { warnings.push(`${pid}: unknown topic ${tid}`); continue; }
    if (!t.persons.includes(pid)) t.persons.push(pid);
  }
}
for (const p of all) if (p.status === 'extra') {
  const ts = topics.filter((t) => t.persons.includes(p.id));
  p.sections = [...new Set(ts.map((t) => t.section))];
  p.objectives = [];
}

// перемешиваем варианты quiz детерминированно (чтобы верный не всегда был первым)
for (const p of all) {
  const rnd = mulberry32(hash(p.id));
  p.quiz.forEach((q, qi) => {
    const idx = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    // гарантируем разные позиции верного ответа в одной карточке
    q.options = idx.map((i) => q.options[i]);
    q.answer = idx.indexOf(q.answer);
  });
  const used = new Set();
  p.quiz.forEach((q) => {
    if (used.has(q.answer)) {
      const target = [0, 1, 2, 3].find((x) => !used.has(x));
      [q.options[q.answer], q.options[target]] = [q.options[target], q.options[q.answer]];
      q.answer = target;
    }
    used.add(q.answer);
  });
}

// related: симметричные связи + relatedText из имён
const ids = new Set(all.map((p) => p.id));
for (const p of all) p.related = [...new Set((p.related ?? []).filter((r) => { if (!ids.has(r)) { warnings.push(`${p.id}: related ${r} не существует — удалено`); return false; } return r !== p.id; }))];
for (const p of all) for (const r of p.related) { const q = byId.get(r); if (q && !q.related.includes(p.id)) q.related.push(p.id); }
const short = (n) => n.kk.split(' ').map((w, i, a) => (i < a.length - 1 ? w[0] + '.' : w)).join(' ');
for (const p of all) p.relatedText = p.related.map((r) => short(byId.get(r).name)).join(', ');

writeFileSync(new URL('persons.json', out), JSON.stringify(all, null, 2) + '\n');
writeFileSync(new URL('places.json', out), JSON.stringify(places, null, 2) + '\n');
writeFileSync(new URL('topics.json', out), JSON.stringify(topics, null, 2) + '\n');
writeFileSync(join(batchDir, 'merge-report.json'), JSON.stringify({ review, rejected, warnings }, null, 2));
console.log(`persons ${all.length} (core ${core.length}, extra ${extra.length}), places ${Object.keys(places).length}, review ${review.length}, rejected ${rejected.length}`);
if (warnings.length) console.log('WARNINGS:\n' + warnings.join('\n'));
