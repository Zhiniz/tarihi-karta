import L from 'leaflet';
import { esc, places } from './data';
import { getLang, t } from './i18n';
import { state } from './store';
import { overlayLayer } from './map';
import { $ } from './ui';

// Схема, шамамен: контуры границ НЕ рисуются (в материалах нет надёжных контуров) —
// только столицы республики по годам и подписи территорий. Источники: 9 кл., с. 59; 10 кл., с. 53, 129; события e1920b, e1925, e1929a, e1936, e1997.
type B = { kk: string; ru: string };
const tt = (b: B) => b[getLang()] || b.kk;

interface Capital {
  from: number;
  to: number;
  place: string;
  name: B;
  polity: B;
}
export const CAPITALS: Capital[] = [
  { from: 1920, to: 1924, place: 'orenburg', name: { kk: 'Орынбор', ru: 'Оренбург' }, polity: { kk: 'Қырғыз (Қазақ) АКСР-і', ru: 'Киргизская (Казахская) АССР' } },
  { from: 1925, to: 1928, place: 'kyzylorda', name: { kk: 'Қызылорда (Перовск)', ru: 'Кызылорда (Перовск)' }, polity: { kk: 'Қазақ АКСР-і', ru: 'Казахская АССР' } },
  { from: 1929, to: 1996, place: 'almaty', name: { kk: 'Алматы', ru: 'Алма-Ата (Алматы)' }, polity: { kk: 'Қазақ АКСР-і → Қазақ КСР-і (1936) → Қазақстан Республикасы (1991)', ru: 'Казахская АССР → Казахская ССР (1936) → Республика Казахстан (1991)' } },
  { from: 1997, to: 2026, place: 'astana', name: { kk: 'Ақмола → Астана', ru: 'Акмола → Астана' }, polity: { kk: 'Қазақстан Республикасы', ru: 'Республика Казахстан' } },
];

const polityAt = (y: number): B | null => {
  if (y < 1920) return null;
  if (y <= 1924) return { kk: 'Қырғыз (Қазақ) АКСР-і', ru: 'Киргизская (Казахская) АССР' };
  if (y <= 1935) return { kk: 'Қазақ АКСР-і', ru: 'Казахская АССР' };
  if (y <= 1990) return { kk: 'Қазақ КСР-і', ru: 'Казахская ССР' };
  return { kk: 'Қазақстан Республикасы', ru: 'Республика Казахстан' };
};

const NOTES: { ll: [number, number]; from: number; to: number; text: B }[] = [
  { ll: [52.4, 68.5], from: 1960, to: 1965, text: { kk: 'Тың өлкесі (1960): Қостанай, Солтүстік Қазақстан, Көкшетау, Павлодар, Ақмола облыстарын Ресейге қосу жоспары — Ж. Тәшенов қарсы шықты (10-сынып, 26-б.)', ru: 'Целинный край (1960): план передачи России Костанайской, Северо-Казахстанской, Кокшетауской, Павлодарской, Акмолинской областей — против выступил Ж. Ташенев (10 кл., с. 26)' } },
  { ll: [43.65, 51.2], from: 1960, to: 1965, text: { kk: 'Маңғыстау: Түрікменстанға беру ұсынысы (Ж. Тәшенов тойтарыс берді)', ru: 'Мангистау: предложение передать Туркменистану (Ж. Ташенев воспротивился)' } },
  { ll: [41.6, 69.9], from: 1955, to: 1965, text: { kk: 'Бостандық ауданы: Өзбекстанға беру (ВСО спецификациясы)', ru: 'Бостандыкский район: передача Узбекистану (спецификация ВСО)' } },
];

export function renderBorders() {
  overlayLayer.clearLayers();
  const panel = $('#borders-panel');
  if (!state.borders) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const y = state.year;
  const caps = y === null ? CAPITALS : CAPITALS.filter((c) => y >= c.from && y <= c.to);
  for (const c of caps) {
    const pl = places[c.place];
    if (!pl) continue;
    L.marker([pl.lat, pl.lng], {
      icon: L.divIcon({
        className: 'capital-pin',
        html: `<span class="cap-star">★</span><span class="cap-label">${esc(tt(c.name))}<small>${c.from}${c.to >= 2026 ? '–' : '–' + c.to}</small></span>`,
        iconSize: [0, 0],
      }),
      interactive: false,
      zIndexOffset: 800,
    }).addTo(overlayLayer);
  }
  for (const n of NOTES) {
    if (y !== null && (y < n.from || y > n.to)) continue;
    L.marker(n.ll, {
      icon: L.divIcon({ className: 'note-pin', html: `<span>${esc(tt(n.text))}<small>${t('approx')}</small></span>`, iconSize: [0, 0] }),
      interactive: false,
    }).addTo(overlayLayer);
  }
  const polity = y === null ? null : polityAt(y);
  panel.innerHTML = `<b>${t('layersBorders')}</b>
    ${y === null ? `<ul>${CAPITALS.map((c) => `<li><span>${c.from}–${c.to >= 2026 ? '…' : c.to}</span> ${esc(tt(c.name))} — ${esc(tt(c.polity))}</li>`).join('')}</ul>` : `<p>${y}: ${polity ? esc(tt(polity)) : '—'}</p>`}
    <p class="note">${t('bordersNote')}</p>`;
}
