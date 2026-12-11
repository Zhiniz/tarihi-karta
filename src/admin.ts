// Страница учителя (без сервера): редактирование/добавление личностей, выбор точек пути кликом по карте,
// предпросмотр карточки, черновик в localStorage, экспорт/импорт JSON. НЕ защищена паролем (см. README).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import './admin.css';
import personsData from './data/persons.json';
import placesData from './data/places.json';
import topicsData from './data/topics.json';
import type { Category, Person, Place, Topic } from './types';
import { CATEGORY_NAMES, getLang, setLang } from './i18n';
import { cardHtml, defaultCtx } from './card-html';
import { esc } from './data';

const L10 = (s: { kk: string; ru: string }) => (getLang() === 'ru' ? s.ru : s.kk);
const A = {
  title: { kk: 'Тұлғаларды қосу / өңдеу', ru: 'Добавление и редактирование личностей' },
  sub: { kk: 'Қорғалмаған бет: сервер жоқ, өзгерістер тек сіздің браузеріңізде сақталады (черновик). Жариялау үшін JSON жүктеп, GitHub-қа салыңыз.', ru: 'Незащищённая страница: сервера нет, изменения хранятся только в вашем браузере (черновик). Для публикации скачайте JSON и загрузите его в GitHub.' },
  toSite: { kk: '← Картаға', ru: '← К карте' },
  newP: { kk: '+ Жаңа тұлға', ru: '+ Новая личность' },
  export: { kk: '⬇ persons.json жүктеу', ru: '⬇ Скачать persons.json' },
  exportPl: { kk: '⬇ places.json жүктеу', ru: '⬇ Скачать places.json' },
  import: { kk: '⬆ JSON жүктеп алу', ru: '⬆ Импортировать JSON' },
  reset: { kk: 'Бастапқы деректерге қайту', ru: 'Вернуть исходные данные' },
  confirmReset: { kk: 'Барлық черновик жойылады. Жалғастырасыз ба?', ru: 'Весь черновик будет удалён. Продолжить?' },
  saved: { kk: 'Черновик сақталды', ru: 'Черновик сохранён' },
  del: { kk: 'Тұлғаны жою', ru: 'Удалить личность' },
  confirmDel: { kk: 'Бұл тұлғаны жоясыз ба?', ru: 'Удалить эту личность?' },
  preview: { kk: 'Алдын ала қарау', ru: 'Предпросмотр' },
  form: { kk: 'Өрістер', ru: 'Поля' },
  readiness: { kk: 'Толықтығы', ru: 'Заполненность' },
  ok: { kk: 'Барлығы толтырылған — статусты «extra» етуге болады', ru: 'Всё заполнено — можно поставить статус «extra»' },
  missing: { kk: 'Толтыру керек', ru: 'Нужно заполнить' },
  statusHint: { kk: 'draft — жеңіл тексеру (сайтқа шығады); extra — толық тексеру (3 тест, дереккөз, ru-аударма міндетті)', ru: 'draft — мягкая проверка (попадёт на сайт); extra — полная проверка (обязательны 3 теста, источник, перевод ru)' },
  addStep: { kk: '+ Нүкте қосу', ru: '+ Добавить точку' },
  pick: { kk: '📍 Картадан таңдау', ru: '📍 Выбрать на карте' },
  picking: { kk: 'Картада нүктені басыңыз (немесе бар орынды)…', ru: 'Нажмите на карте точку (или существующее место)…' },
  placeName: { kk: 'Орын атауы (kk)', ru: 'Название места (kk)' },
  placeNameRu: { kk: 'Орын атауы (ru)', ru: 'Название места (ru)' },
  approx: { kk: 'шамамен (нақты емес)', ru: 'приблизительно' },
  addPlace: { kk: 'Орынды қосу', ru: 'Добавить место' },
  cancel: { kk: 'Бас тарту', ru: 'Отмена' },
  imported: { kk: 'Жүктелді', ru: 'Импортировано' },
  badJson: { kk: 'JSON дұрыс емес', ru: 'Некорректный JSON' },
};
const T = (k: keyof typeof A) => L10(A[k]);

