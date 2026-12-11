import type { Person } from './types';
import { t } from './i18n';
import { $ } from './ui';
import { focusStep } from './map';
export { cardHtml, lsSet } from './card-html';

// ---------- путешествие по жизненному пути ----------
let journeyTimer = 0;
let journeyStep = 0;
export function stopJourney() {
  clearInterval(journeyTimer);
  journeyTimer = 0;
  document.querySelectorAll('.steps li.current').forEach((li) => li.classList.remove('current'));
  const b = document.querySelector<HTMLElement>('[data-journey]');
  if (b) b.innerHTML = `▶ <span>${t('journey')}</span>`;
}
export function toggleJourney(p: Person) {
  if (journeyTimer) return stopJourney();
  const stepsWithPlace = p.path.filter((s) => s.places.length);
  if (!stepsWithPlace.length) return;
  journeyStep = 0;
  if (window.matchMedia('(max-width: 800px)').matches) setSheet('peek');
  const b = document.querySelector<HTMLElement>('[data-journey]');
  if (b) b.innerHTML = `⏸ <span>${t('stopJourney')}</span>`;
  const go = () => {
    if (journeyStep >= stepsWithPlace.length) return stopJourney();
    const s = stepsWithPlace[journeyStep++];
    document.querySelectorAll('.steps li.current').forEach((li) => li.classList.remove('current'));
    const li = document.querySelector<HTMLElement>(`.step-btn[data-step="${s.n}"]`)?.closest('li');
    li?.classList.add('current');
    li?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    focusStep(p, s.n);
  };
  go();
  journeyTimer = window.setInterval(go, 3200);
}

// ---------- мобильная шторка ----------
export type SheetState = 'peek' | 'half' | 'full';
export function setSheet(s: SheetState) {
  const card = $('#card');
  card.dataset.sheet = s;
}
export function cycleSheet() {
  const card = $('#card');
  const cur = (card.dataset.sheet as SheetState) || 'half';
  setSheet(cur === 'peek' ? 'half' : cur === 'half' ? 'full' : 'peek');
}
/** Жест: тянем ручку вверх/вниз. */
export function initSheetGestures() {
  const card = $('#card');
  let startY = 0;
  let active = false;
  card.addEventListener('pointerdown', (e) => {
    if (!(e.target as HTMLElement).closest('.sheet-handle')) return;
    active = true;
    startY = e.clientY;
  });
  window.addEventListener('pointerup', (e) => {
    if (!active) return;
    active = false;
    const dy = e.clientY - startY;
    const cur = (card.dataset.sheet as SheetState) || 'half';
    if (Math.abs(dy) < 12) return; // клик обработает обычный обработчик
    const order: SheetState[] = ['peek', 'half', 'full'];
    const i = order.indexOf(cur);
    setSheet(order[Math.max(0, Math.min(2, i + (dy < 0 ? 1 : -1)))]);
    card.dataset.dragged = '1';
    setTimeout(() => delete card.dataset.dragged, 50);
  });
}
