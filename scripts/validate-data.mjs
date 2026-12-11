// Проверка целостности данных: запускается в `npm test` и в CI.
import { readFileSync } from 'node:fs';
const D = new URL('../src/data/', import.meta.url);
const persons = JSON.parse(readFileSync(new URL('persons.json', D)));
const places = JSON.parse(readFileSync(new URL('places.json', D)));
const topics = JSON.parse(readFileSync(new URL('topics.json', D)));
const errors = [];
const ids = new Set();
for (const p of persons) {
  if (ids.has(p.id)) errors.push(`duplicate id ${p.id}`);
  ids.add(p.id);
  if (!p.name?.kk) errors.push(`${p.id}: name.kk empty`);
  if (!Array.isArray(p.path) || p.path.length === 0) errors.push(`${p.id}: empty path`);
  for (const s of p.path ?? []) for (const k of s.places) if (!places[k]) errors.push(`${p.id}: unknown place ${k}`);
  if (!p.path?.some((s) => s.places.length)) errors.push(`${p.id}: no mappable place`);
}
for (const p of persons) for (const r of p.related ?? []) if (!ids.has(r)) errors.push(`${p.id}: related ${r} not found`);
for (const t of topics) for (const r of t.persons) if (!ids.has(r)) errors.push(`topic ${t.id}: person ${r} not found`);
for (const [k, v] of Object.entries(places)) {
  if (typeof v.lat !== 'number' || typeof v.lng !== 'number') errors.push(`place ${k}: bad coords`);
}
if (errors.length) {
  console.error('DATA ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`OK: ${persons.length} persons, ${Object.keys(places).length} places, ${topics.length} topics`);