type Dataset = { persons: Person[]; places: Record<string, Place> };
const LS = 'tk-admin-draft-v1';
const base = (): Dataset => ({ persons: structuredClone(personsData) as unknown as Person[], places: structuredClone(placesData) as unknown as Record<string, Place> });
let data: Dataset = (() => {
  try {
    const raw = localStorage.getItem(LS);
    if (raw) return JSON.parse(raw) as Dataset;
  } catch {
    /* ignore */
  }
  return base();
})();
const topics = topicsData as unknown as Topic[];
let cur: string | null = data.persons[0]?.id ?? null;
let picking: number | null = null;
let pending: { lat: number; lng: number } | null = null;

const save = (silent = false) => {
  try {
    localStorage.setItem(LS, JSON.stringify(data));
    if (!silent) toast(T('saved'));
  } catch {
    toast('localStorage error');
  }
};
function toast(msg: string) {
  const el = document.getElementById('toast')!;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1800);
}

const blankPerson = (): Person => ({
  id: `new_${Date.now().toString(36)}`,
  order: data.persons.length + 1,
  status: 'draft',
  name: { kk: '', ru: '' },
  born: 1900,
  died: null,
  role: { kk: '', ru: '' },
  category: 'culture',
  grade: 9,
  sections: [],
  objectives: [],
  portrait: null,
  bio: { kk: '', ru: '' },
  path: [{ n: 1, text: '', textRu: '', year: null, places: [] }],
  works: { kk: '', ru: '' },
  contribution: { kk: '', ru: '' },
  twoSided: { kk: '', ru: '' },
  vsoQuestion: { kk: '', ru: '' },
  relatedText: '',
  related: [],
  sourceExcerpt: null,
  quiz: [],
  textbookRefs: '',
  verified: false,
});

const get = () => data.persons.find((p) => p.id === cur) ?? null;
const getPath = (o: any, path: string) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o: any, path: string, v: any) {
  const ks = path.split('.');
  const last = ks.pop()!;
  const t = ks.reduce((a, k) => (a[k] ??= {}), o);
  t[last] = v;
}

// ---------- проверка заполненности ----------
function readiness(p: Person): string[] {
  const m: string[] = [];
  const need = (ok: boolean, label: string) => !ok && m.push(label);
  need(!!p.name.kk && !!p.name.ru, 'name kk/ru');
  need(!!p.role.kk && !!p.role.ru, 'role kk/ru');
  need(!!p.bio.kk && !!p.bio.ru, 'bio kk/ru');
  for (const f of ['works', 'contribution', 'twoSided', 'vsoQuestion'] as const) need(!!p[f].kk && !!p[f].ru, `${f} kk/ru`);
  need(p.path.length > 0 && p.path.every((s) => s.places.length > 0 && !!s.text && !!s.textRu), 'path: text kk/ru + place');
  need(new Set(p.path.flatMap((s) => s.places)).size >= 2, 'path: ≥2 places');
  need(!!p.sourceExcerpt && !!p.sourceExcerpt.text.kk && !!p.sourceExcerpt.text.ru && !!p.sourceExcerpt.origin.kk, 'sourceExcerpt');
  need(p.quiz.length === 3 && p.quiz.every((q) => q.q.kk && q.q.ru && q.options.length === 4 && q.options.every((o) => o.kk && o.ru)), 'quiz ×3');
  need(/сынып оқулығы|ВСО/.test(p.textbookRefs), 'textbookRefs');
  return m;
}

