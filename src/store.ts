export type View = 'map' | 'quiz' | 'vso' | 'credits';
export type Mode = 'persons' | 'topics' | 'places';

export const state = {
  view: 'map' as View,
  mode: 'persons' as Mode,
  grade: 0 as 0 | 9 | 10,
  section: '',
  category: '',
  objective: '',
  query: '',
  topic: null as string | null,
  place: null as string | null,
  selected: null as string | null,
  year: null as number | null, // null — лента времени выключена (показаны все)
  event: null as string | null,
  borders: false,
  quizMode: null as string | null,
};

type Listener = () => void;
const listeners: Listener[] = [];
export const subscribe = (fn: Listener) => listeners.push(fn);
export const notify = () => listeners.forEach((fn) => fn());
