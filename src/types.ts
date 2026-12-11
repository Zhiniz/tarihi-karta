export type Lang = 'kk' | 'ru';
export type L10n = { kk: string; ru: string };

export type Category =
  | 'alash'
  | 'uprising'
  | 'state'
  | 'repression'
  | 'science'
  | 'culture'
  | 'war'
  | 'zheltoksan'
  | 'independence';

export interface PathStep {
  n: number;
  text: string; // kk
  textRu: string;
  year: number | null;
  places: string[]; // keys of places.json
}

export interface QuizItem {
  q: L10n;
  options: L10n[]; // ровно 4
  answer: number; // индекс верного варианта
}

export interface SourceExcerpt {
  text: L10n; // kk — дословная цитата из учебника; ru — перевод
  origin: L10n; // откуда фрагмент (документ, автор, год, страница учебника)
  question: L10n; // «Бұл дереккөздің құндылығы мен шектеулігі неде?»
  book: '9' | '10' | 'vso'; // где искать оригинал
  page: number; // страница (печатная = PDF-бет)
}

export interface Portrait {
  src: string; // локальный путь (public/portraits/..webp) или URL Commons
  credit: string; // автор / источник
  license: string; // лицензия
  page?: string; // страница файла на Commons
}

export interface Person {
  id: string;
  order: number;
  status: 'core' | 'extra' | 'draft';
  name: L10n;
  born: number;
  died: number | null;
  role: L10n;
  category: Category;
  grade: 9 | 10;
  sections: string[];
  objectives: string[];
  portrait: Portrait | null;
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

export interface HistEvent {
  id: string;
  year: number;
  endYear?: number;
  title: L10n;
  text: L10n;
  persons: string[];
  place?: string;
  ref: string; // страница учебника / спецификации
}
