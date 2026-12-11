import L from 'leaflet';
import { getLang } from './i18n';

// Офлайн-подложка: границы стран из пакета world-atlas (Natural Earth, общественное достояние), подгружается лениво.
const NAMES: Record<string, [string, string]> = {
  Kazakhstan: ['Қазақстан', 'Казахстан'],
  Russia: ['Ресей', 'Россия'],
  China: ['Қытай', 'Китай'],
  Uzbekistan: ['Өзбекстан', 'Узбекистан'],
  Kyrgyzstan: ['Қырғызстан', 'Кыргызстан'],
  Turkmenistan: ['Түрікменстан', 'Туркменистан'],
  Tajikistan: ['Тәжікстан', 'Таджикистан'],
  Mongolia: ['Моңғолия', 'Монголия'],
  Ukraine: ['Украина', 'Украина'],
  Belarus: ['Беларусь', 'Беларусь'],
  Turkey: ['Түркия', 'Турция'],
  Iran: ['Иран', 'Иран'],
  Afghanistan: ['Ауғанстан', 'Афганистан'],
  Germany: ['Германия', 'Германия'],
  France: ['Франция', 'Франция'],
  Sweden: ['Швеция', 'Швеция'],
  Argentina: ['Аргентина', 'Аргентина'],
  'United States of America': ['АҚШ', 'США'],
  Czechia: ['Чехия', 'Чехия'],
  Azerbaijan: ['Әзірбайжан', 'Азербайджан'],
  Georgia: ['Грузия', 'Грузия'],
  Poland: ['Польша', 'Польша'],
  India: ['Үндістан', 'Индия'],
  Pakistan: ['Пәкістан', 'Пакистан'],
  Japan: ['Жапония', 'Япония'],
};

let layer: L.GeoJSON | null = null;
let labels: L.LayerGroup | null = null;

export async function enableOfflineBase(map: L.Map) {
  if (layer) return;
  const [topo, world] = await Promise.all([import('topojson-client'), import('world-atlas/countries-50m.json')]);
  const w = (world as any).default ?? world;
  const fc = topo.feature(w, w.objects.countries) as any;
  layer = L.geoJSON(fc, { style: { color: '#7c9a92', weight: 0.8, fillColor: '#e7efe9', fillOpacity: 1 }, interactive: false }).addTo(map);
  layer.bringToBack();
  labels = L.layerGroup().addTo(map);
  layer.eachLayer((l: any) => {
    const name = l.feature?.properties?.name as string;
    const nm = NAMES[name];
    if (!nm) return;
    const c = l.getBounds().getCenter();
    L.marker(c, {
      interactive: false,
      icon: L.divIcon({ className: 'country-label', html: `<span data-kk="${nm[0]}" data-ru="${nm[1]}">${nm[getLang() === 'ru' ? 1 : 0]}</span>`, iconSize: [0, 0] }),
    }).addTo(labels!);
  });
}

export function refreshOfflineLabels() {
  document.querySelectorAll<HTMLElement>('.country-label span').forEach((s) => (s.textContent = s.dataset[getLang()] ?? s.textContent));
}
