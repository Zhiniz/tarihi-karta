import type { Person } from './types';
import { persons, personSearchText, topicById } from './data';
import { state } from './store';

/** Личности, живущие в год y (если дата смерти неизвестна — считаем, что жив). */
export const aliveIn = (p: Person, y: number) => p.born <= y && (p.died === null || y <= p.died);

/** Нормализация запроса: регистр, казахские буквы → близкие, чтобы «Ахмет» находил «Әхмет» и т.п. */
const fold = (s: string) => s.toLowerCase().replace(/ё/g, 'е');

export function filteredPersons(opts: { ignoreYear?: boolean } = {}): Person[] {
  const q = fold(state.query.trim());
  const terms = q.split(/\s+/).filter(Boolean);
  const topic = state.topic ? topicById.get(state.topic) : null;
  return persons.filter((p) => {
    if (state.grade && p.grade !== state.grade) return false;
    if (state.category && p.category !== state.category) return false;
    if (topic && !topic.persons.includes(p.id)) return false;
    if (state.section && !(p.sections.includes(state.section) || topicsHaveSection(p, state.section))) return false;
    if (state.objective && !(p.objectives.includes(state.objective) || topicsHaveObjective(p, state.objective))) return false;
    if (!opts.ignoreYear && state.year !== null && !aliveIn(p, state.year)) return false;
    if (terms.length) {
      const hay = fold(personSearchText(p));
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

import { topicsByPerson } from './data';
const topicsHaveSection = (p: Person, s: string) => (topicsByPerson.get(p.id) ?? []).some((t) => t.section === s);
const topicsHaveObjective = (p: Person, code: string) => (topicsByPerson.get(p.id) ?? []).some((t) => t.objectives.some((o) => o.code === code));

export const hasActiveFilters = () => !!(state.grade || state.section || state.category || state.objective || state.query.trim());
