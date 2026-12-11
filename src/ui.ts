import type { Person } from './types';
import { CATEGORY_COLORS, t } from './i18n';
import { esc, initials } from './data';
import { tx } from './i18n';

export const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

export function avatarHtml(p: Person, size: 'm' | 'l' | 's' = 'm', lazy = true) {
  const color = CATEGORY_COLORS[p.category] ?? '#0f766e';
  const inner = p.portrait
    ? `<img src="${esc(p.portrait.src)}" alt="" ${lazy ? 'loading="lazy" ' : ''}decoding="async">`
    : `<span aria-hidden="true">${esc(initials(tx(p.name)))}</span>`;
  return `<span class="avatar avatar-${size}" style="--c:${color}">${inner}</span>`;
}

let toastTimer = 0;
export function toast(msg: string) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2400);
}

export const personLabel = (p: Person) => `${tx(p.name)} (${p.born}–${p.died ?? ''})`;

export function gradeLabel(g: number) {
  return t('gradeN', { n: g });
}

/** Простая детерминированная псевдослучайность — для перемешивания вариантов. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const sample = <T,>(arr: T[], n: number) => shuffle(arr).slice(0, n);

/** Расстояние между точками, км (haversine). */
export function distKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
