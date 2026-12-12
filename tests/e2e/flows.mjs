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
  // いまの最推しがいるので、何が変わるかの確認が出る
  const confirm = page.getByRole('dialog');
  await confirm.getByText(/天野 そら/).first().waitFor();
  await confirm.getByRole('button', { name: '最推しにする' }).click();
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

await step('チェキの枚数：2人で写った1枚は実物1枚、メンバーごとの延べにはそれぞれ1枚（残りは「メンバー未設定」）', async (page, go) => {
  await go('/activity/records/r19');
  const list = page.getByRole('list', { name: 'メンバーごとの枚数' });
  await list.waitFor();
  const before = await list.innerText();
  // 見本：そら1人で2枚・るか1人で1枚・2人で1枚・未設定1枚（撮影した枚数5）
  expect(/天野 そら\s*3\s*枚/.test(before) && /結城 るか\s*2\s*枚/.test(before), `延べの枚数が出ない: ${before}`);
  expect(/いっしょに[^\n]*\s*1\s*枚/.test(before) && /メンバー未設定\s*1\s*枚/.test(before), `いっしょの行・未設定が出ない: ${before}`);
  await go('/activity/records/r19/edit');
  const input = page.getByRole('textbox', { name: '結城 るかが1人で写った枚数' });
  await input.fill('0');
  await input.blur();
  await page.getByText(/内訳の合計\s*3\s*枚／撮影した枚数\s*5\s*枚/).waitFor();
  // いっしょに写った行を足しても、撮影した枚数（実物）は1枚しか増えない（ここでは5枚の内に収まる）
  await page.getByRole('button', { name: 'いっしょに写ったチェキを足す' }).click();
  await page.getByText(/内訳の合計\s*4\s*枚／撮影した枚数\s*5\s*枚/).waitFor();
  await page.getByRole('button', { name: '保存する' }).click();
  await page.waitForURL(/#\/activity\/records\/r19$/);
  const after = await page.getByRole('list', { name: 'メンバーごとの枚数' }).innerText();
  expect(/天野 そら\s*4\s*枚/.test(after) && /結城 るか\s*2\s*枚/.test(after), `延べが合わない: ${after}`);
  expect(/いっしょに[^\n]*\s*2\s*枚/.test(after) && /メンバー未設定\s*1\s*枚/.test(after), `いっしょの行・未設定が合わない: ${after}`);
  const stat = await page.getByText(/撮影したチェキ/).first().locator('..').innerText();
  expect(/5\s*枚/.test(stat), `撮影した枚数が実物の5枚でない: ${stat}`);
});

await step('入力の途中：離れる前に確認が出て、戻ると続きから入力できる', async (page, go) => {
  await go('/activity');
  await page.getByRole('link', { name: /参戦を記録/ }).first().click();
  await page.waitForURL(/records\/new/);
  await page.getByLabel('イベント名').fill('途中のテスト');
  await page.getByRole('button', { name: '戻る' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByText('入力した内容を捨てますか？').waitFor();
  await sheet.getByRole('button', { name: '入力を続ける' }).click();
  expect(page.url().includes('/activity/records/new'), '確認のあと画面が変わった');
  await page.reload();
  await page.getByLabel('イベント名').waitFor();
  expect((await page.getByLabel('イベント名').inputValue()) === '途中のテスト', '続きが戻らない');
  await page.getByRole('button', { name: '戻る' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '捨てて移動する' }).click();
  await page.waitForURL(/#\/activity(\?|$)/);
});

await step('戻る：別のタブを見たあとでも、同じタブの前の画面に戻る', async (page, go) => {
  await go('/directory');
  await page.getByRole('link', { name: /あおぞらメトロノーム/ }).first().click();
  await page.waitForURL(/groups\/g1/);
  await page.locator('main').getByRole('link', { name: /天野 そら/ }).first().click();
  await page.waitForURL(/members\/m101/);
  const nav = page.getByRole('navigation', { name: 'メインメニュー' });
  await nav.getByRole('link', { name: 'チェキ' }).click();
  await page.waitForURL(/#\/cheki/);
  await nav.getByRole('link', { name: '名鑑' }).click();
  await page.waitForURL(/members\/m101/);
  await page.getByRole('button', { name: '戻る' }).click();
  await page.waitForURL(/groups\/g1/);
});

await step('保存データが壊れていたら、見本で上書きせずに知らせる', async (page, go) => {
  await page.evaluate(() => localStorage.setItem('oshilog97:v2:user', '{壊れたデータ'));
  await page.reload();
  await go('/mypage');
  await page.getByText('前の記録を読み込めませんでした').waitFor();
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('oshilog97:backup:')));
  expect(keys.length === 1, '元のデータが保管されていない');
  expect((await page.evaluate((k) => localStorage.getItem(k), keys[0])) === '{壊れたデータ', '保管した中身が違う');
});

await step('共有：画像から外した情報は、一緒に送る文にも入らない', async (page, go) => {
  await go('/cheki/c01/share');
  const text = page.locator('section').filter({ has: page.getByRole('heading', { name: '一緒に送る文' }) });
  await page.getByRole('heading', { name: '一緒に送る文' }).waitFor();
  const before = await text.first().innerText();
  expect(before.includes('天野'), `はじめはメンバー名が入るはず: ${before}`);
  await page.getByRole('switch', { name: 'メンバー名' }).click();
  await page.waitForTimeout(200);
  const after = await text.first().innerText();
  expect(!after.includes('天野'), `外したメンバー名が文に残る: ${after}`);
});

await step('チェキ：登録のあと「続けて追加」、詳細の「戻る」はアルバムへ', async (page, go) => {
  await go('/cheki');
  await go('/cheki/new');
  await page.getByRole('button', { name: /見本の画像で試す/ }).click();
  await page.waitForURL(/#\/cheki\/new\/edit/);
  await page.getByRole('button', { name: /次へ/ }).click();
  await page.waitForURL(/#\/cheki\/new\/info/);
  await page.getByRole('button', { name: '登録する' }).click();
  await page.waitForURL(/#\/cheki\/(?!new)[^/?]+/);
  await page.getByText('チェキを登録しました').waitFor();
  await page.getByRole('button', { name: /続けて追加する/ }).or(page.getByRole('link', { name: /続けて追加する/ })).waitFor({state:'visible',timeout:5000});
  await page.getByRole('button', { name: '戻る' }).click();
  await page.waitForURL(/#\/cheki(\?|$)/);
});

await step('チェキを参戦記録につなぐとき、記録のチェキ代に足すかを選べる（足すと記録の金額が増える）', async (page, go) => {
  await go('/activity/records/r19');
  await page.getByText('¥7,500').first().waitFor();
  await page.getByRole('link', { name: /この日のチェキをアルバムに追加/ }).click();
  await page.getByRole('button', { name: /見本の画像で試す/ }).click();
  await page.waitForURL(/#\/cheki\/new\/edit/);
  await page.getByRole('button', { name: /次へ/ }).click();
  await page.waitForURL(/#\/cheki\/new\/info/);
  await page.getByText('参戦記録とつながっています').waitFor();
  await page.getByRole('button', { name: /詳しい情報/ }).click();
  await page.getByLabel('金額（1枚）').fill('1500');
  const sw = page.getByRole('switch', { name: '参戦記録のチェキ代に足す' });
  await sw.waitFor();
  // 記録のチェキ代が0円でないので、はじめは「足さない」
  expect((await sw.getAttribute('aria-checked')) === 'false', 'はじめから足す設定になっている');
  await sw.click();
  await page.getByText(/¥7,500 に ¥1,500 を足して ¥9,000/).waitFor();
  await page.getByRole('button', { name: '登録する' }).click();
  await page.waitForURL(/#\/cheki\/(?!new)[^/?]+/);
  await go('/activity/records/r19');
  await page.getByText('¥9,000').first().waitFor();
});

await step('戻る：ほかのタブから開いた画面の「戻る」は来たタブへ。名鑑タブの前の画面は消えない', async (page, go) => {
  await go('/directory');
  await page.getByRole('link', { name: /あおぞらメトロノーム/ }).first().click();
  await page.waitForURL(/groups\/g1/);
  const nav = page.getByRole('navigation', { name: 'メインメニュー' });
  await nav.getByRole('link', { name: 'ホーム' }).click();
  await page.waitForURL(/#\/(\?|$)/);
  await page.locator('main').getByRole('link', { name: /天野 そら/ }).first().click();
  await page.waitForURL(/members\/m101/);
  await page.getByRole('button', { name: '戻る' }).click();
  await page.waitForURL(/#\/(\?|$)/);
  await nav.getByRole('link', { name: '名鑑' }).click();
  await page.waitForURL(/groups\/g1/, { timeout: 5000 });
});

await step('同じ参戦記録に2枚目のチェキをつなぐと、入りきらない分は「足す」が既定（2枚目の金額が消えない）', async (page, go) => {
  // r19 のチェキ代 ¥7,500 のうち、ほかのチェキに入っていないのは ¥4,000
  const addOne = async (expectAdd) => {
    await go('/activity/records/r19');
    await page.getByRole('link', { name: /この日のチェキをアルバムに追加/ }).click();
    await page.getByRole('button', { name: /見本の画像で試す/ }).click();
    await page.waitForURL(/#\/cheki\/new\/edit/);
    await page.getByRole('button', { name: /次へ/ }).click();
    await page.waitForURL(/#\/cheki\/new\/info/);
    await page.getByText('参戦記録とつながっています').waitFor();
    await page.getByRole('button', { name: /詳しい情報/ }).click();
    await page.getByLabel('金額（1枚）').fill('3000');
    const sw = page.getByRole('switch', { name: '参戦記録のチェキ代に足す' });
    await sw.waitFor();
    expect((await sw.getAttribute('aria-checked')) === String(expectAdd), `はじめの「足す」が ${expectAdd} でない`);
    await page.getByRole('button', { name: '登録する' }).click();
    await page.waitForURL(/#\/cheki\/(?!new)[^/?]+/);
  };
  // 1枚目：¥4,000 の空きに入る → 足さない
  await addOne(false);
  // 2枚目：空きは ¥1,000 → 足すのが既定（足して ¥10,500）
  await addOne(true);
  await go('/activity/records/r19');
  await page.getByText('¥10,500').first().waitFor();
});

await step('参戦記録：推しが1人でも内訳を直せて、推し以外のメンバーとも撮った枚数を入れられる', async (page, go) => {
  await go('/activity/records/r07/edit');
  const sora = page.getByLabel('天野 そらが1人で写った枚数', { exact: true });
  await sora.waitFor();
  expect((await sora.inputValue()) === '3', '推しが1人なのに、はじめが全部その人になっていない');
  // 3枚のうち2枚だけ推しと
  await page.getByRole('button', { name: '天野 そらが1人で写った枚数を1つ減らす' }).click();
  expect((await sora.inputValue()) === '2', '内訳を直せない');
  // 推し以外の人（同じ日の出演グループのメンバー）とも1枚
  await page.getByRole('button', { name: '推し以外のメンバーとも撮った' }).click();
  await page.getByRole('group', { name: /内訳に足すメンバー/ }).getByRole('button', { name: '春日井りこ' }).click();
  await page.getByRole('button', { name: '春日井 りこが1人で写った枚数を1つ増やす' }).click();
  expect((await page.getByText(/内訳の合計/).textContent()).includes('3'), '内訳の合計が3枚でない');
  await page.getByRole('button', { name: '保存する' }).click();
  await page.waitForURL(/#\/activity\/records\/r07$/);
  const counts = page.getByRole('list', { name: 'メンバーごとの枚数' });
  await counts.getByRole('link', { name: '春日井 りこ' }).waitFor();
});

await step('アルバム：押しやすい「追加」の入口がある（44px 以上）', async (page, go) => {
  await go('/cheki');
  const add = page.locator('main').getByRole('link', { name: '追加' });
  await add.waitFor();
  const box = await add.boundingBox();
  expect(box && box.height >= 44 && box.width >= 44, `小さい: ${JSON.stringify(box)}`);
  await add.click();
  await page.waitForURL(/#\/cheki\/new/);
});

await step('新しい版のアプリのデータ：保存は成功したふりをせず、理由を知らせる', async (page, go) => {
  await page.evaluate(() => localStorage.setItem('oshilog97:v2:user', JSON.stringify({ schema: 99, records: [] })));
  await page.reload();
  await go('/activity/records/new');
  await page.getByLabel('イベント名').fill('保存できないはず');
  await page.getByRole('button', { name: '記録する' }).click();
  await page.getByText(/新しい版のアプリで保存されたため/).first().waitFor();
  expect(page.url().includes('/activity/records/new'), '保存できたように画面が移った');
  const raw = await page.evaluate(() => localStorage.getItem('oshilog97:v2:user'));
  expect(JSON.parse(raw).schema === 99, '新しい版のデータが上書きされた');
});

await step('共有：保存する画像のファイル名に日付を入れない', async (page, go) => {
  await go('/cheki/c01/share');
  const btn = page.getByRole('button', { name: '画像を保存' });
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.includes('画像を保存'));
    return b && !b.disabled;
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  const name = dl.suggestedFilename();
  expect(/^oshilog97-[a-z0-9]{8}\.png$/.test(name) && !/20\d\d/.test(name), `ファイル名: ${name}`);
});

await step('シートの中のボタンも 44px 以上（絞り込み・リンクの確認）', async (page, go) => {
  const small = async () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role="dialog"] button, [role="dialog"] a[href], [role="dialog"] [role="radio"], [role="dialog"] select')]
        .map((el) => ({ el, r: (el.closest('label') ?? el).getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.height < 44 || r.width < 44))
        .map(({ el, r }) => `${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 12)} ${Math.round(r.width)}×${Math.round(r.height)}`),
    );
  await go('/cheki');
  await page.getByRole('button', { name: '絞り込み' }).click();
  await page.getByRole('dialog').waitFor();
  const a = await small();
  expect(a.length === 0, `アルバムの絞り込み：${a.join(' / ')}`);
  await go('/directory/groups/g1');
  await page.getByRole('button', { name: /公式サイト|X|YouTube|TikTok|Instagram/ }).first().click();
  await page.getByRole('dialog').waitFor();
  const b = await small();
  expect(b.length === 0, `リンクの確認：${b.join(' / ')}`);
});

await step('チェキの追加の途中でアプリを閉じても、開き直すと続きから（画像も残る）', async (page, go) => {
  await go('/cheki/new');
  await page.getByRole('button', { name: /見本の画像で試す/ }).click();
  await page.waitForURL(/#\/cheki\/new\/edit/);
  await page.getByRole('button', { name: /次へ/ }).click();
  await page.waitForURL(/#\/cheki\/new\/info/);
  await page.getByLabel('撮った日').waitFor();
  await page.waitForTimeout(300); // 画像を保管庫に入れ終えるのを待つ
  // 別のページ（アプリを閉じて開き直したのと同じ。sessionStorage は引き継がれない）
  const again = await page.context().newPage();
  await again.goto(urlFor(base, '/cheki/new/info'));
  await again.getByLabel('撮った日').waitFor({ timeout: 8000 });
  expect((await again.getByText('登録する画像がありません').count()) === 0, '画像が消えた');
  await again.close();
});

await step('名鑑：「東海すべて」を選ぶと URL に残り、読み直しても変わらない', async (page, go) => {
  await page.evaluate(() => {
    const k = 'oshilog97:v2:user';
    const d = JSON.parse(localStorage.getItem(k) || '{}');
    if (d.settings) d.settings.defaultPrefectureId = 'gifu';
    localStorage.setItem(k, JSON.stringify(d));
  });
  await go('/directory');
  await page.reload();
  await page.getByRole('radio', { name: '東海すべて' }).click();
  await page.waitForTimeout(200);
  expect(page.url().includes('pref=all'), `URL に pref=all がない: ${page.url()}`);
  await page.reload();
  await page.waitForTimeout(300);
  expect((await page.getByRole('radio', { name: '東海すべて' }).getAttribute('aria-checked')) === 'true', '読み直すと初期の地域に戻る');
});

await browser.close();
stop();
for (const r of results) console.log(r.join('  '));
if (errors.length) console.log('ブラウザーのエラー:', errors.slice(0, 5));
const ng = results.filter((r) => r[0] === 'NG').length;
console.log(ng || errors.length ? `FLOWS NG（${ng}件）` : `FLOWS OK（${results.length}件）`);
process.exit(ng || errors.length ? 1 : 0);
