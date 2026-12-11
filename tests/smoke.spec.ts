import { expect, test, type Page } from '@playwright/test';

// Ошибки загрузки тайлов OSM/сети не считаем (в CI/офлайн их нет или они ожидаемы).
const IGNORE = /tile\.openstreetmap|ERR_|Failed to load resource|net::|openstreetmap/i;
function watchErrors(page: Page) {
  const errs: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  return errs;
}

test('главная загружается без ошибок, видны 49 личностей и маркеры', async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto('/');
  await expect(page.locator('#list .item')).toHaveCount(49);
  await expect(page.locator('.pm')).toHaveCount(49);
  await expect(page.locator('#title')).toHaveText('Тарихи карта');
  expect(errs).toEqual([]);
});

test('карточка открывается по клику и по #/p/<id>', async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto('/');
  await page.locator('#list .item', { hasText: 'Ахмет Байтұрсынұлы' }).click();
  await expect(page.locator('#card.open h2')).toHaveText('Ахмет Байтұрсынұлы');
  await expect(page.locator('#card .steps li')).not.toHaveCount(0);
  await expect(page.locator('#card .quiz')).toHaveCount(3);
  expect(page.url()).toContain('#/p/baitursynuly');
  await page.goto('/#/p/tashenev');
  await expect(page.locator('#card.open h2')).toHaveText('Жұмабек Тәшенев');
  // клик по маркеру на карте
  await page.locator('.pm').first().click({ force: true });
  await expect(page.locator('#card.open')).toBeVisible();
  // закрытие по Escape
  await page.keyboard.press('Escape');
  await expect(page.locator('#card.open')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('переключение языка и сохранение выбора', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-lang=ru]').click();
  await expect(page.locator('#hero-title')).toContainText('Интерактивная карта');
  await page.locator('#list .item').first().click();
  await expect(page.locator('#card h2')).toHaveText('Ахмет Байтурсынулы');
  await page.reload();
  await expect(page.locator('#hero-title')).toContainText('Интерактивная карта');
  await page.locator('[data-lang=kk]').click();
  await expect(page.locator('#hero-title')).toContainText('интерактивті');
});

test('поиск и фильтры: имя, класс, раздел, код цели, тема', async ({ page }) => {
  await page.goto('/');
  await page.locator('#search').fill('Кенесары');
  await expect(page.locator('#list .item')).toHaveCount(1);
  await page.locator('#search').fill('10.3.1.2'); // код цели обучения
  await expect(page.locator('#list .item')).toHaveCount(2); // Қонаев, Тәшенев
  await page.locator('#search').fill('');
  await page.locator('[data-grade="10"]').click();
  const n10 = await page.locator('#list .item').count();
  expect(n10).toBeGreaterThan(10);
  await page.locator('[data-grade="0"]').click();
  await page.locator('#f-section').selectOption('9.4В');
  await expect(page.locator('#list .item')).not.toHaveCount(0);
  await page.locator('[data-reset-filters]').click();
  await page.locator('#f-cat').selectOption('zheltoksan');
  await expect(page.locator('#list .item')).toHaveCount(2);
  // режим «по темам»
  await page.locator('[data-reset-filters]').click();
  await page.locator('[data-mode=topics]').click();
  await page.locator('[data-topic=t14]').click();
  await expect(page.locator('.topic-detail')).toContainText('Дінмұхаммед');
  await expect(page.locator('.topic-detail .plain .item')).toHaveCount(2);
  // режим «орындар»
  await page.locator('[data-mode=places]').click();
  await expect(page.locator('.place-pin').first()).toBeVisible();
  await page.locator('[data-place=almaty]').click();
  await expect(page.locator('.topic-detail .item').first()).toBeVisible();
});