// ---------- карта выбора ----------
let amap: L.Map | null = null;
let placeLayer: L.LayerGroup | null = null;
let pathLayer: L.LayerGroup | null = null;
function mountMap() {
  const el = document.getElementById('a-map');
  if (!el) return;
  if (amap) {
    amap.remove();
    amap = null;
  }
  amap = L.map(el, { minZoom: 3 }).fitBounds([[40.5, 46.5], [55.5, 87.5]]);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 18 }).addTo(amap);
  placeLayer = L.layerGroup().addTo(amap);
  pathLayer = L.layerGroup().addTo(amap);
  for (const [k, pl] of Object.entries(data.places)) {
    L.circleMarker([pl.lat, pl.lng], { radius: 5, color: '#0b5d52', weight: 1, fillColor: '#14b8a6', fillOpacity: 0.7 })
      .addTo(placeLayer)
      .bindTooltip(esc(L10(pl.name)))
      .on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (picking !== null) attachPlace(k);
      });
  }
  amap.on('click', (e: L.LeafletMouseEvent) => {
    if (picking === null) return;
    pending = { lat: +e.latlng.lat.toFixed(4), lng: +e.latlng.lng.toFixed(4) };
    renderPending();
  });
  drawPath();
}
function drawPath() {
  if (!pathLayer) return;
  pathLayer.clearLayers();
  const p = get();
  if (!p) return;
  const pts: L.LatLng[] = [];
  p.path.forEach((s) =>
    s.places.forEach((k) => {
      const pl = data.places[k];
      if (!pl) return;
      const ll = L.latLng(pl.lat, pl.lng);
      pts.push(ll);
      L.marker(ll, { icon: L.divIcon({ className: 'step', html: `<b>${s.n}</b>`, iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(pathLayer!);
    }),
  );
  if (pts.length > 1) L.polyline(pts, { color: '#0f766e', dashArray: '6 6' }).addTo(pathLayer);
}
function attachPlace(key: string) {
  const p = get();
  if (!p || picking === null) return;
  const s = p.path[picking];
  if (!s.places.includes(key)) s.places.push(key);
  picking = null;
  pending = null;
  save(true);
  renderForm();
  renderPreview();
  drawPath();
}
function renderPending() {
  const box = document.getElementById('a-pending');
  if (!box) return;
  if (!pending) {
    box.innerHTML = picking !== null ? `<p class="hint">${T('picking')}</p>` : '';
    return;
  }
  box.innerHTML = `<div class="pending"><b>${pending.lat}, ${pending.lng}</b>
    <input id="np-kk" placeholder="${T('placeName')}"><input id="np-ru" placeholder="${T('placeNameRu')}">
    <label><input type="checkbox" id="np-ap" checked> ${T('approx')}</label>
    <button class="btn" data-add-place>${T('addPlace')}</button> <button class="btn ghost" data-cancel-pick>${T('cancel')}</button></div>`;
}

// ---------- форма ----------
const inp = (path: string, label: string, p: Person, type = 'text') =>
  `<label class="f">${label}<input data-f="${path}" type="${type}" value="${esc(String(getPath(p, path) ?? ''))}"></label>`;
const area = (path: string, label: string, p: Person, rows = 3) =>
  `<label class="f">${label}<textarea data-f="${path}" aria-label="${path}" rows="${rows}">${esc(String(getPath(p, path) ?? ''))}</textarea></label>`;
const pair = (base: string, label: string, p: Person, rows = 3) =>
  `<div class="pair"><div><b>${label} (kk)</b>${area(base + '.kk', '', p, rows)}</div><div><b>${label} (ru)</b>${area(base + '.ru', '', p, rows)}</div></div>`;

function renderForm() {
  const p = get();
  const box = document.getElementById('a-form')!;
  if (!p) {
    box.innerHTML = '';
    return;
  }
  const miss = readiness(p);
  const steps = p.path
    .map(
      (s, i) => `<div class="step-row" data-i="${i}">
      <b class="n">${s.n}</b>
      <label class="f small">${L10({ kk: 'Жыл', ru: 'Год' })}<input data-step="${i}" data-k="year" type="number" value="${s.year ?? ''}"></label>
      <label class="f grow">${L10({ kk: 'Мәтін (kk)', ru: 'Текст (kk)' })}<input data-step="${i}" data-k="text" value="${esc(s.text)}"></label>
      <label class="f grow">${L10({ kk: 'Мәтін (ru)', ru: 'Текст (ru)' })}<input data-step="${i}" data-k="textRu" value="${esc(s.textRu)}"></label>
      <div class="places">${s.places.map((k) => `<span class="pchip">${esc(data.places[k] ? L10(data.places[k].name) : k)} <button data-rm-place="${i}:${k}" aria-label="x">×</button></span>`).join('')}
        <button class="btn ghost sm" data-pick="${i}" ${picking === i ? 'aria-pressed="true"' : ''}>${T('pick')}</button></div>
      <div class="row-btns"><button data-up="${i}" aria-label="up">↑</button><button data-down="${i}" aria-label="down">↓</button><button data-del-step="${i}" aria-label="delete">🗑</button></div>
    </div>`,
    )
    .join('');
  const se = p.sourceExcerpt ?? { text: { kk: '', ru: '' }, origin: { kk: '', ru: '' }, question: { kk: 'Бұл дереккөздің құндылығы мен шектеулігі неде?', ru: 'В чём ценность и ограничения этого источника?' }, book: '9' as const, page: 1 };
  const quiz = [0, 1, 2]
    .map((i) => {
      const q = p.quiz[i] ?? { q: { kk: '', ru: '' }, options: [0, 1, 2, 3].map(() => ({ kk: '', ru: '' })), answer: 0 };
      return `<fieldset><legend>${L10({ kk: 'Сұрақ', ru: 'Вопрос' })} ${i + 1}</legend>
      <div class="pair"><input data-quiz="${i}" data-k="q.kk" placeholder="kk" value="${esc(q.q.kk)}"><input data-quiz="${i}" data-k="q.ru" placeholder="ru" value="${esc(q.q.ru)}"></div>
      ${[0, 1, 2, 3].map((j) => `<div class="pair opt-row"><label class="radio"><input type="radio" name="ans${i}" data-quiz="${i}" data-k="answer" value="${j}" ${q.answer === j ? 'checked' : ''}> ${j + 1}</label><input data-quiz="${i}" data-k="o${j}.kk" placeholder="kk" value="${esc(q.options[j]?.kk ?? '')}"><input data-quiz="${i}" data-k="o${j}.ru" placeholder="ru" value="${esc(q.options[j]?.ru ?? '')}"></div>`).join('')}
      </fieldset>`;
    })
    .join('');
  box.innerHTML = `
    <div class="ready ${miss.length ? 'warn' : 'good'}"><b>${T('readiness')}:</b> ${miss.length ? `${T('missing')}: ${miss.map(esc).join('; ')}` : T('ok')}</div>
    <div class="grid2">
      ${inp('id', 'id (латын, a-z0-9_)', p)}
      <label class="f">${L10({ kk: 'Статус', ru: 'Статус' })}<select data-f="status"><option value="draft" ${p.status === 'draft' ? 'selected' : ''}>draft</option><option value="extra" ${p.status === 'extra' ? 'selected' : ''}>extra</option></select><small>${T('statusHint')}</small></label>
      ${inp('born', L10({ kk: 'Туған жылы', ru: 'Год рождения' }), p, 'number')}
      ${inp('died', L10({ kk: 'Қайтыс болған жылы (бос = тірі)', ru: 'Год смерти (пусто = жив)' }), p, 'number')}
      <label class="f">${L10({ kk: 'Сынып', ru: 'Класс' })}<select data-f="grade"><option value="9" ${p.grade === 9 ? 'selected' : ''}>9</option><option value="10" ${p.grade === 10 ? 'selected' : ''}>10</option></select></label>
      <label class="f">${L10({ kk: 'Санаты', ru: 'Категория' })}<select data-f="category">${Object.entries(CATEGORY_NAMES).map(([k, v]) => `<option value="${k}" ${p.category === k ? 'selected' : ''}>${esc(L10(v))}</option>`).join('')}</select></label>
      ${inp('sections', L10({ kk: 'Бөлімдер (үтір арқылы, мыс. 9.1А, 9.2А)', ru: 'Разделы (через запятую, напр. 9.1А, 9.2А)' }), p)}
      ${inp('objectives', L10({ kk: 'Оқу мақсаттарының кодтары (үтір арқылы)', ru: 'Коды целей обучения (через запятую)' }), p)}
    </div>
    ${pair('name', L10({ kk: 'Аты-жөні', ru: 'Имя' }), p, 1)}
    ${pair('role', L10({ kk: 'Рөлі / қызметі', ru: 'Роль / занятие' }), p, 2)}
    ${pair('bio', L10({ kk: 'Қысқаша өмірбаян (3–5 сөйлем)', ru: 'Краткая биография (3–5 предложений)' }), p, 5)}
    <h3>${L10({ kk: 'Өмір жолы (карта нүктелері)', ru: 'Жизненный путь (точки на карте)' })}</h3>
    <div id="a-pending"></div>
    ${steps}
    <button class="btn ghost" data-add-step>${T('addStep')}</button>
    ${pair('works', L10({ kk: 'Шығармалары, еңбектері', ru: 'Труды, произведения' }), p)}
    ${pair('contribution', L10({ kk: 'Рөлі мен үлесі (ВСО үшін фактілер)', ru: 'Роль и вклад (факты для ВСО)' }), p, 4)}
    ${pair('twoSided', L10({ kk: 'Екі жақты бағалау сұрағы', ru: 'Вопрос для двусторонней оценки' }), p)}
    ${pair('vsoQuestion', L10({ kk: 'ВСО форматындағы сұрақ', ru: 'Вопрос в формате ВСО' }), p)}
    <h3>${L10({ kk: 'Дереккөз үзіндісі', ru: 'Фрагмент источника' })}</h3>
    <div class="pair"><div><b>${L10({ kk: 'Үзінді (kk, оқулықтан сөзбе-сөз)', ru: 'Цитата (kk, дословно из учебника)' })}</b><textarea data-src="text.kk" aria-label="source kk" rows="4">${esc(se.text.kk)}</textarea></div><div><b>${L10({ kk: 'Аударма (ru)', ru: 'Перевод (ru)' })}</b><textarea data-src="text.ru" aria-label="source ru" rows="4">${esc(se.text.ru)}</textarea></div></div>
    <div class="pair"><input data-src="origin.kk" placeholder="origin kk (9-сынып оқулығы, 55-б.)" value="${esc(se.origin.kk)}"><input data-src="origin.ru" placeholder="origin ru" value="${esc(se.origin.ru)}"></div>
    <div class="pair"><label class="f small">book<select data-src="book"><option ${se.book === '9' ? 'selected' : ''}>9</option><option ${se.book === '10' ? 'selected' : ''}>10</option><option value="vso" ${se.book === 'vso' ? 'selected' : ''}>vso</option></select></label><label class="f small">page<input data-src="page" type="number" value="${se.page}"></label></div>
    <h3>${L10({ kk: 'Өзін-өзі тексеру (3 тест)', ru: 'Самопроверка (3 теста)' })}</h3>
    ${quiz}
    ${inp('textbookRefs', L10({ kk: 'Дереккөздер (оқулық беттері)', ru: 'Источники (страницы учебника)' }), p)}
    <label class="f">${L10({ kk: 'Байланысты тұлғалар', ru: 'Связанные личности' })}<select multiple size="6" data-related>${data.persons.filter((x) => x.id !== p.id).map((x) => `<option value="${x.id}" ${p.related.includes(x.id) ? 'selected' : ''}>${esc(x.name.kk)}</option>`).join('')}</select></label>
    <p><button class="btn danger" data-delete>${T('del')}</button></p>`;
  renderPending();
}

function renderPreview() {
  const p = get();
  const box = document.getElementById('a-preview')!;
  if (!p) {
    box.innerHTML = '';
    return;
  }
  const byId = new Map(data.persons.map((x) => [x.id, x]));
  const tp = (id: string) => topics.filter((t) => t.persons.includes(id));
  box.innerHTML = `<div class="card open static">${cardHtml(p, { places: data.places, byId, topicsOf: tp })}</div>`;
}

function renderList() {
  const box = document.getElementById('a-list')!;
  box.innerHTML = data.persons
    .map((p) => `<li><button class="item ${p.id === cur ? 'active' : ''}" data-open="${esc(p.id)}"><span><b>${esc(p.name.kk || '(…)')}</b><small>${p.born}–${p.died ?? ''} · ${p.status}</small></span></button></li>`)
    .join('');
}

function renderAll() {
  setLang(getLang());
  document.getElementById('a-title')!.textContent = T('title');
  document.getElementById('a-sub')!.textContent = T('sub');
  document.getElementById('a-nav')!.innerHTML = `<a href="./">${T('toSite')}</a>`;
  document.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.classList.toggle('active', b.dataset.lang === getLang()));
  const root = document.getElementById('admin-root')!;
  root.innerHTML = `<div class="admin-grid">
    <aside class="a-side">
      <div class="a-actions">
        <button class="btn" data-new>${T('newP')}</button>
        <button class="btn ghost" data-export="persons">${T('export')}</button>
        <button class="btn ghost" data-export="places">${T('exportPl')}</button>
        <label class="btn ghost file">${T('import')}<input type="file" id="a-import" accept="application/json" hidden></label>
        <button class="link-btn" data-reset-all>${T('reset')}</button>
      </div>
      <ul class="list" id="a-list"></ul>
    </aside>
    <section class="a-main"><h2>${T('form')}</h2><div id="a-form"></div></section>
    <section class="a-right"><div id="a-map" class="a-map"></div><h2>${T('preview')}</h2><div id="a-preview"></div></section>
  </div>`;
  renderList();
  renderForm();
  renderPreview();
  mountMap();
}

// ---------- события ----------
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const p = get();
  if (!p) return;
  if (el.dataset.f) {
    let v: any = el.value;
    const path = el.dataset.f;
    if (path === 'born') v = Number(v) || 0;
    else if (path === 'died') v = v === '' ? null : Number(v);
    else if (path === 'grade') v = Number(v);
    else if (path === 'sections' || path === 'objectives') v = v.split(',').map((x: string) => x.trim()).filter(Boolean);
    if (path === 'id') {
      v = String(v).replace(/[^a-z0-9_]/g, '');
      if (!v || data.persons.some((x) => x.id === v && x !== p)) return;
      cur = v;
      p.id = v;
    } else setPath(p, path, path === 'sections' || path === 'objectives' ? v : v);
    if (path === 'sections' || path === 'objectives') (p as any)[path] = v;
  } else if (el.dataset.step !== undefined) {
    const s = p.path[Number(el.dataset.step)];
    const k = el.dataset.k!;
    (s as any)[k] = k === 'year' ? (el.value === '' ? null : Number(el.value)) : el.value;
  } else if (el.dataset.src !== undefined) {
    p.sourceExcerpt ??= { text: { kk: '', ru: '' }, origin: { kk: '', ru: '' }, question: { kk: 'Бұл дереккөздің құндылығы мен шектеулігі неде?', ru: 'В чём ценность и ограничения этого источника?' }, book: '9', page: 1 };
    const k = el.dataset.src;
    setPath(p.sourceExcerpt, k, k === 'page' ? Number(el.value) : el.value);
  } else if (el.dataset.quiz !== undefined) {
    const i = Number(el.dataset.quiz);
    while (p.quiz.length <= i) p.quiz.push({ q: { kk: '', ru: '' }, options: [0, 1, 2, 3].map(() => ({ kk: '', ru: '' })), answer: 0 });
    const q = p.quiz[i];
    const k = el.dataset.k!;
    if (k === 'answer') q.answer = Number(el.value);
    else if (k.startsWith('q.')) (q.q as any)[k.slice(2)] = el.value;
    else {
      const m = k.match(/^o(\d)\.(kk|ru)$/)!;
      q.options[Number(m[1])][m[2] as 'kk' | 'ru'] = el.value;
    }
  } else return;
  save(true);
  renderPreview();
  renderList();
  const ready = document.querySelector('.ready');
  if (ready) {
    const miss = readiness(p);
    ready.className = `ready ${miss.length ? 'warn' : 'good'}`;
    ready.innerHTML = `<b>${T('readiness')}:</b> ${miss.length ? `${T('missing')}: ${miss.map(esc).join('; ')}` : T('ok')}`;
  }
});
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  const p = get();
  if (!p) return;
  if (el.hasAttribute('data-related')) {
    p.related = [...el.selectedOptions].map((o) => o.value);
    save(true);
    renderPreview();
  } else if (el.dataset.f === 'status' || el.dataset.f === 'category' || el.dataset.f === 'grade') {
    renderList();
  } else if (el.id === 'a-import') {
    const f = (el as unknown as HTMLInputElement).files?.[0];
    if (!f) return;
    f.text().then((txt) => {
      try {
        const j = JSON.parse(txt);
        if (Array.isArray(j)) data.persons = j;
        else if (j.persons) {
          data.persons = j.persons;
          if (j.places) data.places = j.places;
        } else if (!Array.isArray(j) && j && typeof j === 'object' && Object.values(j)[0] && (Object.values(j)[0] as any).lat !== undefined) data.places = j;
        else throw new Error('format');
        cur = data.persons[0]?.id ?? null;
        save(true);
        renderAll();
        toast(T('imported'));
      } catch {
        toast(T('badJson'));
      }
    });
  }
});
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!el) return;
  const p = get();
  if (el.dataset.lang) {
    setLang(el.dataset.lang as 'kk' | 'ru');
    renderAll();
  } else if (el.dataset.open) {
    cur = el.dataset.open;
    picking = null;
    pending = null;
    renderList();
    renderForm();
    renderPreview();
    drawPath();
  } else if (el.hasAttribute('data-new')) {
    const n = blankPerson();
    data.persons.push(n);
    cur = n.id;
    save(true);
    renderAll();
  } else if (el.hasAttribute('data-delete') && p) {
    if (!confirm(T('confirmDel'))) return;
    data.persons = data.persons.filter((x) => x !== p);
    for (const x of data.persons) x.related = x.related.filter((r) => r !== p.id);
    cur = data.persons[0]?.id ?? null;
    save(true);
    renderAll();
  } else if (el.hasAttribute('data-add-step') && p) {
    p.path.push({ n: p.path.length + 1, text: '', textRu: '', year: null, places: [] });
    save(true);
    renderForm();
    renderPreview();
  } else if (el.dataset.delStep !== undefined && p) {
    p.path.splice(Number(el.dataset.delStep), 1);
    p.path.forEach((s, i) => (s.n = i + 1));
    save(true);
    renderForm();
    renderPreview();
    drawPath();
  } else if ((el.dataset.up !== undefined || el.dataset.down !== undefined) && p) {
    const i = Number(el.dataset.up ?? el.dataset.down);
    const j = el.dataset.up !== undefined ? i - 1 : i + 1;
    if (j >= 0 && j < p.path.length) {
      [p.path[i], p.path[j]] = [p.path[j], p.path[i]];
      p.path.forEach((s, k) => (s.n = k + 1));
      save(true);
      renderForm();
      renderPreview();
      drawPath();
    }
  } else if (el.dataset.pick !== undefined) {
    picking = picking === Number(el.dataset.pick) ? null : Number(el.dataset.pick);
    pending = null;
    renderForm();
    document.getElementById('a-map')?.scrollIntoView({ block: 'nearest' });
  } else if (el.dataset.rmPlace && p) {
    const [i, k] = el.dataset.rmPlace.split(':');
    const s = p.path[Number(i)];
    s.places = s.places.filter((x) => x !== k);
    save(true);
    renderForm();
    renderPreview();
    drawPath();
  } else if (el.hasAttribute('data-cancel-pick')) {
    pending = null;
    picking = null;
    renderForm();
  } else if (el.hasAttribute('data-add-place') && pending && picking !== null) {
    const kk = (document.getElementById('np-kk') as HTMLInputElement).value.trim();
    const ru = (document.getElementById('np-ru') as HTMLInputElement).value.trim() || kk;
    if (!kk) return;
    const key = `custom_${Date.now().toString(36)}`;
    data.places[key] = { name: { kk, ru }, lat: pending.lat, lng: pending.lng, approx: (document.getElementById('np-ap') as HTMLInputElement).checked };
    attachPlace(key);
    mountMap();
  } else if (el.dataset.export) {
    const isP = el.dataset.export === 'persons';
    const blob = new Blob([JSON.stringify(isP ? data.persons : data.places, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = isP ? 'persons.json' : 'places.json';
    a.click();
    URL.revokeObjectURL(a.href);
  } else if (el.hasAttribute('data-reset-all')) {
    if (!confirm(T('confirmReset'))) return;
    localStorage.removeItem(LS);
    data = base();
    cur = data.persons[0]?.id ?? null;
    renderAll();
  }
});

// карточка-предпросмотр: клики по тестам/шагам внутри неё не нужны, но кнопки не должны ломать страницу
document.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('#a-preview button');
  if (t) e.preventDefault();
});

void defaultCtx;
renderAll();
