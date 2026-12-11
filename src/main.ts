import './styles.css';
import { byId, persons, topics, topicById, places } from './data';
import { filteredPersons } from './filters';
import { getLang, setLang, t } from './i18n';
import type { Lang } from './types';
import { notify, state, subscribe, type Mode, type View } from './store';
import { $, $$, toast } from './ui';
import * as M from './map';
import { renderControls, renderList } from './sidebar';
import { cardHtml, cycleSheet, initSheetGestures, lsSet, setSheet, stopJourney, toggleJourney } from './card';
import { isPlaying, play, renderTimeline, rebuild as rebuildTimeline, selectEvent, setYear, stop as stopTimeline } from './timeline';
import { quizClick, quizReset, renderQuiz } from './quiz';
import { renderCredits, renderVso } from './pages';
import { renderBorders } from './borders';
import { openCompare, openQr, variantHtml } from './extras';
import { registerSW } from 'virtual:pwa-register';

// ---------- хранение настроек ----------
const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
};

// ---------- отрисовка ----------
let renderedCard: string | null = null;

function renderCard() {
  const card = $('#card');
  const p = state.selected ? byId.get(state.selected) : null;
  document.body.classList.toggle('card-open', !!p);
  card.classList.toggle('open', !!p);
  if (!p) {
    renderedCard = null;
    stopJourney();
    card.innerHTML = '';
    return;
  }
  const key = `${p.id}:${getLang()}`;
  if (renderedCard === key) return; // не перерисовываем карточку при каждом шаге ленты времени
  renderedCard = key;
  stopJourney();
  card.innerHTML = cardHtml(p);
  card.scrollTop = 0;
}

function visibleForMap() {
  const list = filteredPersons();
  if (state.selected && !list.some((p) => p.id === state.selected)) {
    const p = byId.get(state.selected);
    if (p) list.push(p);
  }
  return list;
}

function update() {
  if (state.view !== 'map') return;
  if (state.mode === 'places') {
    M.showPlaces(
      [...new Set(persons.flatMap((p) => p.path.flatMap((s) => s.places)))].filter((k) => places[k]),
      state.place,
    );
  } else {
    M.showPersons(visibleForMap(), state.selected);
  }
  renderList();
  renderCard();
  renderTimeline();
  renderBorders();
  syncUrl();
}

let urlReady = false;
function syncUrl() {
  if (!urlReady) return;
  let h = '#/';
  if (state.selected) h = `#/p/${state.selected}`;
  else if (state.mode === 'places' && state.place) h = `#/place/${state.place}`;
  else if (state.mode === 'topics' && state.topic) h = `#/topic/${state.topic}`;
  if (location.hash !== h && !(h === '#/' && (location.hash === '' || location.hash === '#'))) history.replaceState(null, '', h === '#/' ? location.pathname + location.search : h);
}

