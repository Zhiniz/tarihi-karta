import qrcode from 'qrcode-generator';
import type { Person } from './types';
import { byId, esc, persons, places, topics, topicsByPerson, yearsLabel } from './data';
import { catName, getLang, t, tx, txs } from './i18n';
import { $ } from './ui';

function dlg(): HTMLDialogElement {
  let d = document.getElementById('dlg') as HTMLDialogElement | null;
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'dlg';
    d.addEventListener('click', (e) => {
      if (e.target === d || (e.target as HTMLElement).closest('[data-dlg-close]')) d!.close();
    });
    document.body.appendChild(d);
  }
  return d;
}
const firstSentence = (s: string) => s.split(/(?<=[.!?])\s+/)[0] ?? s;
const placeNames = (p: Person) =>
  [...new Set(p.path.flatMap((s) => s.places))]
    .map((k) => (places[k] ? tx(places[k].name) : ''))
    .filter(Boolean)
    .join(', ');

// ---------- сравнение двух личностей ----------
export function openCompare(aId: string, bId?: string) {
  const a = byId.get(aId)!;
  const others = persons.filter((p) => p.id !== aId);
  const b = (bId && byId.get(bId)) || byId.get(a.related[0]) || others[0];
  const col = (p: Person) => ({
    years: `${yearsLabel(p)} · ${p.grade} ${t('grade')}`,
    role: tx(p.role),
    cat: catName(p.category),
    places: placeNames(p),
    contrib: tx(p.contribution),
    secs: p.sections.join(', ') || (topicsByPerson.get(p.id) ?? []).map((x) => x.section).join(', '),
  });
  const A = col(a);
  const B = col(b);
  const row = (label: string, k: keyof typeof A) => `<tr><th scope="row">${label}</th><td>${esc(A[k])}</td><td>${esc(B[k])}</td></tr>`;
  const d = dlg();
  d.className = 'dlg wide';
  d.innerHTML = `<div class="dlg-in"><button class="close" data-dlg-close aria-label="${t('close')}">×</button>
    <h2>${t('compareTitle')}</h2>
    <label class="f">${t('compareWith')}
      <select id="cmp-b">${others.map((p) => `<option value="${p.id}" ${p.id === b.id ? 'selected' : ''}>${esc(tx(p.name))}</option>`).join('')}</select></label>
    <div class="table-wrap"><table class="cmp"><thead><tr><th></th><th>${esc(tx(a.name))}</th><th>${esc(tx(b.name))}</th></tr></thead><tbody>
      ${row(t('rowYears'), 'years')}${row(t('rowRole'), 'role')}${row(t('rowCategory'), 'cat')}${row(t('rowTopics'), 'secs')}${row(t('rowPlaces'), 'places')}${row(t('rowContribution'), 'contrib')}
    </tbody></table></div></div>`;
  d.querySelector('#cmp-b')!.addEventListener('change', (e) => openCompare(aId, (e.target as HTMLSelectElement).value));
  if (!d.open) d.showModal();
}

// ---------- QR-код ----------
export function openQr(id: string) {
  const p = byId.get(id)!;
  const url = `${location.origin}${location.pathname}#/p/${id}`;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const d = dlg();
  d.className = 'dlg';
  d.innerHTML = `<div class="dlg-in qr"><button class="close" data-dlg-close aria-label="${t('close')}">×</button>
    <h2>${esc(tx(p.name))}</h2>
    <div class="qr-img" role="img" aria-label="QR">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
    <p class="url">${esc(url)}</p><p class="hint">${t('qrHint')}</p>
    <p><button class="btn" onclick="window.print()">${t('print')}</button></p></div>`;
  if (!d.open) d.showModal();
}

// ---------- вариант ВСО по теме ----------
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

/** Границы предложения с учётом инициалов («Ж. Тәшенев»): точка после одной заглавной буквы не считается концом. */
function sentenceAround(text: string, idx: number): string {
  const isBoundary = (i: number) => {
    if (!/[.!?»]/.test(text[i]) || !/\s/.test(text[i + 1] ?? '')) return false;
    if (text[i] === '.' && /\p{Lu}/u.test(text[i - 1] ?? '') && (i < 2 || /[\s«(]/.test(text[i - 2]))) return false;
    return true;
  };
  let start = 0;
  for (let i = 0; i < idx; i++) if (isBoundary(i)) start = i + 2;
  let end = text.length;
  for (let i = idx; i < text.length; i++) if (isBoundary(i)) {
    end = i + 1;
    break;
  }
  return text.slice(start, end);
}
const clean = (q: string) =>
  q
    .replace(/^\s*\d\)\s*/, '')
    .replace(/\s*\(\d+\.\d+\.\d+\.\d+\)/g, '')
    .replace(/[«»]/g, '')
    .replace(/[.\s]+$/, '')
    .trim();

