import { byId, esc, events } from './data';
import { filteredPersons } from './filters';
import { t, tx } from './i18n';
import { notify, state } from './store';
import { $ } from './ui';
import { avatarHtml } from './ui';

export const Y_MIN = 1800;
export const Y_MAX = 2026;
const pct = (y: number) => ((y - Y_MIN) / (Y_MAX - Y_MIN)) * 100;

let timer = 0;
let built = false;

function build() {
  const el = $('#timeline');
  // ряды для отметок: жадное размещение, чтобы метки близких лет не перекрывались
  const ROWS = 4;
  const placed = events.map((e, i) => ({ e, x: pct(e.year), r: i % ROWS }));
  const rowsN = ROWS;
  el.innerHTML = `
    <div class="tl-info" id="tl-info" hidden></div>
    <div class="tl-bar">
      <button id="tl-play" class="tl-play" aria-label="${t('play')}" title="${t('play')}">▶</button>
      <div class="tl-track">
        <div class="tl-ticks" style="height:${rowsN * 14 + 4}px">
          ${placed
            .map(
              ({ e, x, r }) =>
                `<button class="tick" data-event="${e.id}" style="left:${x}%;top:${r * 14}px" title="${esc(`${e.year}: ${tx(e.title)}`)}" aria-label="${esc(`${e.year}: ${tx(e.title)}`)}"></button>`,
            )
            .join('')}
        </div>
        <input id="tl-range" type="range" min="${Y_MIN}" max="${Y_MAX}" step="1" value="1917" aria-label="${t('yearSlider')}">
        <div class="tl-scale" aria-hidden="true">${[1800, 1850, 1900, 1950, 2000].map((y) => `<span style="left:${pct(y)}%">${y}</span>`).join('')}</div>
      </div>
      <div class="tl-year"><output id="tl-year" aria-live="polite">—</output><small id="tl-count"></small></div>
      <button id="tl-all" class="tl-all" aria-pressed="true">${t('yearAll')}</button>
    </div>`;
  built = true;
}

export function renderTimeline() {
  if (!built) build();
  const range = $<HTMLInputElement>('#tl-range');
  const on = state.year !== null;
  if (on) range.value = String(state.year);
  range.classList.toggle('off', !on);
  $('#tl-year').textContent = on ? String(state.year) : '—';
  const all = $('#tl-all');
  all.classList.toggle('active', !on);
  all.setAttribute('aria-pressed', String(!on));
  $('#tl-count').textContent = on ? `${filteredPersons().length} ${t('persons_n')}` : '';
  $('#tl-play').textContent = timer ? '⏸' : '▶';
  $('#tl-play').setAttribute('aria-label', timer ? t('pause') : t('play'));
  document.querySelectorAll<HTMLElement>('.tick').forEach((b) => b.classList.toggle('sel', b.dataset.event === state.event));
  // информация о событии
  const info = $('#tl-info');
  const ev = state.event ? events.find((e) => e.id === state.event) : null;
  if (!ev) {
    info.hidden = true;
    info.innerHTML = '';
    return;
  }
  const chips = (ev.persons ?? [])
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((p) => `<button class="chip" data-id="${p!.id}">${avatarHtml(p!, 's')}${esc(tx(p!.name))}</button>`)
    .join('');
  info.hidden = false;
  info.innerHTML = `<button class="close" data-event-close aria-label="${t('close')}">×</button>
    <h4><span class="yr">${ev.year}${ev.endYear ? '–' + ev.endYear : ''}</span> ${esc(tx(ev.title))}</h4>
    <p>${esc(tx(ev.text))}</p>
    ${chips ? `<div class="chips"><span class="lbl">${t('eventPersons')}:</span>${chips}</div>` : ''}
    <p class="refs">${esc(ev.ref)}</p>`;
}

export function setYear(y: number | null) {
  state.year = y;
  if (y === null) stop();
  notify();
}
export function selectEvent(id: string | null) {
  state.event = id;
  if (id) {
    const ev = events.find((e) => e.id === id)!;
    state.year = ev.year;
  }
  notify();
}

export function play() {
  if (timer) return stop();
  if (state.year === null || state.year >= Y_MAX) state.year = 1860;
  timer = window.setInterval(() => {
    let y = (state.year ?? 1860) + 1;
    if (y > Y_MAX) {
      stop();
      return;
    }
    state.year = y;
    const ev = events.find((e) => e.year === y);
    if (ev) state.event = ev.id;
    notify();
  }, 170);
  notify();
}
export function stop() {
  if (timer) clearInterval(timer);
  timer = 0;
  if (built) $('#tl-play').textContent = '▶';
}
export const isPlaying = () => !!timer;

export function rebuild() {
  built = false;
}
