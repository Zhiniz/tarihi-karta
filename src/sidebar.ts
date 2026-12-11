import { byId, categoriesList, esc, objectiveCodes, placeVisits, places, sectionsList, topics, topicById, visitedPlaces, yearsLabel } from './data';
import { filteredPersons, hasActiveFilters } from './filters';
import { catName, getLang, t, tx, txs } from './i18n';
import { state } from './store';
import { $, avatarHtml, gradeLabel } from './ui';

/** Статичные элементы (рендерятся при смене языка/режима, чтобы не терять фокус в поле поиска при вводе). */
export function renderControls() {
  const box = $('#side-controls');
  const tabs = (['persons', 'topics', 'places'] as const)
    .map((m) => `<button role="tab" aria-selected="${state.mode === m}" class="tab ${state.mode === m ? 'active' : ''}" data-mode="${m}">${t(m === 'persons' ? 'modePersons' : m === 'topics' ? 'modeTopics' : 'modePlaces')}</button>`)
    .join('');
  let body = '';
  if (state.mode === 'persons') {
    const opt = (v: string, label: string, cur: string) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
    body = `
      <label class="sr-only" for="search">${t('search')}</label>
      <input id="search" type="search" autocomplete="off" placeholder="${esc(t('search'))}" value="${esc(state.query)}">
      <div class="filters" role="group" aria-label="${t('grade')}">
        ${([0, 9, 10] as const).map((g) => `<button data-grade="${g}" class="${state.grade === g ? 'active' : ''}" aria-pressed="${state.grade === g}">${g ? gradeLabel(g) : t('all')}</button>`).join('')}
      </div>
      <div class="selects">
        <label class="sr-only" for="f-section">${t('section')}</label>
        <select id="f-section" data-filter="section">${opt('', t('anySection'), state.section)}${sectionsList.map((s) => opt(s, s, state.section)).join('')}</select>
        <label class="sr-only" for="f-cat">${t('category')}</label>
        <select id="f-cat" data-filter="category">${opt('', t('anyCategory'), state.category)}${categoriesList.map((c) => opt(c, catName(c), state.category)).join('')}</select>
        <label class="sr-only" for="f-obj">${t('objective')}</label>
        <select id="f-obj" data-filter="objective">${opt('', t('anyObjective'), state.objective)}${objectiveCodes.map((c) => opt(c, c, state.objective)).join('')}</select>
      </div>
      <button class="link-btn" data-reset-filters ${hasActiveFilters() ? '' : 'hidden'}>${t('resetFilters')}</button>`;
  } else if (state.mode === 'topics') {
    body = `<p class="hint">${t('topicPick')}</p>`;
  } else {
    body = `<p class="hint">${t('placesHint')}</p>`;
  }
  box.innerHTML = `<div class="tabs" role="tablist">${tabs}</div>${body}`;
}

export function renderList() {
  const list = $('#list');
  const head = $('#list-head');
  if (state.mode === 'persons') {
    const items = filteredPersons();
    head.innerHTML = `${t('persons')} <span class="count">${items.length}</span>`;
    list.innerHTML = items.length ? items.map(personItem).join('') : `<li class="empty">${t('nothing')}</li>`;
    const rb = document.querySelector<HTMLElement>('[data-reset-filters]');
    if (rb) rb.hidden = !hasActiveFilters();
  } else if (state.mode === 'topics') renderTopics(list, head);
  else renderPlaces(list, head);
}

function personItem(p: ReturnType<typeof byId.get> & {}) {
  const sub = `${yearsLabel(p)} · ${gradeLabel(p.grade)}`;
  return `<li><button class="item ${state.selected === p.id ? 'active' : ''}" data-id="${p.id}" aria-pressed="${state.selected === p.id}">${avatarHtml(p)}<span><b>${esc(tx(p.name))}</b><small>${sub}</small></span></button></li>`;
}

function renderTopics(list: HTMLElement, head: HTMLElement) {
  const sel = state.topic ? topicById.get(state.topic) : null;
  if (sel) {
    head.innerHTML = `<button class="link-btn" data-topic-back>← ${t('topics')}</button>`;
    const ps = sel.persons.map((id) => byId.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof byId.get>>[];
    const ob = sel.objectives
      .map((o) => `<li>${o.code ? `<b class="code">${esc(o.code)}</b> ` : ''}${esc(txs(o.kk, o.ru))}</li>`)
      .join('');
    list.innerHTML = `<li class="topic-detail">
      <p class="tag">${esc(sel.section)} · ${esc(txs(sel.sectionTitle.kk, sel.sectionTitle.ru))}</p>
      <h3>${t('keyQuestion')}</h3><p class="q">${esc(tx(sel.question))}</p>
      <h3>${t('objectives')}</h3><ul class="obj">${ob}</ul>
      <h3>${t('topicPersons')} <span class="count">${ps.length}</span></h3>
      <ul class="plain">${ps.map(personItem).join('')}</ul></li>`;
    return;
  }
  head.innerHTML = `${t('topics')} <span class="count">${topics.length}</span>`;
  let last = '';
  list.innerHTML = topics
    .slice()
    .sort((a, b) => a.grade - b.grade || sectionsList.indexOf(a.section) - sectionsList.indexOf(b.section))
    .map((tp) => {
      const h = tp.section !== last ? `<li class="group">${esc(tp.section)} · ${esc(txs(tp.sectionTitle.kk, tp.sectionTitle.ru))}</li>` : '';
      last = tp.section;
      return `${h}<li><button class="topic-item" data-topic="${tp.id}"><span>${esc(tx(tp.question))}</span><small>${tp.persons.length} ${t('persons_n')}</small></button></li>`;
    })
    .join('');
}

function renderPlaces(list: HTMLElement, head: HTMLElement) {
  const sel = state.place;
  if (sel && places[sel]) {
    head.innerHTML = `<button class="link-btn" data-place-back>← ${t('places')}</button>`;
    const visits = placeVisits.get(sel) ?? [];
    list.innerHTML = `<li class="topic-detail"><h3>${esc(tx(places[sel].name))}${places[sel].approx ? ` <i>(${t('approx')})</i>` : ''}</h3>
      <p class="hint">${t('crossroads')}: ${new Set(visits.map((v) => v.person.id)).size} ${t('persons_n')}</p>
      <ul class="plain">${visits
        .slice()
        .sort((a, b) => (a.step.year ?? 0) - (b.step.year ?? 0))
        .map(
          (v) => `<li><button class="item" data-id="${v.person.id}">${avatarHtml(v.person)}<span><b>${esc(tx(v.person.name))}</b><small>${v.step.year ?? ''} ${esc(txs(v.step.text, v.step.textRu))}</small></span></button></li>`,
        )
        .join('')}</ul></li>`;
    return;
  }
  const rows = visitedPlaces
    .map((k) => ({ k, n: new Set(placeVisits.get(k)!.map((v) => v.person.id)).size }))
    .sort((a, b) => b.n - a.n || tx(places[a.k].name).localeCompare(tx(places[b.k].name), getLang()));
  head.innerHTML = `${t('places')} <span class="count">${rows.length}</span>`;
  list.innerHTML = rows
    .map((r) => `<li><button class="topic-item" data-place="${r.k}"><span>${esc(tx(places[r.k].name))}</span><small>${r.n} ${t('persons_n')}</small></button></li>`)
    .join('');
}