test('лента времени: ползунок фильтрует личностей, ▶ запускается, событие показывает описание', async ({ page }) => {
  await page.goto('/');
  const all = await page.locator('.pm').count();
  await page.locator('#tl-range').evaluate((el: HTMLInputElement) => {
    el.value = '1900';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#tl-year')).toHaveText('1900');
  const at1900 = await page.locator('.pm').count();
  expect(at1900).toBeLessThan(all);
  await page.locator('.tick').first().click({ force: true });
  await expect(page.locator('#tl-info')).toBeVisible();
  await page.locator('#tl-all').click();
  await expect(page.locator('.pm')).toHaveCount(all);
  await page.locator('#tl-play').click();
  await page.waitForTimeout(600);
  await expect(page.locator('#tl-year')).not.toHaveText('—');
  await page.locator('#tl-play').click();
});

test('тест «Кто это?»: ответ, итог', async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto('/#/quiz');
  await page.locator('[data-qmode=who]').click();
  for (let i = 0; i < 8; i++) {
    await page.locator('[data-copt]').first().click();
    await page.locator('[data-qnext]').click();
  }
  await expect(page.locator('.big-score')).toBeVisible();
  await page.locator('[data-qmode=who]').click();
  await expect(page.locator('.q-title')).toBeVisible();
  // хронология
  await page.locator('[data-qmenu]').click();
  await page.locator('[data-qmode=chrono]').click();
  for (let i = 0; i < 4; i++) await page.locator('[data-cchrono]:not(.picked)').first().click();
  await expect(page.locator('#q-foot')).toBeVisible();
  expect(errs).toEqual([]);
});

test('страницы ВСО и авторских прав открываются', async ({ page }) => {
  await page.goto('/#/vso');
  await expect(page.locator('#view-vso h2')).toContainText('ВСО');
  await page.goto('/#/credits');
  await expect(page.locator('#view-credits h2')).toBeVisible();
});

test('границы: столицы и схема', async ({ page }) => {
  await page.goto('/');
  await page.locator('#btn-borders').click();
  await expect(page.locator('#borders-panel')).toBeVisible();
  await expect(page.locator('.capital-pin')).toHaveCount(4);
});

test('админка: добавление личности, предпросмотр', async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto('/admin.html');
  await page.locator('[data-new]').click();
  await page.locator('[data-f="name.kk"]').fill('Тест Тұлға');
  await expect(page.locator('#a-preview h2')).toHaveText('Тест Тұлға');
  await page.locator('[data-f="bio.kk"]').fill('Бір. Екі. Үш.');
  await expect(page.locator('#a-preview')).toContainText('Бір. Екі. Үш.');
  expect(errs).toEqual([]);
});

test('офлайн: после первого визита сайт открывается без сети', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null || navigator.serviceWorker?.ready.then(() => true), null, { timeout: 20000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // чтобы страница управлялась SW
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#list .item')).toHaveCount(49);
  await page.locator('#list .item').first().click();
  await expect(page.locator('#card.open h2')).toBeVisible();
  // офлайн-подложка из world-atlas появляется без сети
  await expect(page.locator('#offline-note')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.leaflet-overlay-pane path').first()).toBeAttached({ timeout: 15000 });
  await context.setOffline(false);
});

test('полировка: сравнение, QR, карточки повторения, вариант ВСО', async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto('/#/p/kashaubaev');
  await page.locator('[data-compare]').click();
  await expect(page.locator('dialog.dlg .cmp')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-qr]').click();
  await expect(page.locator('dialog.dlg .qr-img svg')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/#/quiz');
  await page.locator('[data-qmode=flash]').click();
  await page.locator('[data-fflip]').click();
  await page.locator('[data-fknow]').click();
  await expect(page.locator('.flash-card')).toBeVisible();
  await page.goto('/#/vso');
  await page.locator('#variant-topic').selectOption('t14');
  await page.locator('[data-gen-variant]').click();
  await expect(page.locator('.variant .vq li')).toHaveCount(3);
  await expect(page.locator('.variant .vsrc')).not.toHaveCount(0);
  expect(errs).toEqual([]);
});

test.describe('мобильная версия', () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test('карточка — выдвижная панель, карта остаётся видимой; список открывается кнопкой', async ({ page }) => {
    const errs = watchErrors(page);
    await page.goto('/#/p/auezov');
    const card = page.locator('#card');
    await expect(card).toHaveClass(/open/);
    await expect(page.locator('#map')).toBeVisible();
    const h = async () => (await card.boundingBox())!.height;
    const half = await h();
    await page.locator('[data-sheet-toggle]').click(); // half → full
    await expect.poll(h).toBeGreaterThan(half);
    await page.locator('[data-sheet-toggle]').click(); // full → peek
    await expect.poll(h).toBeLessThan(half);
    await page.locator('[data-close]').click();
    await expect(page.locator('#card.open')).toHaveCount(0);
    await page.locator('#list-toggle').click();
    await expect(page.locator('#sidebar')).toBeInViewport();
    await page.locator('#list .item').first().click();
    await expect(page.locator('#card.open h2')).toBeVisible();
    // горизонтального переполнения нет
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);
    expect(errs).toEqual([]);
  });
});
