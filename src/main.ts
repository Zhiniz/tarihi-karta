import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import personsData from './data/persons.json';
import placesData from './data/places.json';
import topicsData from './data/topics.json';
import type { Lang, Person, Place, Topic } from './types';
import { getLang, setLang, t, tx } from './i18n';

const persons = personsData as unknown as Person[];
const places = placesData as unknown as Record<string, Place>;
const topics = topicsData as unknown as Topic[];
const byId = new Map(persons.map((p) => [p.id, p]));

const state = { grade: 0 as 0 | 9 | 10, query: '', selected: null as string | null };

// ---------- helpers ----------
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
const years = (p: Person) => `${p.born}–${p.died ?? ''}`;
const firstPlace = (p: Person) => p.path.flatMap((s) => s.places)[0];

// ---------- map ----------
const KZ_BOUNDS = L.latLngBounds([40.5, 46.5], [55.5, 87.5]);
const map = L.map('map', { zoomControl: false, worldCopyJump: true }).fitBounds(KZ_BOUNDS);
L.control.zoom({ position: 'topright' }).addTo(map);
// TODO(offline): добавить офлайн-подложку (GeoJSON границ) и кэш тайлов в service worker.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 18,
}).addTo(map);

/** Отступ справа/снизу, чтобы путь не прятался под открытой карточкой. */
function cardPadding(): { paddingTopLeft: L.PointExpression; paddingBottomRight: L.PointExpression } {
  const card = document.getElementById('card')!;
  const mobile = window.matchMedia('(max-width: 800px)').matches;
  return mobile
    ? { paddingTopLeft: [30, 30], paddingBottomRight: [30, 30] }
    : { paddingTopLeft: [40, 40], paddingBottomRight: [card.offsetWidth + 40, 40] };
}

const markersLayer = L.layerGroup().addTo(map);
const pathLayer = L.layerGroup().addTo(map);
const markerById = new Map<string, L.Marker>();
const stepMarkers = new Map<number, L.Marker>();

function avatarHtml(p: Person, size: 'm' | 'l' = 'm') {
  const img = p.portrait ? `<img src="${esc(p.portrait.src)}" alt="" loading="lazy">` : `<span>${esc(initials(p.name.kk))}</span>`;
  return `<div class="avatar avatar-${size} g${p.grade}">${img}</div>`;
}

function renderMarkers() {
  markersLayer.clearLayers();
  markerById.clear();
  const seen = new Map<string, number>();
  for (const p of filtered()) {
    const key = firstPlace(p);
    if (!key) continue;
    const pl = places[key];
    const k = seen.get(key) ?? 0;
    seen.set(key, k + 1);
    // разносим аватары, у которых совпадает точка рождения
    const off = k ? [Math.cos(k * 2.1) * 0.35 * k, Math.sin(k * 2.1) * 0.5 * k] : [0, 0];
    const m = L.marker([pl.lat + off[0], pl.lng + off[1]], {
      icon: L.divIcon({ className: 'pm', html: avatarHtml(p), iconSize: [46, 46], iconAnchor: [23, 23] }),
      title: tx(p.name),
      riseOnHover: true,
    })
      .on('click', () => select(p.id))
      .bindTooltip(`<b>${esc(tx(p.name))}</b><br>${years(p)}`, { direction: 'top', offset: [0, -22] });
    m.addTo(markersLayer);
    markerById.set(p.id, m);
  }
}

