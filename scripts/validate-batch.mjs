// Самопроверка пакета данных от исполнителя: node scripts/validate-batch.mjs <batch.json>
// batch.json = { persons: [...], places: { key: {...} }, topicLinks: { personId: ["t12"] }, teacherReview: [...], rejected: [...] }
import { readFileSync } from 'node:fs';
import { checkPerson, checkPlaces } from './lib-data.mjs';
const file = process.argv[2];
const batch = JSON.parse(readFileSync(file, 'utf8'));
const D = new URL('../src/data/', import.meta.url);
const basePlaces = JSON.parse(readFileSync(new URL('places.json', D)));
const basePersons = JSON.parse(readFileSync(new URL('persons.json', D)));
const places = { ...basePlaces };
const errors = [];
for (const [k, v] of Object.entries(batch.places ?? {})) {
  if (basePlaces[k]) {
    const o = basePlaces[k];
    if (Math.hypot(o.lat - v.lat, o.lng - v.lng) > 0.3) console.warn(`warn: place ${k}: координаты отличаются от текущих (${o.lat},${o.lng}) → (${v.lat},${v.lng}); объясни в teacherReview, если это уточнение`);
  }
  places[k] = v;
}
errors.push(...checkPlaces(batch.places ?? {}));
const ids = new Set([...basePersons.map((p) => p.id), ...batch.persons.map((p) => p.id)]);
for (const p of batch.persons) {
  errors.push(...checkPerson(p, places, {}));
  for (const r of p.related ?? []) if (!ids.has(r)) console.warn(`warn: ${p.id}: related ${r} не найден среди существующих/этого пакета (проверится при слиянии)`);
  if (!batch.topicLinks?.[p.id]?.length && p.status === 'extra') errors.push(`${p.id}: topicLinks missing (укажите id тем t1..t23)`);
}
if (errors.length) { console.error(`ERRORS (${errors.length}):\n` + errors.join('\n')); process.exit(1); }
console.log(`OK: ${batch.persons.length} persons, ${Object.keys(batch.places ?? {}).length} new places`);
