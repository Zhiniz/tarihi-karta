import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Person } from './types';
import { esc, firstPlaceKey, places, placeVisits, yearsLabel } from './data';
import { getLang, t, tx } from './i18n';
import { avatarHtml } from './ui';
import { enableOfflineBase, refreshOfflineLabels } from './offline-base';

export const KZ_BOUNDS = L.latLngBounds([40.5, 46.5], [55.5, 87.5]);
export const map = L.map('map', { zoomControl: false, worldCopyJump: true, minZoom: 3, attributionControl: true }).fitBounds(KZ_BOUNDS);
L.control.zoom({ position: 'topleft', zoomInTitle: t('zoomIn'), zoomOutTitle: t('zoomOut') }).addTo(map);

export const handlers = {
  onPerson: (_id: string) => {},
  onPlace: (_key: string) => {},
};

// ---------- подложка: OSM + офлайн-схема ----------
const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 18,
  crossOrigin: true,
}).addTo(map);
let tileErrors = 0;
tiles.on('tileerror', () => {
  if (++tileErrors === 3) goOffline();
});
let offlineOn = false;
function goOffline() {
  if (offlineOn) return;
  offlineOn = true;
  enableOfflineBase(map).then(() => {
    const note = document.getElementById('offline-note');
    if (note) {
      note.textContent = t('offlineBase');
      note.hidden = false;
    }
  });
}
window.addEventListener('offline', goOffline);
window.addEventListener('online', () => {
  const note = document.getElementById('offline-note');
  if (note) note.hidden = true;
  tileErrors = 0;
});
if (!navigator.onLine) goOffline();

// ---------- слои ----------
const markersLayer = L.layerGroup().addTo(map);
const pathLayer = L.layerGroup().addTo(map);
export const overlayLayer = L.layerGroup().addTo(map);
const stepMarkers = new Map<number, L.Marker>();
let currentList: Person[] = [];
let currentSelected: string | null = null;
let placeMode: string[] | null = null;
let placeSelected: string | null = null;

/** Отступ справа/снизу, чтобы путь не прятался под карточкой/лентой. */
export function padding() {
  const card = document.getElementById('card')!;
  const mobile = window.matchMedia('(max-width: 800px)').matches;
  const tl = document.getElementById('timeline')!;
  const bottom = (tl?.offsetHeight ?? 0) + 30;
  return mobile
    ? { paddingTopLeft: [30, 30] as L.PointExpression, paddingBottomRight: [30, bottom + (card.classList.contains('open') ? window.innerHeight * 0.35 : 0)] as L.PointExpression }
    : {
        paddingTopLeft: [40, 40] as L.PointExpression,
        paddingBottomRight: [(card.classList.contains('open') ? card.offsetWidth : 0) + 40, bottom] as L.PointExpression,
      };
}

// ---------- аватары личностей ----------
/** Раскладка аватаров: близкие точки разводим в пикселях (релаксация), при увеличении масштаба они возвращаются к своим местам. */
function layoutMarkers() {
  const n = markerEntries.length;
  if (!n) return;
  const D = 50; // минимальное расстояние между центрами, px
  const base = markerEntries.map((e) => map.latLngToLayerPoint(e.base));
  const pos = base.map((p, i) => L.point(p.x + (i % 3) * 0.01, p.y + (i % 5) * 0.01));
  for (let it = 0; it < 40; it++) {
    let moved = false;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d = Math.hypot(dx, dy);
        if (d >= D) continue;
        if (d < 0.5) {
          const a = (i * 2.399 + j) % (2 * Math.PI);
          dx = Math.cos(a);
          dy = Math.sin(a);
          d = 1;
        }
        const push = (D - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        pos[i] = L.point(pos[i].x - ux * push, pos[i].y - uy * push);
        pos[j] = L.point(pos[j].x + ux * push, pos[j].y + uy * push);
        moved = true;
      }
    // не уходим далеко от исходной точки
    for (let i = 0; i < n; i++) {
      const dx = pos[i].x - base[i].x;
      const dy = pos[i].y - base[i].y;
      const d = Math.hypot(dx, dy);
      const max = 90;
      if (d > max) pos[i] = L.point(base[i].x + (dx / d) * max, base[i].y + (dy / d) * max);
    }
    if (!moved) break;
  }
  markerEntries.forEach((e, i) => e.marker.setLatLng(map.layerPointToLatLng(pos[i])));
}
const markerEntries: { key: string; marker: L.Marker; base: L.LatLng }[] = [];
map.on('zoomend', layoutMarkers);
map.on('viewreset', layoutMarkers);

