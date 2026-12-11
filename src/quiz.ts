import L from 'leaflet';
import type { Person } from './types';
import { esc, events, persons, places, visitedPlaces, placeVisits } from './data';
import { t, tx, txs } from './i18n';
import { $, distKm, sample, shuffle } from './ui';
import { enableOfflineBase } from './offline-base';

type Mode = 'who' | 'map' | 'chrono' | 'cards' | 'flash';
const N = 8;

interface Choice {
  label: string;
  correct: boolean;
}
type Q =
  | { kind: 'choice'; head: string; clues: string[]; portrait?: Person; options: Choice[]; answerText: string }
  | { kind: 'map'; place: string; ctx: string }
  | { kind: 'chrono'; items: { label: string; year: number }[] };

let session: { mode: Mode; qs: Q[]; i: number; score: number; max: number; answered: boolean; picked: number[] } | null = null;
let qmap: L.Map | null = null;
let shufCache: Record<number, number[]> = {};

const surnameRoots = (p: Person) =>
  [p.name.kk, p.name.ru]
    .flatMap((n) => n.split(/\s+/))
    .filter((w) => w.length > 3)
    .map((w) => w.toLowerCase().slice(0, 5));
const leaks = (txt: string, p: Person) => surnameRoots(p).some((r) => txt.toLowerCase().includes(r));

function whoQuestion(p: Person): Q {
  const clues: string[] = [];
  const role = tx(p.role);
  if (role && !leaks(role, p)) clues.push(role);
  clues.push(`${p.born}–${p.died ?? ''}`);
  const steps = shuffle(p.path.filter((s) => s.year && !leaks(txs(s.text, s.textRu), p)));
  for (const s of steps.slice(0, 2)) clues.push(`${s.year}: ${txs(s.text, s.textRu)}`);
  const contrib = tx(p.contribution).split(/(?<=[.!?])\s+/)[0];
  if (contrib && !leaks(contrib, p)) clues.push(contrib);
  const pool = persons.filter((x) => x.id !== p.id);
  const same = shuffle(pool.filter((x) => x.category === p.category || x.grade === p.grade));
  const rest = shuffle(pool.filter((x) => !same.includes(x)));
  const wrong = [...same, ...rest].slice(0, 3);
  const options = shuffle([{ label: tx(p.name), correct: true }, ...wrong.map((w) => ({ label: tx(w.name), correct: false }))]);
  return { kind: 'choice', head: t('whoAsk'), clues, portrait: p.portrait ? p : undefined, options, answerText: tx(p.name) };
}

function cardsQuestion(): Q {
  const p = sample(persons, 1)[0];
  const q = sample(p.quiz, 1)[0];
  const options = shuffle(q.options.map((o, i) => ({ label: tx(o), correct: i === q.answer })));
  return { kind: 'choice', head: `${tx(p.name)}`, clues: [tx(q.q)], options, answerText: tx(q.options[q.answer]) };
}

function mapQuestion(key: string): Q {
  const v = placeVisits.get(key) ?? [];
  const pick = sample(v, 1)[0];
  const ctx = pick ? `${tx(pick.person.name)}${pick.step.year ? ', ' + pick.step.year : ''}: ${txs(pick.step.text, pick.step.textRu)}` : '';
  return { kind: 'map', place: key, ctx };
}

function chronoQuestion(): Q {
  const pool: { label: string; year: number }[] = events.map((e) => ({ label: tx(e.title), year: e.year }));
  for (const p of persons) for (const s of p.path) if (s.year && s.year > 1880 && s.n > 1) pool.push({ label: `${tx(p.name)}: ${txs(s.text, s.textRu)}`.slice(0, 120), year: s.year });
  for (let tries = 0; tries < 50; tries++) {
    const pick = sample(events.length >= 4 ? [...pool.slice(0, events.length), ...sample(pool.slice(events.length), 3)] : pool, 4);
    const ys = pick.map((x) => x.year).sort((a, b) => a - b);
    if (ys.every((y, i) => i === 0 || y - ys[i - 1] >= 2)) return { kind: 'chrono', items: pick };
  }
  return { kind: 'chrono', items: sample(pool, 4) };
}