function cQuestion(p: Person): string {
  const ru = getLang() === 'ru';
  const txt = ru ? p.vsoQuestion.ru : p.vsoQuestion.kk;
  const needle = ru ? /[Оо]цените/ : /рөліне баға беріңіз/;
  const m = needle.exec(txt);
  if (m) {
    let q = clean(sentenceAround(txt, m.index)).replace(/^[^\p{L}«]+/u, '').replace(/^.*?(?:балл\)|нұсқа[^:]*):\s*/i, '');
    q = q.replace(/\.?\s*(Дереккөздер|Используйте|Используя).*$/s, '');
    if (q.length > 25 && !/^\p{Ll}/u.test(q)) return `${q}. ${ru ? 'Используйте источники и собственные знания, чтобы обосновать ответ.' : 'Дереккөздер мен өз біліміңізді пайдалана отырып жауабыңызды түсіндіріңіз.'}`;
  }
  return ru ? `Оцените роль личности «${tx(p.name)}». Используйте источники и собственные знания.` : `«${tx(p.name)}» тұлғасының рөліне баға беріңіз. Дереккөздер мен өз біліміңізді пайдаланыңыз.`;
}
const essayClaim = (p: Person) => {
  const kk = p.vsoQuestion.kk.match(/«([^»]{8,})»[^«»]{0,12}Сіз бұл пікірмен/)?.[1];
  const ru = p.vsoQuestion.ru.match(/«([^»]{8,})»[^«»]{0,16}(?:Насколько|Вы согласны)/)?.[1];
  return kk ? (getLang() === 'ru' ? ru || kk : kk) : null;
};

export function variantHtml(topicId: string | ''): string {
  const pool = topics.filter((x) => x.persons.length >= 2);
  const topic = topicId ? topics.find((x) => x.id === topicId)! : shuffle(pool)[0];
  const ps = topic.persons.map((id) => byId.get(id)!).filter((p) => p.sourceExcerpt);
  // 2–4 источника, суммарно ≤ 400 слов
  const picked: Person[] = [];
  let total = 0;
  for (const p of shuffle(ps)) {
    const w = words(p.sourceExcerpt!.text.kk);
    if (picked.length < 4 && total + w <= 400) {
      picked.push(p);
      total += w;
    }
  }
  const letters = 'ABCD';
  const ru = getLang() === 'ru';
  const src = picked
    .map((p, i) => {
      const se = p.sourceExcerpt!;
      return `<div class="vsrc"><h4>${letters[i]} ${ru ? 'источник' : 'дереккөзі'}</h4><blockquote lang="kk">${esc(se.text.kk)}</blockquote>${ru ? `<blockquote class="tr">${esc(se.text.ru)}</blockquote>` : ''}<p class="origin">${esc(tx(se.origin))}</p></div>`;
    })
    .join('');
  const subject = txs(topic.sectionTitle.kk, topic.sectionTitle.ru);
  const cPerson = shuffle(topic.persons.map((id) => byId.get(id)!))[0];
  const claims = shuffle([...topic.persons.map((id) => byId.get(id)!), ...persons].map(essayClaim).filter((x): x is string => !!x));
  const uniq = [...new Set(claims)].slice(0, 3);
  const qa = ru
    ? `Используя источники и собственные знания, оцените ценность представленных источников для историка, изучающего тему «${subject}».`
    : `Дереккөздер мен өз біліміңізді пайдалана отырып, «${subject}» тақырыбын зерттейтін тарихшы үшін берілген дереккөздердің құндылығын бағалаңыз.`;
  const qb = ru
    ? `Используя источники и собственные знания, объясните основные особенности темы «${subject}».`
    : `Дереккөздер мен өз біліміңізді пайдалана отырып, «${subject}» тақырыбы бойынша негізгі ерекшеліктерді түсіндіріңіз.`;
  const essay = uniq
    .map((c, i) => `<li>«${esc(c)}». ${ru ? 'Насколько вы согласны с этим мнением? Объясните свой ответ.' : 'Сіз бұл пікірмен қаншалықты келісесіз? Жауабыңызды түсіндіріңіз.'} <b>[25]</b></li>`)
    .join('');
  return `<div class="variant"><h3>${esc(topic.section)} · ${esc(subject)}</h3>
    <p class="hint">${t('variantNote')}</p>
    <h4>${ru ? 'Часть A' : 'А бөлімі'}</h4>${src}
    <ol type="a" class="vq"><li>${esc(qa)} <b>[12]</b></li><li>${esc(qb)} <b>[15]</b></li><li>${esc(cQuestion(cPerson))} <b>[18]</b></li></ol>
    <h4>${ru ? 'Часть B — выберите одно' : 'В бөлімі — біреуін таңдаңыз'}</h4><ol>${essay || ''}</ol>
    <p><button class="btn ghost" onclick="window.print()">${t('print')}</button></p></div>`;
}

export function topicOptions() {
  return `<option value="">${t('anyTopic')}</option>` + topics.filter((x) => x.persons.length >= 2).map((x) => `<option value="${x.id}">${esc(x.section)} · ${esc(tx(x.question)).slice(0, 70)}</option>`).join('');
}
void $;
