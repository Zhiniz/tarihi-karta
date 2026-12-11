import type { L10n, Lang } from './types';

const UI = {
  title: { kk: 'Тарихи карта', ru: 'Историческая карта' },
  subtitle: {
    kk: 'Қазақстан тарихы тұлғалардың өмір жолы мен тарихи орындар арқылы · 9–10-сынып · ВСО-ға дайындық',
    ru: 'История Казахстана через жизненный путь личностей и исторические места · 9–10 класс · подготовка к ВСО',
  },
  search: { kk: 'Тұлғаны іздеу…', ru: 'Поиск личности…' },
  all: { kk: 'Барлығы', ru: 'Все' },
  grade: { kk: 'сынып', ru: 'класс' },
  persons: { kk: 'Тұлғалар', ru: 'Личности' },
  nothing: { kk: 'Ештеңе табылмады', ru: 'Ничего не найдено' },
  curriculum: { kk: 'Оқу жоспарымен байланысы', ru: 'Связь с учебным планом' },
  bio: { kk: 'Қысқаша өмірбаян', ru: 'Краткая биография' },
  path: { kk: 'Өмір жолы картада', ru: 'Жизненный путь на карте' },
  works: { kk: 'Шығармалары, еңбектері', ru: 'Труды, произведения' },
  contribution: { kk: 'Рөлі мен үлесі (ВСО үшін фактілер)', ru: 'Роль и вклад (факты для ВСО)' },
  twoSided: { kk: 'Екі жақты талдауға', ru: 'Для двусторонней оценки' },
  source: { kk: 'Дереккөзбен жұмыс', ru: 'Работа с источником' },
  vso: { kk: 'ВСО форматындағы сұрақ', ru: 'Вопрос в формате ВСО' },
  quiz: { kk: 'Өзін-өзі тексеру', ru: 'Самопроверка' },
  related: { kk: 'Байланысты тұлғалар', ru: 'Связанные личности' },
  refs: { kk: 'Дереккөздер (оқулық беттері)', ru: 'Источники (страницы учебника)' },
  approx: { kk: 'шамамен', ru: 'приблизительно' },
  close: { kk: 'Жабу', ru: 'Закрыть' },
  notVerified: { kk: 'Мұғалім тексеруін күтуде', ru: 'Ожидает проверки учителем' },
  ruMissing: { kk: '', ru: 'Перевод готовится — показан казахский текст.' },
  reset: { kk: 'Бүкіл картаны көрсету', ru: 'Показать всю карту' },
} satisfies Record<string, L10n>;

export type UiKey = keyof typeof UI;

let lang: Lang = (localStorage.getItem('lang') as Lang) || 'kk';

export const getLang = () => lang;
export function setLang(l: Lang) {
  lang = l;
  try {
    localStorage.setItem('lang', l);
  } catch {
    /* storage may be unavailable */
  }
  document.documentElement.lang = l;
}

export const t = (k: UiKey) => UI[k][lang] || UI[k].kk;

/** Контент: русский, если есть, иначе казахский. */
export const tx = (v: L10n | undefined | null) => (v ? v[lang] || v.kk : '');