// ---------- карточки для повторения ----------
let flash: { deck: Person[]; known: number; total: number; flipped: boolean } | null = null;
function startFlash() {
  const deck = shuffle(persons);
  flash = { deck, known: 0, total: deck.length, flipped: false };
  session = null;
  renderFlash();
}
function renderFlash() {
  const root = $('#view-quiz');
  const f = flash!;
  if (!f.deck.length) {
    root.innerHTML = `<div class="page quiz result"><h2>${t('allKnown')}</h2><p class="big-score">${f.known}<small> / ${f.total}</small></p><p><button class="btn" data-qmode="flash">${t('again')}</button> <button class="btn ghost" data-qmenu>${t('toMenu')}</button></p></div>`;
    return;
  }
  const p = f.deck[0];
  const sents = tx(p.contribution).split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
  root.innerHTML = `<div class="page quiz"><div class="q-head"><span>${t('left')}: ${f.deck.length}</span><span class="pill">${t('know')}: ${f.known}</span><button class="link-btn" data-qmenu>${t('toMenu')}</button></div>
    <div class="flash"><div class="flash-card">${
      f.flipped
        ? `<div class="back"><p><b>${esc(tx(p.name))}</b> (${p.born}–${p.died ?? ''})</p><p>${esc(tx(p.role))}</p><p>${esc(sents)}</p><p class="origin">${esc(p.textbookRefs)}</p></div>`
        : `<h3>${esc(tx(p.name))}</h3><p>${p.born}–${p.died ?? ''} · ${p.grade} ${t('grade')}</p>`
    }</div></div>
    <div class="flash-btns">${
      f.flipped
        ? `<button class="btn" data-fknow>✔ ${t('know')}</button><button class="btn ghost" data-frepeat>↻ ${t('repeat')}</button>`
        : `<button class="btn" data-fflip>${t('flip')}</button>`
    }</div></div>`;
}

function start(mode: Mode) {
  if (mode === 'flash') return startFlash();
  flash = null;
  const qs: Q[] = [];
  if (mode === 'who') sample(persons, N).forEach((p) => qs.push(whoQuestion(p)));
  else if (mode === 'cards') for (let i = 0; i < N; i++) qs.push(cardsQuestion());
  else if (mode === 'map') sample(visitedPlaces.filter((k) => places[k]), N).forEach((k) => qs.push(mapQuestion(k)));
  else for (let i = 0; i < N; i++) qs.push(chronoQuestion());
  shufCache = {};
  session = { mode, qs, i: 0, score: 0, max: mode === 'map' ? N * 100 : N, answered: false, picked: [] };
  render();
}

export function renderQuiz() {
  render();
}

function menu() {
  const card = (m: Mode, title: string, text: string, icon: string) =>
    `<button class="mode-card" data-qmode="${m}"><span class="mc-ico" aria-hidden="true">${icon}</span><b>${title}</b><small>${text}</small></button>`;
  return `<h2>${t('quizTitle')}</h2><p class="lead">${t('quizIntro')}</p>
    <div class="mode-grid">
      ${card('who', t('quizWho'), t('quizWhoText'), '🧑')}
      ${card('map', t('quizMap'), t('quizMapText'), '📍')}
      ${card('chrono', t('quizChrono'), t('quizChronoText'), '⏳')}
      ${card('cards', t('quizCards'), t('quizCardsText'), '✅')}
      ${card('flash', t('quizFlash'), t('quizFlashText'), '🗂')}
    </div>
    <p><button class="btn ghost" data-board>${t('classMode')}</button></p>`;
}