// ---------- шапка ----------
function renderChrome() {
  $('#title').textContent = t('title');
  $('#subtitle').textContent = t('subtitle');
  $('#skip').textContent = t('skip');
  $('#hero-title').textContent = t('heroTitle');
  $('#hero-text').textContent = t('heroText');
  $('#pill1').textContent = t('pillMap');
  $('#pill1t').textContent = t('pillMapText');
  $('#pill2').textContent = t('pillPersons');
  $('#pill2t').textContent = getLang() === 'ru' ? `${persons.length} личностей, ${topics.length} тем — по учебникам 9–10 классов` : `${persons.length} тұлға, ${topics.length} тақырып — 9–10-сынып оқулықтары бойынша`;
  $('#pill3').textContent = t('pillPlaces');
  $('#pill3t').textContent = t('pillPlacesText');
  $('#hero-hide').setAttribute('aria-label', t('hideHero'));
  $('#btn-board').title = t('boardMode');
  $('#btn-board').setAttribute('aria-label', t('boardMode'));
  $('#btn-dark').title = t('darkMode');
  $('#btn-dark').setAttribute('aria-label', t('darkMode'));
  $('#btn-fs').title = t('fullscreen');
  $('#btn-fs').setAttribute('aria-label', t('fullscreen'));
  $('#reset').title = t('reset');
  $('#reset').setAttribute('aria-label', t('reset'));
  $('#btn-borders').textContent = t('layersBorders');
  $('#list-toggle').textContent = `☰ ${t('listBtn')}`;
  $('#side-close').setAttribute('aria-label', t('close'));
  $('#map').setAttribute('aria-label', t('mapLabel'));
  const nav: [View, string, string][] = [
    ['map', '#/', t('navMap')],
    ['quiz', '#/quiz', t('navQuiz')],
    ['vso', '#/vso', t('navVso')],
    ['credits', '#/credits', t('navCredits')],
  ];
  $('#nav').innerHTML =
    nav.map(([v, h, label]) => `<a href="${h}" class="${state.view === v ? 'active' : ''}" ${state.view === v ? 'aria-current="page"' : ''}>${label}</a>`).join('') +
    `<a href="./admin.html" class="admin-link">${t('navAdmin')}</a>`;
  $$<HTMLButtonElement>('[data-lang]').forEach((b) => b.classList.toggle('active', b.dataset.lang === getLang()));
  document.title = `${t('title')} — ${t('subtitle').split('·')[0].trim()}`;
}

function renderView() {
  const views: View[] = ['map', 'quiz', 'vso', 'credits'];
  for (const v of views) $(`#view-${v}`).hidden = v !== state.view;
  document.body.dataset.view = state.view;
  if (state.view === 'quiz') renderQuiz();
  else if (state.view === 'vso') renderVso();
  else if (state.view === 'credits') renderCredits();
  else {
    setTimeout(() => M.invalidate(), 0);
    update();
  }
}

function renderAll() {
  renderChrome();
  renderControlsSafe();
  rebuildTimeline();
  renderView();
  M.refreshLang();
}
const renderControlsSafe = () => renderControls();

// ---------- действия ----------
function select(id: string | null, opts: { fit?: boolean } = {}) {
  state.selected = id;
  if (id) {
    const p = byId.get(id)!;
    setSheet('half');
    document.body.classList.remove('side-open');
    // карточка может быть скрыта фильтром года — не мешаем, показываем
    if (state.view !== 'map') {
      state.view = 'map';
      renderChrome();
      renderView();
    }
    update();
    M.showPath(p, opts.fit !== false);
    setTimeout(() => $('#card-title')?.focus({ preventScroll: true }), 50);
  } else {
    M.showPath(null);
    update();
    if (opts.fit !== false) M.fitAll();
  }
}

function setMode(m: Mode) {
  state.mode = m;
  state.place = null;
  if (m !== 'topics') state.topic = null;
  if (m === 'topics' || m === 'places') {
    state.selected = null;
    M.showPath(null);
  }
  renderControls();
  update();
}

function openTopic(id: string | null) {
  state.topic = id;
  state.selected = null;
  M.showPath(null);
  update();
  if (id) M.fitPersons(filteredPersons());
  else M.fitAll();
}

function openPlace(key: string | null) {
  state.place = key;
  state.selected = null;
  M.showPath(null);
  update();
  if (key) M.flyToPlace(key);
  else M.fitAll();
}

function resetFilters() {
  state.grade = 0;
  state.section = '';
  state.category = '';
  state.objective = '';
  state.query = '';
  renderControls();
  update();
}

function setView(v: View) {
  state.view = v;
  if (v !== 'quiz') quizReset();
  renderChrome();
  renderView();
}