export function showPersons(list: Person[], selectedId: string | null) {
  currentList = list;
  currentSelected = selectedId;
  placeMode = null;
  markersLayer.clearLayers();
  markerEntries.length = 0;
  for (const p of list) {
    const key = firstPlaceKey(p);
    if (!key) continue;
    const pl = places[key];
    const base = L.latLng(pl.lat, pl.lng);
    const dim = selectedId && selectedId !== p.id;
    const marker = L.marker(base, {
      icon: L.divIcon({
        className: `pm${dim ? ' dim' : ''}${selectedId === p.id ? ' sel' : ''}`,
        html: avatarHtml(p, 'm', false),
        iconSize: [46, 46],
        iconAnchor: [23, 23],
      }),
      title: tx(p.name),
      alt: tx(p.name),
      keyboard: true,
      riseOnHover: true,
      zIndexOffset: selectedId === p.id ? 900 : 0,
    })
      .on('click', () => handlers.onPerson(p.id))
      .bindTooltip(`<b>${esc(tx(p.name))}</b><br>${yearsLabel(p)}`, { direction: 'top', offset: [0, -22] });
    marker.addTo(markersLayer);
    markerEntries.push({ key, marker, base });
  }
  layoutMarkers();
}

// ---------- режим «Орындар» ----------
export function showPlaces(keys: string[], selectedKey: string | null) {
  placeMode = keys;
  placeSelected = selectedKey;
  markersLayer.clearLayers();
  markerEntries.length = 0;
  for (const k of keys) {
    const pl = places[k];
    if (!pl) continue;
    const n = placeVisits.get(k)?.length ? new Set(placeVisits.get(k)!.map((v) => v.person.id)).size : 0;
    const sel = selectedKey === k;
    L.marker([pl.lat, pl.lng], {
      icon: L.divIcon({
        className: `place-pin${sel ? ' sel' : ''}${selectedKey && !sel ? ' dim' : ''}`,
        html: `<span class="pp-n">${n}</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      }),
      title: tx(pl.name),
      alt: tx(pl.name),
      zIndexOffset: sel ? 900 : n,
    })
      .on('click', () => handlers.onPlace(k))
      .bindTooltip(`<b>${esc(tx(pl.name))}</b><br>${n} ${t('persons_n')}`, { direction: 'top', offset: [0, -16] })
      .addTo(markersLayer);
  }
}

export function flyToPlace(key: string, zoom = 6) {
  const pl = places[key];
  if (pl) map.flyTo([pl.lat, pl.lng], Math.max(map.getZoom(), zoom), { duration: 0.7 });
}

// ---------- путь личности ----------
export function showPath(p: Person | null, fit = true) {
  pathLayer.clearLayers();
  stepMarkers.clear();
  if (!p) return;
  const pts: L.LatLng[] = [];
  const ru = getLang() === 'ru';
  for (const s of p.path) {
    s.places.forEach((key) => {
      const pl = places[key];
      if (!pl) return;
      const ll = L.latLng(pl.lat, pl.lng);
      pts.push(ll);
      const sm = L.marker(ll, {
        icon: L.divIcon({ className: 'step', html: `<b>${s.n}</b>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
        zIndexOffset: 1000 + s.n,
        title: `${s.n}. ${tx(pl.name)}`,
        alt: `${s.n}. ${tx(pl.name)}`,
      })
        .bindPopup(
          `<div class="popup"><b>${s.n}. ${esc(tx(pl.name))}</b>${s.year ? ` · ${s.year}` : ''}${pl.approx ? ` <i>(${t('approx')})</i>` : ''}<p>${esc(
            ru && s.textRu ? s.textRu : s.text,
          )}</p></div>`,
        )
        .addTo(pathLayer);
      if (!stepMarkers.has(s.n)) stepMarkers.set(s.n, sm);
    });
  }
  if (pts.length > 1) L.polyline(pts, { color: '#0f766e', weight: 3, opacity: 0.85, dashArray: '6 6' }).addTo(pathLayer);
  if (pts.length && fit) map.flyToBounds(L.latLngBounds(pts), { duration: 0.8, maxZoom: 6, ...padding() });
}

export function focusStep(p: Person, n: number, openPopup = true) {
  const s = p.path.find((x) => x.n === n);
  if (!s || !s.places.length) return;
  const pl = places[s.places[0]];
  if (!pl) return;
  map.flyTo([pl.lat, pl.lng], Math.max(Math.min(map.getZoom(), 7), 6), { duration: 0.8 });
  if (openPopup) setTimeout(() => stepMarkers.get(n)?.openPopup(), 850);
}

export function fitAll() {
  if (window.matchMedia('(max-width: 800px)').matches) map.flyTo([48.5, 67], 4, { duration: 0.6 });
  else map.flyToBounds(KZ_BOUNDS, { duration: 0.6, ...padding() });
}
export function fitPersons(list: Person[]) {
  const pts = list.flatMap((p) => p.path.flatMap((s) => s.places)).map((k) => places[k]).filter(Boolean).map((pl) => L.latLng(pl.lat, pl.lng));
  if (pts.length) map.flyToBounds(L.latLngBounds(pts), { duration: 0.7, maxZoom: 7, ...padding() });
}

export function invalidate() {
  map.invalidateSize();
  layoutMarkers();
}
export function refreshLang() {
  refreshOfflineLabels();
  if (placeMode) showPlaces(placeMode, placeSelected);
  else showPersons(currentList, currentSelected);
}
export function whenReady(fn: () => void) {
  map.whenReady(fn);
}