function render() {
  const root = $('#view-quiz');
  if (qmap) {
    qmap.remove();
    qmap = null;
  }
  if (flash && !session) return renderFlash();
  if (!session) {
    root.innerHTML = `<div class="page quiz">${menu()}</div>`;
    return;
  }
  const s = session;
  if (s.i >= s.qs.length) {
    const pct = Math.round((s.score / s.max) * 100);
    const msg = pct >= 80 ? t('excellent') : pct >= 50 ? t('good') : t('needWork');
    root.innerHTML = `<div class="page quiz result"><h2>${t('result')}</h2>
      <p class="big-score">${s.mode === 'map' ? s.score : s.score}<small> / ${s.max}</small></p>
      <p class="lead">${pct}% — ${msg}</p>
      <p><button class="btn" data-qmode="${s.mode}">${t('again')}</button> <button class="btn ghost" data-qmenu>${t('toMenu')}</button></p></div>`;
    return;
  }
  const q = s.qs[s.i];
  const head = `<div class="q-head"><span>${t('question')} ${s.i + 1} ${t('of')} ${s.qs.length}</span><span class="pill">${t('score')}: ${s.score}</span><button class="link-btn" data-qmenu>${t('toMenu')}</button></div>
    <div class="progress" role="progressbar" aria-valuenow="${s.i}" aria-valuemax="${s.qs.length}"><i style="width:${(s.i / s.qs.length) * 100}%"></i></div>`;
  if (q.kind === 'choice') {
    root.innerHTML = `<div class="page quiz">${head}
      <h3 class="q-title">${esc(q.head)}</h3>
      ${q.portrait?.portrait ? `<img class="q-portrait" src="${esc(q.portrait.portrait.src)}" alt="">` : ''}
      <ul class="clues">${q.clues.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <div class="q-opts">${q.options.map((o, i) => `<button class="opt big" data-copt="${i}">${esc(o.label)}</button>`).join('')}</div>
      <div class="q-foot" id="q-foot" hidden></div></div>`;
  } else if (q.kind === 'map') {
    const pl = places[q.place];
    root.innerHTML = `<div class="page quiz wide">${head}
      <h3 class="q-title">${t('whereAsk')} <mark>${esc(tx(pl.name))}</mark></h3>
      <p class="hint">${esc(q.ctx)}</p>
      <p class="hint" id="q-click">${t('clickMap')}</p>
      <div id="quiz-map" class="quiz-map" role="application" aria-label="${t('mapLabel')}"></div>
      <div class="q-foot" id="q-foot" hidden></div></div>`;
    mountQuizMap(q);
  } else {
    const items = q.items;
    const order = (shufCache[s.i] ??= shuffle(q.items.map((_, i) => i)));
    root.innerHTML = `<div class="page quiz">${head}
      <h3 class="q-title">${t('chronoAsk')}</h3>
      <div class="q-opts chrono">${order
        .map((i: number) => {
          const pos = s.picked.indexOf(i);
          return `<button class="opt big ${pos >= 0 ? 'picked' : ''}" data-cchrono="${i}" ${s.answered ? 'disabled' : ''}>${pos >= 0 ? `<b class="num">${pos + 1}</b>` : ''}${esc(items[i].label)}${s.answered ? ` <em class="yr">${items[i].year}</em>` : ''}</button>`;
        })
        .join('')}</div>
      <div class="q-foot" id="q-foot" hidden></div></div>`;
    if (s.answered) finishFoot(true);
  }
}

function footNext(msg: string, ok: boolean | null) {
  const foot = $('#q-foot');
  foot.hidden = false;
  foot.innerHTML = `<p class="fb ${ok === null ? '' : ok ? 'ok' : 'bad'}" role="status">${msg}</p><button class="btn" data-qnext>${session!.i + 1 >= session!.qs.length ? t('finish') : t('next')}</button>`;
  foot.querySelector<HTMLElement>('[data-qnext]')!.focus();
}

function finishFoot(forceShow = false) {
  if (!session) return;
  const q = session.qs[session.i];
  if (q.kind !== 'chrono') return;
  const ok = session.picked.every((idx, pos) => pos === 0 || q.items[session!.picked[pos - 1]].year <= q.items[idx].year);
  if (!forceShow) {
    session.answered = true;
    if (ok) session.score += 1;
    render();
    return;
  }
  const sorted = q.items.slice().sort((a, b) => a.year - b.year).map((x) => `${x.year}`).join(' → ');
  footNext(ok ? t('correct') : `${t('correctAnswerWas')}: ${sorted}`, ok);
}

