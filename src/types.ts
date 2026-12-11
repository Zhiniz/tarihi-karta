export type Lang = 'kk' | 'ru';
export type L10n = { kk: string; ru: string };

export interface PathStep {
  n: number;
  text: string; // kk; TODO(ru): textRu
  textRu?: string;
  year: number | null;
  places: string[]; // keys of places.json
}

export interface QuizItem {
  q: L10n;
  options: L10n[];
  answer: number; // index of the correct option
}

export interface SourceExcerpt {
  text: L10n;
  origin: L10n; // откуда фрагмент (документ, автор, год, страница учебника)
  question: L10n; // «Бұл дереккөздің құндылығы мен шектеулігі неде?»
}

export interface Person {
  id: string;
  order: number;
  status: 'core' | 'extra' | 'draft';
  name: L10n;
  born: number;
  died: number | null;
  role: L10n;
  category: string;
  grade: 9 | 10;
  sections: string[];
  objectives: string[];
  portrait: { src: string; credit: string; license: string } | null;
  bio: L10n;
  path: PathStep[];
  works: L10n;
  contribution: L10n;
  twoSided: L10n;
  vsoQuestion: L10n;
  relatedText: string;
  related: string[];
  sourceExcerpt: SourceExcerpt | null;
  quiz: QuizItem[];
  textbookRefs: string;
  verified: boolean;
}

export interface Place {
  name: L10n;
  lat: number;
  lng: number;
  approx: boolean;
}

export interface Topic {
  id: string;
  grade: 9 | 10;
  quarter: number;
  section: string;
  sectionTitle: L10n;
  question: L10n;
  objectives: { code: string; kk: string; ru?: string }[];
  persons: string[];
}
