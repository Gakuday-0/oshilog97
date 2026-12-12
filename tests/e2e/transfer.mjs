import { chromium, webkit } from 'playwright';
import { startPreview, urlFor } from './lib.mjs';
import assert from 'node:assert/strict';
const { base, stop } = await startPreview(4181);
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 640 }, locale: 'ja-JP' });
      page.setDefaultTimeout(7000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (d) => d.accept());
      const click = (name) => page.getByRole('button', { name, exact: true }).click();
      const go = (p) => page.goto(urlFor(base, p));
      await go('/cheki/c01');
      await click('画像を編集');
      await click('画像を保存する');
      await page.getByText('画像を編集', { exact: true }).waitFor();
      await go('/mypage/settings');
      const download = page.waitForEvent('download');
      await page.getByText('画像付きで書き出す', { exact: true }).click();
      const path = await (await download).path();
      const backup = JSON.parse(await (await import('node:fs/promises')).readFile(path, 'utf8'));
      const c = backup.chekis.find((x) => x.id === 'c01');
      assert.ok(backup.files[c.imageKey]);
      await Promise.all([page.waitForEvent('load'),page.locator('input[type=file]').setInputFiles(path)]);
      await page.waitForFunction(
        (key) => JSON.parse(localStorage.getItem('oshilog97:v2:user')).chekis.find((x) => x.id === 'c01').imageKey !== key,
        c.imageKey,
      );
      await go('/activity?view=summary&p=year');
      await page.getByRole('button', { name: /^4月 .*の内訳/ }).click();
      await page.waitForURL(/ym=2026-04/);
      assert.deepEqual(errors, []);
      console.log(engine.name(), '再編集・画像付き復元・月別の内訳 OK');
    } finally {
      await browser.close();
    }
  }
} finally {
  stop();
}
