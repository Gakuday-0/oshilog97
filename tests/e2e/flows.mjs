/**
 * 主な操作の流れを、本番と同じ組み立て（dist/）で通して確かめる。
 * 使い方: npm run build && node tests/e2e/flows.mjs
 */
import { chromium, startPreview, urlFor } from './lib.mjs';

const { base, stop } = await startPreview(4175);
// 日付の入力欄を日本の表示（2026/12/09）にする（LANG で決まる）
const browser = await chromium.launch({ args: ['--lang=ja-JP'], env: { ...process.env, LANG: 'ja_JP.UTF-8', LANGUAGE: 'ja' } });
const results = [];
const errors = [];

async function fresh() {
  const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: 375, height: 667 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(urlFor(base, '/'));
  await page.waitForSelector('nav[aria-label="メインメニュー"]');
  return { ctx, page, go: (p) => page.goto(urlFor(base, p)) };
}
async function step(name, fn) {
  const { ctx, page, go } = await fresh();
  try {
    await fn(page, go);
    results.push(['OK', name]);
  } catch (e) {
    results.push(['NG', name, String(e).split('\n')[0]]);
    await page.screenshot({ path: `/tmp/flow-ng-${results.length}.png` }).catch(() => {});
  } finally {
    await ctx.close();
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

await step('名鑑：検索（カタカナ）と地域の絞り込み', async (page, go) => {
  await go('/directory');
  await page.getByRole('searchbox', { name: '名鑑を検索' }).fill('ネオン');
  await page.waitForTimeout(200);
  expect(await page.getByRole('link', { name: /NEON LANTERN/ }).count() === 1, 'NEON LANTERN が出ない');
  await page.getByRole('button', { name: '検索の文字を消す' }).click();
  await page.getByRole('tab', { name: 'メンバー' }).click();
  await page.getByRole('radio', { name: '岐阜' }).click();
  await page.waitForTimeout(200);
  const text = await page.locator('main').innerText();
  expect(/4件/.test(text), `岐阜のメンバーが4件でない: ${text.slice(0, 40)}`);
  expect(page.url().includes('tab=members') && page.url().includes('pref=gifu'), '状態が URL に残らない');
});

await step('推し登録：最推しを替えると、前の最推しは「推し」になる', async (page, go) => {
  await go('/directory/members/m201');
  await page.getByRole('button', { name: '推しに登録' }).click();
  await page.getByRole('radio', { name: /^最推し/ }).click();
  await page.getByRole('button', { name: /最推しに登録済み/ }).waitFor();
  await go('/mypage/oshi');
  const text = await page.locator('main').innerText();
  const iMain = text.indexOf('宵宮 ねね');
  expect(iMain >= 0, '推し一覧に宵宮ねねがいない');
  await go('/directory/members/m101');
  await page.getByRole('button', { name: /推しに登録済み/ }).waitFor();
  expect((await page.getByRole('button', { name: /最推しに登録済み/ }).count()) === 0, '天野そらが最推しのまま');
});

await step('テーマ：ダークにすると地が黒になり、読み直しても残る', async (page, go) => {
  await go('/mypage/theme');
  await page.getByRole('radio', { name: /ダーク/ }).first().click();
  await page.waitForTimeout(200);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg === 'rgb(14, 14, 14)', `地の色が ${bg}`);
  await page.reload();
  await page.waitForTimeout(400);
  expect((await page.evaluate(() => document.documentElement.dataset.base)) === 'dark', '読み直すと戻る');
});

await step('チェキ：見本の画像 → 編集 → 情報 → 登録 → 詳細', async (page, go) => {
  await go('/cheki');
  const before = (await page.locator('a[href^="#/cheki/"]').count());
  await go('/cheki/new');
  await page.getByRole('button', { name: /見本の画像で試す/ }).click();
  await page.waitForURL(/#\/cheki\/new\/edit/);
  await page.getByRole('button', { name: /次へ/ }).click();
  await page.waitForURL(/#\/cheki\/new\/info/);
  await page.getByRole('button', { name: 'メンバーを選ぶ' }).click();
  await page.getByRole('checkbox', { name: /天野 そら/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /選んで閉じる/ }).click();
  await page.getByRole('button', { name: '登録する' }).click();
  await page.waitForURL(/#\/cheki\/(?!new)[^/]+$/);
  await page.locator('main').getByText('天野 そら').first().waitFor({ timeout: 3000 });
  await go('/cheki');
  await page.waitForTimeout(300);
  const after = await page.locator('a[href^="#/cheki/"]').count();
  expect(after > before, `アルバムが増えていない（${before}→${after}）`);
});

await step('推し活：参戦を記録 → 詳細に金額 → 一覧に出る', async (page, go) => {
  await go('/activity/records/new');
  await page.getByLabel('イベント名').fill('テスト公演');
  await page.getByLabel('チケット').fill('3000');
  await page.getByRole('button', { name: '記録する' }).click();
  await page.waitForURL(/#\/activity\/records\/(?!new)[^/]+$/);
  await page.locator('main').getByText('テスト公演').first().waitFor({ timeout: 3000 });
  expect((await page.locator('main').innerText()).includes('¥3,000'), '詳細に金額がない');
  await go('/activity');
  await page.getByText('テスト公演').first().waitFor({ timeout: 3000 });
});

await step('推し活：イベント名が空だと記録できない', async (page, go) => {
  await go('/activity/records/new');
  await page.getByRole('button', { name: '記録する' }).click();
  await page.waitForTimeout(200);
  expect(page.url().includes('/activity/records/new'), '空のまま進んだ');
  expect((await page.getByRole('alert').count()) > 0, '注意が出ない');
});

await step('支出：記録すると支出管理の一覧に出る', async (page, go) => {
  await go('/activity/expenses/new');
  await page.getByLabel('内容').fill('タオル（テスト）');
  await page.getByLabel('金額').fill('2000');
  await page.getByRole('button', { name: '記録する' }).click();
  await page.waitForURL(/#\/activity\/expenses(\?|$)/);
  await page.getByText('タオル（テスト）').waitFor({ timeout: 3000 });
});

await step('下のタブ：タブごとに最後の画面を覚え、もう一度押すと最初へ', async (page, go) => {
  await go('/directory');
  await page.getByRole('link', { name: /あおぞらメトロノーム/ }).first().click();
  await page.waitForURL(/groups\/g1/);
  const nav = page.getByRole('navigation', { name: 'メインメニュー' });
  await nav.getByRole('link', { name: 'ホーム' }).click();
  await page.waitForURL(/#\/$/);
  await nav.getByRole('link', { name: '名鑑' }).click();
  await page.waitForURL(/groups\/g1/);
  await nav.getByRole('link', { name: '名鑑' }).click();
  await page.waitForURL(/#\/directory$/);
});

await step('各種設定：すべて消す → 空になる → 見本に戻す', async (page, go) => {
  await go('/mypage/settings');
  await page.getByRole('button', { name: /記録をすべて消す/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'すべて消す' }).click();
  await page.waitForTimeout(300);
  await go('/activity');
  expect(!(await page.locator('main').innerText()).includes('冬の対バン'), '記録が残っている');
  await go('/mypage/settings');
  await page.getByRole('button', { name: /見本の記録に戻す/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '見本に戻す' }).click();
  await page.waitForTimeout(300);
  await go('/activity');
  expect((await page.locator('main').innerText()).includes('冬の対バン'), '見本が戻らない');
});

await step('公式リンク：開く前に確認が出る（仮データは example.com）', async (page, go) => {
  await go('/directory/groups/g1');
  await page.getByRole('button', { name: /公式サイト/ }).click();
  const dialog = page.getByRole('dialog', { name: '外部のサイトを開きます' });
  await dialog.waitFor();
  expect((await dialog.innerText()).includes('example.com'), 'リンク先が example.com でない');
});

await browser.close();
stop();
for (const r of results) console.log(r.join('  '));
if (errors.length) console.log('ブラウザーのエラー:', errors.slice(0, 5));
const ng = results.filter((r) => r[0] === 'NG').length;
console.log(ng || errors.length ? `FLOWS NG（${ng}件）` : `FLOWS OK（${results.length}件）`);
process.exit(ng || errors.length ? 1 : 0);
