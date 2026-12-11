import type { Person, Place, Topic } from './types';
import { byId as defaultById, esc, places as defaultPlaces, topicsByPerson as defaultTopics, yearsLabel } from './data';
import { catName, CATEGORY_COLORS, getLang, t, tx, txs } from './i18n';
import { avatarHtml, gradeLabel } from './ui';

export interface CardCtx {
  places: Record<string, Place>;
  byId: Map<string, Person>;
  topicsOf: (id: string) => Topic[];
}
export const defaultCtx: CardCtx = { places: defaultPlaces, byId: defaultById, topicsOf: (id) => defaultTopics.get(id) ?? [] };

const section = (title: string, body: string, cls = '') => (body ? `<section class="${cls}"><h3>${title}</h3>${body}</section>` : '');

function lsGet(k: string) {
  try {
    return localStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
}
export function lsSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}

export function cardHtml(p: Person, ctx: CardCtx = defaultCtx): string {
  const ru = getLang() === 'ru';
  const ruNote = ru && !p.bio.ru ? `<p class="note">${t('ruMissing')}</p>` : '';
  const topicRows = ctx.topicsOf(p.id)
    .map(
      (tp) =>
        `<li><span class="tag">${esc(tp.section)}</span> ${esc(tx(tp.question))}<small>${tp.objectives
          .map((o) => `${o.code ? `<b>${esc(o.code)}</b> ` : ''}${esc(txs(o.kk, o.ru))}`)
          .join('<br>')}</small></li>`,
    )
    .join('');
  const steps = p.path
    .map((s) => {
      const names = s.places.map((k) => (ctx.places[k] ? tx(ctx.places[k].name) : '')).filter(Boolean).join(', ');
      const text = txs(s.text, s.textRu);
      const first = (names.split(/[ ,(]/)[0] || '').toLowerCase();
      const dup = !names || (first.length > 2 && text.toLowerCase().startsWith(first));
      const approx = s.places.some((k) => ctx.places[k]?.approx);
      return `<li><button class="step-btn" data-step="${s.n}" ${s.places.length ? '' : 'disabled'} aria-label="${t('seeOnMap')}: ${s.n}"><b>${s.n}</b></button>
        <span>${s.year ? `<em class="yr">${s.year}</em>` : ''}${!dup ? `<b class="pl">${esc(names)}${approx ? ` <i>(${t('approx')})</i>` : ''}</b> — ` : ''}${esc(text)}</span></li>`;
    })
    .join('');
  const related = p.related
    .map((id) => ctx.byId.get(id))
    .filter(Boolean)
    .map((r) => `<button class="chip" data-id="${r!.id}">${avatarHtml(r!, 's')}${esc(tx(r!.name))}</button>`)
    .join('');
  const se = p.sourceExcerpt;
  const src = se
    ? `<blockquote lang="kk">${esc(se.text.kk)}</blockquote>
       ${ru && se.text.ru ? `<blockquote class="tr"><span class="tr-label">${t('translated')}:</span> ${esc(se.text.ru)}</blockquote>` : ''}
       <p class="origin">${esc(tx(se.origin))}</p><p class="q">${esc(tx(se.question))}</p>`
    : '';
  const quiz = p.quiz
    .map(
      (q, i) =>
        `<div class="quiz" data-q="${i}"><p>${i + 1}. ${esc(tx(q.q))}</p><div class="opts">${q.options
          .map((o, j) => `<button class="opt" data-q="${i}" data-o="${j}">${esc(tx(o))}</button>`)
          .join('')}</div></div>`,
    )
    .join('');
  const noteA = lsGet(`note:${p.id}:a`);
  const noteL = lsGet(`note:${p.id}:l`);
  const color = CATEGORY_COLORS[p.category] ?? '#0f766e';
  return `
    <div class="sheet-handle" role="button" tabindex="0" aria-label="${t('collapse')}" data-sheet-toggle><span></span></div>
    <div class="card-tools">
      <button class="tool" data-share title="${t('share')}" aria-label="${t('share')}">🔗 <span>${t('share')}</span></button>
      <button class="tool" data-print title="${t('print')}" aria-label="${t('print')}">🖨 <span>${t('print')}</span></button>
      <button class="tool" data-compare title="${t('compare')}" aria-label="${t('compare')}">⇄ <span>${t('compare')}</span></button>
      <button class="tool" data-qr title="${t('qr')}" aria-label="${t('qr')}">▦ <span>${t('qr')}</span></button>
      <button class="tool" data-journey aria-label="${t('journey')}" title="${t('journey')}">▶ <span>${t('journey')}</span></button>
      <button class="close" aria-label="${t('close')}" data-close>×</button>
    </div>
    <header class="card-head">
      ${avatarHtml(p, 'l')}
      <div><h2 id="card-title" tabindex="-1">${esc(tx(p.name))}</h2>
        <p class="years">${yearsLabel(p)} · ${gradeLabel(p.grade)}</p>
        <p class="role">${esc(tx(p.role))}</p>
        <p class="cat"><span class="dot" style="background:${color}"></span>${esc(catName(p.category))}</p>
        ${p.verified ? '' : `<span class="badge">${t('notVerified')}</span>`}</div>
    </header>
    ${p.portrait ? `<p class="photo-credit">${t('photo')}: ${esc(p.portrait.credit)}, ${esc(p.portrait.license)} · <a href="#/credits">${t('navCredits')}</a></p>` : ''}
    ${ruNote}
    ${section(t('curriculum'), topicRows ? `<ul class="topics">${topicRows}</ul>` : '')}
    ${section(t('bio'), tx(p.bio) ? `<p>${esc(tx(p.bio))}</p>` : '')}
    ${section(`${t('path')} <small>(${p.path.length})</small>`, `<ol class="steps">${steps}</ol>`)}
    ${section(t('works'), tx(p.works) ? `<p>${esc(tx(p.works))}</p>` : '')}
    ${section(t('contribution'), tx(p.contribution) ? `<p>${esc(tx(p.contribution))}</p>` : '')}
    ${section(
      t('twoSided'),
      `${tx(p.twoSided) ? `<p class="q">${esc(tx(p.twoSided))}</p>` : ''}
       <div class="two"><label>✔ ${getLang() === 'ru' ? 'Достижения' : 'Жетістіктері'}<textarea data-note="a" rows="3">${esc(noteA)}</textarea></label>
       <label>✖ ${getLang() === 'ru' ? 'Ограничения' : 'Шектеулері'}<textarea data-note="l" rows="3">${esc(noteL)}</textarea></label></div>`,
    )}
    ${section(t('source'), src)}
    ${section(t('vso'), tx(p.vsoQuestion) ? `<p class="q vso">${esc(tx(p.vsoQuestion))}</p><p class="hint"><a href="#/vso">${t('navVso')} →</a></p>` : '')}
    ${section(`${t('quiz')} <small class="qscore" aria-live="polite"></small>`, quiz)}
    ${section(t('related'), related ? `<div class="chips">${related}</div>` : '')}
    ${section(t('refs'), `<p class="refs">${esc(p.textbookRefs)}</p>`)}
  `;
}

