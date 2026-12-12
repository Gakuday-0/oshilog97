/**
 * 提出用のスクリーンショットを docs/screenshots/ に作る。
 * - 390×844（iPhone 15 の大きさ）・2倍・Safe Area の再現つき（?debugSafeArea=1）
 * - 「今日」は 2026-12-09 に固定
 * 使い方: npm run build && node tests/e2e/screenshots.mjs
 */
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT, chromium, startPreview, urlFor } from './lib.mjs';

const OUT = path.join(ROOT, 'docs/screenshots');
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith('.png')) rmSync(path.join(OUT, f));

const { base, stop } = await startPreview(4176);
// 日付の入力欄を日本の表示（2026/12/09）にする（LANG で決まる）
const browser = await chromium.launch({ args: ['--lang=ja-JP'], env: { ...process.env, LANG: 'ja_JP.UTF-8', LANGUAGE: 'ja' } });
const shots = [];

async function shoot(name, caption, hashPath, opts = {}) {
  const { w = 390, h = 844, theme, long = false, before } = opts;
  const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(urlFor(base, '/', '&debugSafeArea=1'));
  await page.waitForSelector('nav[aria-label="メインメニュー"]');
  if (theme) {
    await page.evaluate((t) => {
      const k = 'oshilog97:v2:user';
      const s = JSON.parse(localStorage.getItem(k));
      s.settings.theme = t;
      localStorage.setItem(k, JSON.stringify(s));
    }, theme);
  }
  await page.goto(urlFor(base, hashPath, '&debugSafeArea=1'));
  await page.reload();
  await page.waitForTimeout(500);
  if (before) await before(page);
  await page.waitForTimeout(250);
  if (long) {
    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: w, height: Math.min(full, 4000) });
    await page.waitForTimeout(250);
  }
  const file = `${name}.png`;
  await page.screenshot({ path: path.join(OUT, file) });
  shots.push({ file, caption, path: hashPath, w, long });
  await ctx.close();
}

// 5つのタブ
await shoot('01_tab_home', 'ホーム', '/');
await shoot('02_tab_directory', '名鑑（グループ）', '/directory');
await shoot('03_tab_cheki', 'チェキ（アルバム）', '/cheki');
await shoot('04_tab_activity', '推し活（記録）', '/activity');
await shoot('05_tab_mypage', 'マイページ', '/mypage');
// 5つのタブ（縦に長い全体）
await shoot('06_tab_home_long', 'ホーム（全体）', '/', { long: true });
await shoot('07_tab_directory_long', '名鑑（全体）', '/directory?tab=members', { long: true });
await shoot('08_tab_cheki_long', 'チェキ（全体）', '/cheki', { long: true });
await shoot('09_tab_activity_long', '推し活（全体）', '/activity', { long: true });
await shoot('10_tab_mypage_long', 'マイページ（全体）', '/mypage', { long: true });
// ホームから
await shoot('11_news_detail', 'ニュースの詳細', '/news/n1');
await shoot('12_feature_detail', '特集の詳細', '/features/f1');
await shoot('13_birthdays', '誕生日', '/birthdays');
// 名鑑
await shoot('20_directory_members', '名鑑（メンバー）', '/directory?tab=members');
await shoot('21_group_detail', 'グループの詳細', '/directory/groups/g1');
await shoot('22_member_detail', 'メンバーの詳細', '/directory/members/m101');
await shoot('23_member_oshi_sheet', '推し登録', '/directory/members/m203', {
  before: async (p) => p.getByRole('button', { name: /登録済み|推しに登録/ }).click(),
});
await shoot('24_agency_detail', '事務所の詳細', '/directory/agencies/a1');
await shoot('25_venue_detail', 'ライブハウスの詳細', '/directory/venues/v1');
await shoot('26_link_sheet', '公式リンクを開く前の確認', '/directory/groups/g1', {
  before: async (p) => {
    await p.getByRole('button', { name: /公式サイト/ }).scrollIntoViewIfNeeded();
    await p.getByRole('button', { name: /公式サイト/ }).click();
  },
});
// チェキ
await shoot('30_cheki_by_member', 'チェキ（メンバー別）', '/cheki?view=member');
await shoot('31_cheki_add', 'チェキを追加（撮影・取り込み）', '/cheki/new');
await shoot('32_cheki_edit', '画像の編集', '/cheki/new', {
  before: async (p) => {
    await p.getByRole('button', { name: /見本の画像で試す/ }).click();
    await p.waitForURL(/new\/edit/);
  },
});
await shoot('33_cheki_info', '詳細情報の登録', '/cheki/new', {
  before: async (p) => {
    await p.getByRole('button', { name: /見本の画像で試す/ }).click();
    await p.waitForURL(/new\/edit/);
    await p.getByRole('button', { name: /次へ/ }).click();
    await p.waitForURL(/new\/info/);
  },
});
await shoot('34_cheki_detail', 'チェキの詳細', '/cheki/c01');
await shoot('35_cheki_share', '共有', '/cheki/c01/share');
// 推し活
await shoot('40_activity_summary_month', '集計（月）', '/activity?view=summary');
await shoot('41_activity_summary_year', '集計（年）', '/activity?view=summary&p=year&ym=2026-12');
await shoot('42_activity_calendar', 'カレンダー', '/activity?view=calendar&d=2026-12-06');
await shoot('43_record_detail', '参戦記録の詳細', '/activity/records/r22');
await shoot('44_record_form', '参戦を記録', '/activity/records/new');
await shoot('45_expense_list', '支出管理', '/activity/expenses');
await shoot('46_expense_form', '支出を記録', '/activity/expenses/new');
// マイページ
await shoot('50_profile', 'プロフィール', '/mypage/profile');
await shoot('51_oshi_list', '推し一覧', '/mypage/oshi');
await shoot('52_theme', 'テーマ', '/mypage/theme');
await shoot('53_notifications', '通知', '/mypage/notifications');
await shoot('54_account', 'アカウント', '/mypage/account');
await shoot('55_membership', '会員情報', '/mypage/membership');
await shoot('56_settings', '各種設定', '/mypage/settings');
await shoot('57_about', 'このアプリについて', '/mypage/about');
// テーマ
await shoot('60_theme_dark_home', 'ダーク：ホーム', '/', { theme: { base: 'dark', accent: 'mono' } });
await shoot('61_theme_dark_member', 'ダーク：メンバーの詳細', '/directory/members/m203', { theme: { base: 'dark', accent: 'mono' } });
await shoot('62_theme_oshi_home', '推しカラー（青）：ホーム', '/', { theme: { base: 'light', accent: 'oshi' } });
await shoot('63_theme_oshi_activity', '推しカラー（青）：推し活', '/activity?view=summary', { theme: { base: 'light', accent: 'oshi' } });
await shoot('64_theme_pink_dark_cheki', 'ピンク×ダーク：チェキ', '/cheki', { theme: { base: 'dark', accent: 'pink' } });
await shoot('65_theme_yellow_directory', '黄：名鑑', '/directory?tab=members', { theme: { base: 'light', accent: 'yellow' } });
// 小さい画面
await shoot('70_small_home', '320×568：ホーム', '/', { w: 320, h: 568 });
await shoot('71_small_directory', '320×568：名鑑', '/directory', { w: 320, h: 568 });
await shoot('72_small_record_form', '320×568：参戦を記録', '/activity/records/new', { w: 320, h: 568 });