function drawPath(p: Person) {
  pathLayer.clearLayers();
  stepMarkers.clear();
  const pts: L.LatLng[] = [];
  for (const s of p.path) {
    s.places.forEach((key) => {
      const pl = places[key];
      const ll = L.latLng(pl.lat, pl.lng);
      pts.push(ll);
      const sm = L.marker(ll, {
        icon: L.divIcon({ className: 'step', html: `<b>${s.n}</b>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
        zIndexOffset: 1000 + s.n,
      })
        .bindPopup(
          `<div class="popup"><b>${s.n}. ${esc(tx(pl.name))}</b>${pl.approx ? ` <i>(${t('approx')})</i>` : ''}<p>${esc(
            getLang() === 'ru' && s.textRu ? s.textRu : s.text,
          )}</p></div>`,
        )
        .addTo(pathLayer);
      if (!stepMarkers.has(s.n)) stepMarkers.set(s.n, sm);
    });
  }
  if (pts.length > 1) {
    L.polyline(pts, { color: '#0f766e', weight: 3, opacity: 0.8, dashArray: '6 6' }).addTo(pathLayer);
  }
  if (pts.length) map.flyToBounds(L.latLngBounds(pts), { duration: 0.8, maxZoom: 6, ...cardPadding() });
}

function focusStep(n: number) {
  const p = state.selected ? byId.get(state.selected) : null;
  const s = p?.path.find((x) => x.n === n);
  if (!s || !s.places.length) return;
  const pl = places[s.places[0]];
  map.flyTo([pl.lat, pl.lng], Math.max(map.getZoom(), 6), { duration: 0.6 });
  stepMarkers.get(n)?.openPopup();
}

// ---------- sidebar ----------
function filtered() {
  const q = state.query.trim().toLowerCase();
  return persons
    .filter((p) => !state.grade || p.grade === state.grade)
    .filter((p) => !q || `${p.name.kk} ${p.name.ru} ${p.role.kk} ${p.role.ru}`.toLowerCase().includes(q))
    .sort((a, b) => a.order - b.order);
}

function renderList() {
  const list = filtered();
  $('#count').textContent = String(list.length);
  $('#list').innerHTML = list.length
    ? list
        .map(
          (p) => `<li><button class="item ${state.selected === p.id ? 'active' : ''}" data-id="${p.id}">
            ${avatarHtml(p)}<span><b>${esc(tx(p.name))}</b><small>${years(p)} · ${p.grade} ${t('grade')}</small></span></button></li>`,
        )
        .join('')
    : `<li class="empty">${t('nothing')}</li>`;
}

// ---------- card ----------
function section(title: string, body: string) {
  return body ? `<section><h3>${title}</h3>${body}</section>` : '';
}

function renderCard() {
  const card = $('#card');
  const p = state.selected ? byId.get(state.selected) : null;
  document.body.classList.toggle('card-open', !!p);
  if (!p) {
    card.innerHTML = '';
    return;
  }
  const ruNote = getLang() === 'ru' && !p.name.ru ? `<p class="note">${t('ruMissing')}</p>` : '';
  const topicRows = topics
    .filter((tp) => tp.persons.includes(p.id))
    .map(
      (tp) =>
        `<li><span class="tag">${tp.section}</span> ${esc(tx(tp.question))}<br><small>${tp.objectives
          .map((o) => `<b>${o.code}</b> ${esc(o.kk)}`)
          .join('<br>')}</small></li>`,
    )
    .join('');
  const steps = p.path
    .map((s) => {
      const names = s.places.map((k) => tx(places[k].name)).join(', ');
      const showNames = names && !s.text.startsWith(names.split(/[ ,(]/)[0]);
      return `<li><button class="step-btn" data-step="${s.n}" ${s.places.length ? '' : 'disabled'}><b>${s.n}</b></button><span>${
        showNames ? `<b>${esc(names)}</b> — ` : ''
      }${esc(getLang() === 'ru' && s.textRu ? s.textRu : s.text)}</span></li>`;
    })
    .join('');
  const related = p.related
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((r) => `<button class="chip" data-id="${r!.id}">${avatarHtml(r!)}${esc(tx(r!.name))}</button>`)
    .join('');
  const src = p.sourceExcerpt
    ? `<blockquote>${esc(tx(p.sourceExcerpt.text))}<cite>${esc(tx(p.sourceExcerpt.origin))}</cite></blockquote><p class="q">${esc(
        tx(p.sourceExcerpt.question),
      )}</p>`
    : '';
  const quiz = p.quiz
    .map(
      (q, i) =>
        `<div class="quiz" data-q="${i}"><p>${i + 1}. ${esc(tx(q.q))}</p>${q.options
          .map((o, j) => `<button class="opt" data-q="${i}" data-o="${j}">${esc(tx(o))}</button>`)
          .join('')}</div>`,
    )
    .join('');

  card.innerHTML = `
    <button class="close" aria-label="${t('close')}">×</button>
    <header class="card-head">
      ${avatarHtml(p, 'l')}
      <div><h2>${esc(tx(p.name))}</h2><p class="years">${years(p)}</p><p class="role">${esc(tx(p.role))}</p>
      ${p.verified ? '' : `<span class="badge">${t('notVerified')}</span>`}</div>
    </header>
    ${ruNote}
    ${section(t('curriculum'), topicRows ? `<ul class="topics">${topicRows}</ul>` : '')}
    ${section(t('bio'), tx(p.bio) ? `<p>${esc(tx(p.bio))}</p>` : '')}
    ${section(t('path'), `<ol class="steps">${steps}</ol>`)}
    ${section(t('works'), tx(p.works) ? `<p>${esc(tx(p.works))}</p>` : '')}
    ${section(t('contribution'), tx(p.contribution) ? `<p>${esc(tx(p.contribution))}</p>` : '')}
    ${section(t('twoSided'), tx(p.twoSided) ? `<p class="q">${esc(tx(p.twoSided))}</p>` : '')}
    ${section(t('source'), src)}
    ${section(t('vso'), tx(p.vsoQuestion) ? `<p class="q vso">${esc(tx(p.vsoQuestion))}</p>` : '')}
    ${section(t('quiz'), quiz)}
    ${section(t('related'), related ? `<div class="chips">${related}</div>` : '')}
    ${section(t('refs'), `<p class="refs">${esc(p.textbookRefs)}</p>`)}
  `;
  card.scrollTop = 0;
}

function select(id: string | null) {
  state.selected = id;
  if (id) history.replaceState(null, '', `#/p/${id}`);
  else history.replaceState(null, '', location.pathname + location.search);
  renderList();
  renderCard();
  const p = id ? byId.get(id) : null;
  if (p) drawPath(p);
  else {
    pathLayer.clearLayers();
    map.flyToBounds(KZ_BOUNDS, { duration: 0.6 });
  }
}

// ---------- chrome ----------
function renderChrome() {
  $('#title').textContent = t('title');
  $('#subtitle').textContent = t('subtitle');
  ($('#search') as HTMLInputElement).placeholder = t('search');
  $('#persons-h').textContent = t('persons');
  $('#reset').title = t('reset');
  document.querySelectorAll<HTMLButtonElement>('[data-grade]').forEach((b) => {
    const g = Number(b.dataset.grade);
    b.textContent = g ? `${g} ${t('grade')}` : t('all');
    b.classList.toggle('active', g === state.grade);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.classList.toggle('active', b.dataset.lang === getLang()));
}

function renderAll() {
  renderChrome();
  renderMarkers();
  renderList();
  renderCard();
}

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!el) return;
  if (el.dataset.grade !== undefined) {
    state.grade = Number(el.dataset.grade) as 0 | 9 | 10;
    renderAll();
  } else if (el.dataset.lang) {
    setLang(el.dataset.lang as Lang);
    renderAll();
  } else if (el.classList.contains('item') || el.classList.contains('chip')) {
    select(el.dataset.id!);
  } else if (el.classList.contains('close')) {
    select(null);
  } else if (el.classList.contains('step-btn')) {
    focusStep(Number(el.dataset.step));
  } else if (el.id === 'reset') {
    select(null);
  } else if (el.classList.contains('opt')) {
    const p = byId.get(state.selected!)!;
    const q = p.quiz[Number(el.dataset.q)];
    const ok = Number(el.dataset.o) === q.answer;
    el.classList.add(ok ? 'right' : 'wrong');
    if (!ok) el.parentElement!.querySelectorAll<HTMLElement>('.opt')[q.answer].classList.add('right');
  }
});

$('#search').addEventListener('input', (e) => {
  state.query = (e.target as HTMLInputElement).value;
  renderMarkers();
  renderList();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.selected) select(null);
});

setLang(getLang());
renderAll();
const m = location.hash.match(/^#\/p\/([\w-]+)/);
if (m && byId.has(m[1])) select(m[1]);
