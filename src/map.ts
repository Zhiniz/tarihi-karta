import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Person } from './types';
import { esc, firstPlaceKey, places, placeVisits, yearsLabel } from './data';
import { getLang, t, tx } from './i18n';
import { avatarHtml } from './ui';
import { enableOfflineBase, refreshOfflineLabels } from './offline-base';

export const KZ_BOUNDS = L.latLngBounds([40.5, 46.5], [55.5, 87.5]);
export const map = L.map('map', { zoomControl: false, worldCopyJump: true, minZoom: 3, attributionControl: true }).fitBounds(KZ_BOUNDS);
L.control.zoom({ position: 'topright', zoomInTitle: t('zoomIn'), zoomOutTitle: t('zoomOut') }).addTo(map);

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
/** Раскладываем аватары, у которых совпадает точка, по кругу в пикселях (пересчёт при смене масштаба). */
function layoutMarkers() {
  const groups = new Map<string, { m: L.Marker; base: L.LatLng }[]>();
  markerEntries.forEach((e) => {
    const g = groups.get(e.key) ?? [];
    g.push({ m: e.marker, base: e.base });
    groups.set(e.key, g);
  });
  groups.forEach((g) => {
    if (g.length === 1) {
      g[0].m.setLatLng(g[0].base);
      return;
    }
    const c = map.latLngToLayerPoint(g[0].base);
    const R = Math.max(30, (g.length * 48) / (2 * Math.PI));
    g.forEach((e, i) => {
      const a = (i / g.length) * 2 * Math.PI - Math.PI / 2;
      e.m.setLatLng(map.layerPointToLatLng(L.point(c.x + R * Math.cos(a), c.y + R * Math.sin(a))));
    });
  });
}
const markerEntries: { key: string; marker: L.Marker; base: L.LatLng }[] = [];
map.on('zoomend', layoutMarkers);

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
        html: avatarHtml(p),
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
  map.flyToBounds(KZ_BOUNDS, { duration: 0.6, ...padding() });
}
export function fitPersons(list: Person[]) {
  const pts = list.flatMap((p) => p.path.flatMap((s) => s.places)).map((k) => places[k]).filter(Boolean).map((pl) => L.latLng(pl.lat, pl.lng));
  if (pts.length) map.flyToBounds(L.latLngBounds(pts), { duration: 0.7, maxZoom: 7, ...padding() });
}

export function invalidate() {
  map.invalidateSize();
}
export function refreshLang() {
  refreshOfflineLabels();
  if (placeMode) showPlaces(placeMode, placeSelected);
  else showPersons(currentList, currentSelected);
}
export function whenReady(fn: () => void) {
  map.whenReady(fn);
}
