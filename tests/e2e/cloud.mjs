// ダミーの認証・保管庫で通信をすべて代替し、本物の認証情報も購入も使わない。
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
const url = 'http://localhost:4184';
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', 'localhost', '--port', '4184', '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: 'https://mock.invalid', VITE_SUPABASE_ANON_KEY: 'fixture' },
});
const browser = await chromium.launch();
try {
  for (let i = 0; i < 60; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await wait(200);
  }
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  let version,
    backup,
    removed = false;
  const user = {
    id: '168c3e12-f358-405d-bc74-7dc9f2c01c98',
    email: 'test@example.invalid',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: {},
  };
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin === url) return route.continue();
    if (u.host !== 'mock.invalid') return route.abort();
    const path = u.pathname;
    let json = {};
    if (path.endsWith('/catalog')) json = [];
    else if (path.endsWith('/verify')) json = { access_token: 'sample', refresh_token: 'sample', token_type: 'bearer', expires_in: 3600, user };
    else if (path.endsWith('/user')) json = user;
    else if (path.endsWith('/sync_heads')) {
      if (req.method() === 'GET') json = version ? [{ version, saved_at: new Date().toISOString() }] : [];
      else {
        version = req.postDataJSON().version;
        json = { version };
      }
    } else if (path.includes('/storage/v1/object/')) {
      if (req.method() === 'POST') {
        backup = req.postDataBuffer();
        json = { Key: 'sample' };
      } else if (req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: backup });
    } else if (path.endsWith('/listing_requests')) removed = req.postDataJSON().permission;
    return route.fulfill({ json });
  });
  await page.goto(url + '/#/mypage/account');
  await page.getByLabel('メールアドレス').fill(user.email);
  await page.getByText('確認コードを送る', { exact: true }).click();
  await page.getByLabel('メールに届いたコード').fill('123456');
  await page.getByText('登録・ログイン', { exact: true }).click();
  const save = page.getByText('端末からクラウドに保存');
  await save.click();
  await page.getByText('クラウドに保存しました').waitFor();
  assert.ok(version && backup?.length);
  await page.getByLabel('名鑑・ニュースの掲載申請').fill('テスト用');
  await page.getByText('掲載を申請', { exact: true }).click();
  await page.getByText('掲載申請を送りました').waitFor();
  assert.equal(removed, true);
  assert.deepEqual(errors, []);
  console.log('仮の接続先でメール認証・クラウド保存・掲載申請 OK');
} finally {
  await browser.close();
  vite.kill();
}
