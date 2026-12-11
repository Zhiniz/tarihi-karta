import personsData from './data/persons.json';
import placesData from './data/places.json';
import topicsData from './data/topics.json';
import eventsData from './data/events.json';
import type { HistEvent, Person, Place, Topic } from './types';
import { catName } from './i18n';

export const persons = (personsData as unknown as Person[]).slice().sort((a, b) => a.order - b.order);
export const places = placesData as unknown as Record<string, Place>;
export const topics = topicsData as unknown as Topic[];
export const events = (eventsData as unknown as HistEvent[]).slice().sort((a, b) => a.year - b.year);
export const byId = new Map(persons.map((p) => [p.id, p]));
export const topicById = new Map(topics.map((t) => [t.id, t]));

export const topicsByPerson = new Map<string, Topic[]>();
for (const tp of topics) for (const id of tp.persons) topicsByPerson.set(id, [...(topicsByPerson.get(id) ?? []), tp]);

/** Ключ раздела учебного плана для сортировки: 9.1А < 9.2А < … < 10.4В. */
const sectionKey = (s: string) => {
  const m = s.match(/^(\d+)\.(\d)(.)/);
  return m ? Number(m[1]) * 100 + Number(m[2]) * 10 + (m[3] === 'А' ? 0 : 1) : 0;
};
export const sectionsList = [...new Set(topics.map((t) => t.section))].sort((a, b) => sectionKey(a) - sectionKey(b));
export const objectiveCodes = [...new Set(topics.flatMap((t) => t.objectives.map((o) => o.code)).filter(Boolean))].sort((a, b) =>
  a.localeCompare(b, undefined, { numeric: true }),
);
export const categoriesList = [...new Set(persons.map((p) => p.category))];

export interface PlaceVisit {
  person: Person;
  step: Person['path'][number];
}
/** место → кто там бывал (для режима «Орындар»). */
export const placeVisits = new Map<string, PlaceVisit[]>();
for (const p of persons)
  for (const s of p.path)
    for (const k of s.places) {
      const arr = placeVisits.get(k) ?? [];
      if (!arr.some((v) => v.person.id === p.id && v.step.n === s.n)) arr.push({ person: p, step: s });
      placeVisits.set(k, arr);
    }
/** места, где бывает не менее одной личности. */
export const visitedPlaces = [...placeVisits.keys()].filter((k) => places[k]);

/** Поисковая строка по личности: имена, роль, разделы, коды целей, вопросы тем, категория. */
const searchIndex = new Map<string, string>();
export function personSearchText(p: Person): string {
  const hit = searchIndex.get(p.id);
  if (hit) return hit;
  const tps = topicsByPerson.get(p.id) ?? [];
  const s = [
    p.name.kk,
    p.name.ru,
    p.role.kk,
    p.role.ru,
    p.sections.join(' '),
    p.objectives.join(' '),
    tps.map((t) => `${t.section} ${t.question.kk} ${t.question.ru} ${t.objectives.map((o) => o.code).join(' ')}`).join(' '),
    catName(p.category),
    `${p.grade}`,
  ]
    .join(' ')
    .toLowerCase();
  searchIndex.set(p.id, s);
  return s;
}
export function resetSearchIndex() {
  searchIndex.clear();
}

export const firstPlaceKey = (p: Person) => p.path.flatMap((s) => s.places).find((k) => places[k]);

export const yearsLabel = (p: Person) => `${p.born}–${p.died ?? ''}`;
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