// 一覧の画像（まとめて見る用）
async function sheet(name, title, files, cols) {
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:32px;background:#e9e9e6;font-family:'Noto Sans JP','IPAGothic',sans-serif}
    h1{font-size:28px;margin:0 0 24px}
    .g{display:grid;grid-template-columns:repeat(${cols},1fr);gap:28px 20px;align-items:start}
    figure{margin:0}img{width:100%;display:block;box-shadow:0 0 0 1px #0002}
    figcaption{font-size:18px;font-weight:700;margin-top:8px}
  </style><h1>${title}</h1><div class="g">${files
    .map((s) => `<figure><img src="file://${path.join(OUT, s.file)}"><figcaption>${s.caption}</figcaption></figure>`)
    .join('')}</div>`;
  const htmlPath = path.join(OUT, `_${name}.html`);
  writeFileSync(htmlPath, html);
  const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: cols * 330 + 64, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`file://${htmlPath}`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  await ctx.close();
  rmSync(htmlPath);
}
const pick = (prefixes) => shots.filter((s) => prefixes.some((p) => s.file.startsWith(p)));
await sheet('00_overview_tabs', '推しLOG97 プロトタイプ：5つのタブ（390×844・Safe Area 再現）', pick(['01', '02', '03', '04', '05']), 5);
await sheet('00_overview_details', '主な詳細画面', pick(['11', '12', '13', '21', '22', '23', '24', '25', '26', '30', '31', '32', '33', '34', '35']), 5);
await sheet('00_overview_activity_mypage', '推し活・マイページ', pick(['40', '41', '42', '43', '44', '45', '46', '50', '51', '52', '53', '54', '55', '56', '57']), 5);
await sheet('00_overview_themes', 'テーマと小さい画面', pick(['60', '61', '62', '63', '64', '65', '70', '71', '72']), 5);

await browser.close();
stop();
writeFileSync(
  path.join(OUT, 'README.md'),
  `# スクリーンショット\n\n\`node tests/e2e/screenshots.mjs\` で作り直せる（390×844・2倍・Safe Area 再現・今日＝2026-12-09）。\n\n| ファイル | 画面 | URL |\n| --- | --- | --- |\n${shots
    .map((s) => `| ${s.file} | ${s.caption} | \`#${s.path}\`${s.w !== 390 ? `（幅 ${s.w}）` : ''} |`)
    .join('\n')}\n`,
);
console.log(`SHOTS ${shots.length} 枚`);