// ---------- роутинг по хэшу ----------
function route() {
  const h = location.hash || '#/';
  let m: RegExpMatchArray | null;
  if ((m = h.match(/^#\/p\/([\w-]+)/)) && byId.has(m[1])) {
    if (state.view !== 'map') setView('map');
    if (state.selected !== m[1]) select(m[1]);
  } else if ((m = h.match(/^#\/place\/([\w-]+)/)) && places[m[1]]) {
    if (state.view !== 'map') setView('map');
    state.mode = 'places';
    renderControls();
    openPlace(m[1]);
  } else if ((m = h.match(/^#\/topic\/([\w-]+)/)) && topicById.has(m[1])) {
    if (state.view !== 'map') setView('map');
    state.mode = 'topics';
    renderControls();
    openTopic(m[1]);
  } else if (h.startsWith('#/quiz')) setView('quiz');
  else if (h.startsWith('#/vso')) setView('vso');
  else if (h.startsWith('#/credits')) setView('credits');
  else {
    if (state.view !== 'map') setView('map');
    else if (state.selected) select(null);
  }
}

// ---------- события ----------
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const el = target.closest<HTMLElement>('button, [data-sheet-toggle]');
  if (!el) return;
  const card = $('#card');
  if (el.dataset.lang) {
    setLang(el.dataset.lang as Lang);
    renderedCard = null;
    renderAll();
  } else if (el.dataset.mode) setMode(el.dataset.mode as Mode);
  else if (el.dataset.grade !== undefined) {
    state.grade = Number(el.dataset.grade) as 0 | 9 | 10;
    renderControls();
    update();
  } else if (el.hasAttribute('data-reset-filters')) resetFilters();
  else if (el.dataset.topic) openTopic(el.dataset.topic);
  else if (el.hasAttribute('data-topic-back')) openTopic(null);
  else if (el.dataset.place) openPlace(el.dataset.place);
  else if (el.hasAttribute('data-place-back')) openPlace(null);
  else if (el.classList.contains('item') || el.classList.contains('chip')) select(el.dataset.id!);
  else if (el.hasAttribute('data-close')) select(null);
  else if (el.hasAttribute('data-share')) {
    const url = `${location.origin}${location.pathname}#/p/${state.selected}`;
    (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(
      () => toast(t('copied')),
      () => {
        prompt(t('share'), url);
      },
    );
  } else if (el.hasAttribute('data-print')) window.print();
  else if (el.hasAttribute('data-compare') && state.selected) openCompare(state.selected);
  else if (el.hasAttribute('data-qr') && state.selected) openQr(state.selected);
  else if (el.hasAttribute('data-gen-variant')) $('#variant-out').innerHTML = variantHtml(($('#variant-topic') as HTMLSelectElement).value);
  else if (el.hasAttribute('data-journey')) {
    const p = state.selected ? byId.get(state.selected) : null;
    if (p) toggleJourney(p);
  } else if (el.hasAttribute('data-sheet-toggle')) {
    if (!card.dataset.dragged) cycleSheet();
  } else if (el.classList.contains('step-btn')) {
    const p = state.selected ? byId.get(state.selected) : null;
    if (p) {
      stopJourney();
      M.focusStep(p, Number(el.dataset.step));
      if (window.matchMedia('(max-width: 800px)').matches) setSheet('peek');
    }
  } else if (el.id === 'reset') {
    state.topic = null;
    state.place = null;
    select(null);
    if (state.mode === 'topics') renderControls();
  } else if (el.id === 'btn-borders') {
    state.borders = !state.borders;
    el.setAttribute('aria-pressed', String(state.borders));
    el.classList.toggle('on', state.borders);
    renderBorders();
  } else if (el.id === 'tl-play') play();
  else if (el.id === 'tl-all') {
    setYear(null);
    state.event = null;
    notify();
  } else if (el.dataset.event) selectEvent(el.dataset.event);
  else if (el.hasAttribute('data-event-close')) {
    state.event = null;
    notify();
  } else if (el.classList.contains('opt') && el.dataset.q !== undefined) {
    const p = byId.get(state.selected!)!;
    const qi = Number(el.dataset.q);
    const q = p.quiz[qi];
    const ok = Number(el.dataset.o) === q.answer;
    const box = el.closest('.quiz')!;
    if (box.classList.contains('done')) return;
    box.classList.add('done');
    box.querySelectorAll<HTMLButtonElement>('.opt').forEach((b, i) => {
      b.disabled = true;
      if (i === q.answer) b.classList.add('right');
      else if (b === el) b.classList.add('wrong');
    });
    const fb = document.createElement('p');
    fb.className = `fb ${ok ? 'ok' : 'bad'}`;
    fb.textContent = ok ? t('correct') : t('wrong');
    box.appendChild(fb);
    const good = [...card.querySelectorAll('.quiz.done')].filter((d) => d.querySelector('.opt.wrong') === null).length;
    const sc = card.querySelector('.qscore');
    if (sc) sc.textContent = `${t('quizScore')}: ${good} / ${p.quiz.length}`;
  } else if (el.id === 'hero-hide') {
    $('#hero').classList.add('hidden');
    ls.set('hero', 'hidden');
    M.invalidate();
  } else if (el.id === 'btn-board' || el.hasAttribute('data-board')) toggleBoard(true);
  else if (el.id === 'btn-dark') toggleDark();
  else if (el.id === 'btn-fs') toggleFullscreen();
  else if (el.id === 'list-toggle') document.body.classList.toggle('side-open');
  else if (el.id === 'side-close') document.body.classList.remove('side-open');
  else if (state.view === 'quiz') quizClick(el);
});

document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'search') {
    state.query = el.value;
    update();
    renderControlsReset();
  } else if (el.id === 'tl-range') {
    state.event = null;
    setYear(Number(el.value));
  } else if (el.dataset.note && state.selected) lsSet(`note:${state.selected}:${el.dataset.note}`, el.value);
});
const renderControlsReset = () => {
  const rb = document.querySelector<HTMLElement>('[data-reset-filters]');
  if (rb) rb.hidden = false;
};
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  if (el.dataset.filter) {
    (state as any)[el.dataset.filter] = el.value;
    update();
    renderControls();
  }
});
document.addEventListener('keydown', (e) => {
  const tgt = e.target as HTMLElement;
  if (e.key === 'Escape') {
    if (document.querySelector('dialog[open]')) return;
    if (document.body.classList.contains('side-open')) document.body.classList.remove('side-open');
    else if (state.selected) select(null);
  } else if ((e.key === 'Enter' || e.key === ' ') && tgt.matches('[data-sheet-toggle]')) {
    e.preventDefault();
    cycleSheet();
  }
});