function mountQuizMap(q: Extract<Q, { kind: 'map' }>) {
  const KZ = L.latLngBounds([40.5, 46.5], [55.5, 87.5]);
  qmap = L.map('quiz-map', { worldCopyJump: true, minZoom: 3 }).fitBounds(KZ);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 18, crossOrigin: true }).addTo(qmap);
  if (!navigator.onLine) enableOfflineBase(qmap);
  const target = places[q.place];
  qmap.on('click', (e: L.LeafletMouseEvent) => {
    if (!session || session.answered) return;
    session.answered = true;
    const d = distKm([e.latlng.lat, e.latlng.lng], [target.lat, target.lng]);
    const pts = Math.max(0, Math.round(100 * (1 - d / 800)));
    session.score += pts;
    L.circleMarker(e.latlng, { radius: 8, color: '#7f1d1d', fillColor: '#ef4444', fillOpacity: 0.9 }).addTo(qmap!);
    L.circleMarker([target.lat, target.lng], { radius: 9, color: '#0f766e', fillColor: '#14b8a6', fillOpacity: 0.9 }).addTo(qmap!).bindTooltip(tx(target.name), { permanent: true, direction: 'top' });
    L.polyline([e.latlng, [target.lat, target.lng]], { color: '#b91c1c', dashArray: '5 5' }).addTo(qmap!);
    qmap!.fitBounds(L.latLngBounds([e.latlng, [target.lat, target.lng]]).pad(0.5), { maxZoom: 8 });
    $('#q-click').hidden = true;
    footNext(`${t('distance')}: ${Math.round(d)} ${t('km')} · +${pts}${target.approx ? ` (${t('approx')})` : ''}`, pts >= 60);
  });
}

/** Обработчик кликов страницы теста. Возвращает true, если событие обработано. */
export function quizClick(el: HTMLElement): boolean {
  if (el.dataset.qmode) {
    start(el.dataset.qmode as Mode);
    return true;
  }
  if (el.hasAttribute('data-fflip') && flash) {
    flash.flipped = true;
    renderFlash();
    return true;
  }
  if ((el.hasAttribute('data-fknow') || el.hasAttribute('data-frepeat')) && flash) {
    const c = flash.deck.shift()!;
    if (el.hasAttribute('data-fknow')) flash.known++;
    else flash.deck.push(c);
    flash.flipped = false;
    renderFlash();
    return true;
  }
  if (el.hasAttribute('data-qmenu')) {
    session = null;
    flash = null;
    render();
    return true;
  }
  if (!session) return false;
  const s = session;
  if (el.hasAttribute('data-qnext')) {
    s.i++;
    s.answered = false;
    s.picked = [];
    render();
    return true;
  }
  if (el.dataset.copt !== undefined && !s.answered) {
    const q = s.qs[s.i];
    if (q.kind !== 'choice') return false;
    s.answered = true;
    const idx = Number(el.dataset.copt);
    const ok = q.options[idx].correct;
    if (ok) s.score += 1;
    document.querySelectorAll<HTMLElement>('[data-copt]').forEach((b, i) => {
      (b as HTMLButtonElement).disabled = true;
      if (q.options[i].correct) b.classList.add('right');
      else if (i === idx) b.classList.add('wrong');
    });
    $('#view-quiz .pill').textContent = `${t('score')}: ${s.score}`;
    footNext(ok ? t('correct') : `${t('correctAnswerWas')}: ${esc(q.answerText)}`, ok);
    return true;
  }
  if (el.dataset.cchrono !== undefined && !s.answered) {
    const i = Number(el.dataset.cchrono);
    if (s.picked.includes(i)) return true;
    s.picked.push(i);
    const q = s.qs[s.i];
    if (q.kind === 'chrono' && s.picked.length === q.items.length) finishFoot();
    else render();
    return true;
  }
  return false;
}

export const quizReset = () => {
  session = null;
  flash = null;
};
export const quizSessionActive = () => !!session;
