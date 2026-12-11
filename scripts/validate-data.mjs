// Проверка целостности данных: запускается в `npm test` и в CI.
import { readFileSync, existsSync } from 'node:fs';
import { checkPerson, checkPlaces, excerptFound } from './lib-data.mjs';
const D = new URL('../src/data/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, D)));
const persons = read('persons.json');
const places = read('places.json');
const topics = read('topics.json');
const events = existsSync(new URL('events.json', D)) ? read('events.json') : [];
const errors = [];
const warns = [];

const ids = new Set();
for (const p of persons) {
  if (ids.has(p.id)) errors.push(`duplicate id ${p.id}`);
  ids.add(p.id);
}
const topicIds = new Set(topics.map((t) => t.id));
errors.push(...checkPlaces(places));
for (const p of persons) {
  // draft-карточки (черновики учителя) проверяются мягко; core и extra — полностью
  errors.push(...checkPerson(p, places, { personIds: ids, topicIds, strict: p.status !== 'draft' }));
  if (p.portrait?.src && !/^https?:/.test(p.portrait.src)) {
    const f = new URL('../public/' + p.portrait.src.replace(/^\.?\//, ''), import.meta.url);
    if (!existsSync(f)) errors.push(`${p.id}: portrait file missing ${p.portrait.src}`);
    else if (readFileSync(f).length > 60 * 1024) errors.push(`${p.id}: portrait > 60 KB`);
  }
}
// у каждой личности есть тема; связи симметричны
const inTopic = new Set(topics.flatMap((t) => t.persons));
for (const p of persons) if (p.status !== 'draft' && !inTopic.has(p.id)) errors.push(`${p.id}: не входит ни в одну тему`);
const byId = new Map(persons.map((p) => [p.id, p]));
for (const p of persons) for (const r of p.related ?? []) if (byId.has(r) && !byId.get(r).related.includes(p.id)) warns.push(`related not symmetric: ${p.id} → ${r}`);
// темы
for (const t of topics) {
  if (!t.persons.length) errors.push(`topic ${t.id}: нет личностей`);
  for (const r of t.persons) if (!ids.has(r)) errors.push(`topic ${t.id}: person ${r} not found`);
  if (!t.question?.kk || !t.question?.ru) errors.push(`topic ${t.id}: question kk/ru`);
  if (!t.sectionTitle?.kk || !t.sectionTitle?.ru) errors.push(`topic ${t.id}: sectionTitle kk/ru`);
  if (!t.objectives?.length) errors.push(`topic ${t.id}: нет целей обучения`);
  for (const o of t.objectives ?? []) if (!o.kk || !o.ru) errors.push(`topic ${t.id}: objective ${o.code || '(без кода)'} kk/ru`);
}
// события
const evIds = new Set();
for (const e of events) {
  if (evIds.has(e.id)) errors.push(`event dup ${e.id}`);
  evIds.add(e.id);
  if (!e.title?.kk || !e.title?.ru || !e.text?.kk || !e.text?.ru) errors.push(`event ${e.id}: kk/ru`);
  if (!e.ref) errors.push(`event ${e.id}: ref`);
  if (e.place && !places[e.place]) errors.push(`event ${e.id}: unknown place ${e.place}`);
  for (const r of e.persons ?? []) if (!ids.has(r)) errors.push(`event ${e.id}: unknown person ${r}`);
}
// все места используются?
const used = new Set([...persons.flatMap((p) => p.path.flatMap((s) => s.places)), ...events.map((e) => e.place).filter(Boolean)]);
for (const k of Object.keys(places)) if (!used.has(k)) warns.push(`place ${k} не используется`);
// статистика quiz: верный ответ не всегда в одной позиции
const pos = [0, 0, 0, 0];
for (const p of persons) for (const q of p.quiz ?? []) pos[q.answer]++;
if (Math.max(...pos) > persons.length * 3 * 0.45) warns.push(`quiz: позиции верных ответов неравномерны ${pos}`);

if (warns.length) console.warn('warnings:\n  ' + warns.join('\n  '));
if (errors.length) {
  console.error(`DATA ERRORS (${errors.length}):\n` + errors.join('\n'));
  process.exit(1);
}
console.log(`OK: ${persons.length} persons (core ${persons.filter((p) => p.status === 'core').length}), ${Object.keys(places).length} places, ${topics.length} topics, ${events.length} events`);