// ---------- режимы оформления ----------
function toggleBoard(fs = false) {
  const on = !document.body.classList.contains('board');
  document.body.classList.toggle('board', on);
  ls.set('board', on ? '1' : '0');
  $('#btn-board').setAttribute('aria-pressed', String(on));
  if (on && fs && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen?.();
  setTimeout(() => M.invalidate(), 100);
}
function toggleDark() {
  const on = !document.body.classList.contains('dark');
  document.body.classList.toggle('dark', on);
  ls.set('dark', on ? '1' : '0');
  $('#btn-dark').setAttribute('aria-pressed', String(on));
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
document.addEventListener('fullscreenchange', () => setTimeout(() => M.invalidate(), 150));

// ---------- инициализация ----------
M.handlers.onPerson = (id) => select(id);
M.handlers.onPlace = (k) => openPlace(k);
subscribe(update);
window.addEventListener('hashchange', route);
window.addEventListener('resize', () => M.invalidate());

setLang(getLang());
if (ls.get('dark') === '1') document.body.classList.add('dark');
if (ls.get('board') === '1') document.body.classList.add('board');
$('#btn-board').setAttribute('aria-pressed', String(document.body.classList.contains('board')));
$('#btn-dark').setAttribute('aria-pressed', String(document.body.classList.contains('dark')));
if (ls.get('hero') === 'hidden' || window.matchMedia('(max-width: 800px)').matches) $('#hero').classList.add('hidden');
initSheetGestures();
renderAll();
M.invalidate();
if (window.matchMedia('(max-width: 800px)').matches) M.map.setView([48.5, 67], 4);
else M.map.fitBounds(M.KZ_BOUNDS, M.padding());
route();
urlReady = true;
update();

registerSW({ immediate: true, onOfflineReady: () => toast(t('offlineReady')) });

// публикуем для тестов/отладки
(window as any).__app = { state, select, setMode };
export { stopTimeline, isPlaying };
