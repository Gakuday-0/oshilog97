/**
 * すべての画面を3つの小さいスマホの幅で開き、次を確かめる。
 *  1. エラー（console.error / 例外）が出ない
 *  2. 画面の題が出る・「見つかりません」になっていない
 *  3. 横にはみ出さない（scrollWidth <= 幅）
 *  4. 下のタブ：出すべき画面で出て、入力の画面では出ない。タブの印が正しい
 *  5. 押せる部品（button / a / input / select）が、ほかのものに隠れていない（画面内に見えているもの）
 *  6. 押せる部品の大きさが 44px 以上（設計の決まり。押す範囲が外側の label・行なら、その大きさで見る）
 * 使い方: npm run build && node tests/e2e/routes.mjs
 */
import { chromium, routeList, startPreview, urlFor } from './lib.mjs';

const SIZES = [
  { w: 375, h: 667 },
  { w: 360, h: 640 },
  { w: 320, h: 568 },
];
// 画面の表のほかに、切り替えた状態（カレンダー・集計・メンバー別のアルバム）も確かめる
const EXTRA = [
  { url: '/activity?view=calendar&d=2026-12-06', title: '推し活（カレンダー）', tab: 'activity', hideTabBar: false },
  { url: '/activity?view=summary', title: '推し活（集計）', tab: 'activity', hideTabBar: false },
  { url: '/cheki?view=member', title: 'チェキ（メンバー別）', tab: 'cheki', hideTabBar: false },
];
const routes = [...routeList(), ...EXTRA];
const { base, stop } = await startPreview(4174);
// 日付の入力欄を日本の表示（2026/12/09）にする（LANG で決まる）
const browser = await chromium.launch({ args: ['--lang=ja-JP'], env: { ...process.env, LANG: 'ja_JP.UTF-8', LANGUAGE: 'ja' } });
const problems = [];
let checked = 0;
try {
  for (const size of SIZES) {
    const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    // 1回目の読み込みで見本データを入れる
    await page.goto(urlFor(base, '/'));
    await page.waitForSelector('nav[aria-label="メインメニュー"]');
    for (const r of routes) {
      errors.length = 0;
      await page.goto(urlFor(base, r.url));
      await page.waitForTimeout(350);
      const res = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const h1 = document.querySelector('h1')?.textContent ?? '';
        const nav = document.querySelector('nav[aria-label="メインメニュー"]');
        const current = nav?.querySelector('[aria-current="page"]')?.textContent ?? null;
        const bad = [];
        const small = [];
        for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="switch"], [role="radio"], [role="tab"]')) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          if (el.closest('.visually-hidden')) continue;
          // 見えない入力（ファイル選択など）は、包んでいる label を押す対象として調べる
          if (el.tagName === 'INPUT' && rect.width <= 2 && rect.height <= 2) {
            const label = el.closest('label');
            if (label) {
              const lr = label.getBoundingClientRect();
              if (lr.height < 44) small.push(`label「${label.textContent.trim().slice(0, 12)}」${Math.round(lr.width)}×${Math.round(lr.height)}`);
              continue;
            }
          }
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          // 画面に見えている部分だけ調べる（スクロールすれば出るものは対象外）
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          if (cx < 0 || cx > vw || cy < 0 || cy > window.innerHeight) continue;
          // 横に流す一覧の外側（はみ出して隠れているもの）は除く
          const scroller = el.closest('[class*="features"], [class*="chekiStrip"], [class*="group"], [class*="index"], [class*="strip"]');
          if (scroller) {
            const sr = scroller.getBoundingClientRect();
            if (cx < sr.left || cx > sr.right) continue;
          }
          const top = document.elementFromPoint(cx, cy);
          if (top && top !== el && !el.contains(top) && !top.contains(el)) {
            // 固定の見出し・タブの下に入っているもの（スクロールで出る）は除く
            if (top.closest('header, nav[aria-label="メインメニュー"], [class*="stickyToolbar"], [class*="safeTop"], [class*="submitBar"]')) continue;
            bad.push(`${el.tagName.toLowerCase()}「${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 16)}」→${top.tagName.toLowerCase()}`);
          }
          // 押す範囲：外側の label（スイッチ・チェックの行）があれば、その大きさ
          const hit = (el.closest('label') ?? el).getBoundingClientRect();
          if (hit.height < 44 || hit.width < 44) {
            if (el.tagName === 'A' && cs.display === 'inline') continue; // 文中のリンクは対象外（WCAG の例外）
            if (el.tagName === 'INPUT' && el.closest('[class*="stepper"]')) continue; // 数の入力欄は − ＋ と同じ高さの帯の中
            small.push(`${el.tagName.toLowerCase()}「${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 12)}」${Math.round(hit.width)}×${Math.round(hit.height)}`);
          }
        }
        return { h1, overflow: document.documentElement.scrollWidth - vw, hasNav: !!nav, current, bad, small, notFound: /見つかりません|この画面はありません|画面を表示できませんでした/.test(document.body.innerText) };
      });
      checked++;
      const where = `${size.w}×${size.h} ${r.url}`;
      const tabLabel = { home: 'ホーム', directory: '名鑑', cheki: 'チェキ', activity: '推し活', mypage: 'マイページ' }[r.tab];
      if (errors.length) problems.push(`${where}：エラー ${errors.join(' / ').slice(0, 200)}`);
      if (!res.h1) problems.push(`${where}：題がない`);
      if (res.notFound) problems.push(`${where}：見つからない表示`);
      if (res.overflow > 0) problems.push(`${where}：横に ${res.overflow}px はみ出し`);
      if (r.hideTabBar && res.hasNav) problems.push(`${where}：入力の画面なのに下のタブがある`);
      if (!r.hideTabBar && !res.hasNav) problems.push(`${where}：下のタブがない`);
      if (!r.hideTabBar && res.current !== tabLabel) problems.push(`${where}：タブの印が「${res.current}」（正しくは「${tabLabel}」）`);
      for (const b of res.bad) problems.push(`${where}：隠れて押せない ${b}`);
      for (const s of res.small) problems.push(`${where}：小さすぎる ${s}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  stop();
}
console.log(`画面 ${routes.length} × 幅 ${SIZES.length} = ${checked} 回を確認`);
if (problems.length) {
  console.log(`問題 ${problems.length} 件`);
  for (const p of problems) console.log(' - ' + p);
  process.exit(1);
}
console.log('ROUTES OK');
