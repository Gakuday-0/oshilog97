// e2e と スクリーンショットの共通部分（Playwright は環境に入っているものを使う）
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const { chromium } = createRequire(import.meta.url)('playwright');
export const NOW = '2026-12-09';

/** src/app/routes.tsx の表から、確かめる URL の一覧を作る（:id は sample を使う） */
export function routeList() {
  const src = readFileSync(path.join(ROOT, 'src/app/routes.tsx'), 'utf8');
  const out = [];
  const re = /\{ path: '([^']+)', title: '([^']+)', tab: '(\w+)'[^}]*\}/g;
  for (const m of src.matchAll(re)) {
    const [, p, title, tab] = m;
    const sample = /sample: '([^']+)'/.exec(m[0])?.[1];
    const url = sample ?? p;
    if (url.includes(':')) throw new Error(`sample がない: ${p}`);
    out.push({ path: p, url, title, tab, hideTabBar: /hideTabBar: true/.test(m[0]) });
  }
  return out;
}

/** dist/ を vite preview で配る（なければ npm run build を先に） */
export async function startPreview(port = 4173) {
  // vite 本体を直接起動し、終わったら確実に止める（npx 経由だと子のプロセスが残る）
  const vite = path.join(ROOT, 'node_modules/vite/bin/vite.js');
  const proc = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort', '--bypass-lock'], { cwd: ROOT, stdio: 'ignore' });
  const stop = () => proc.kill('SIGTERM');
  process.on('exit', stop);
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/`);
      if (r.ok) return { base: `http://localhost:${port}`, stop };
    } catch {}
    await sleep(250);
  }
  stop();
  throw new Error('preview が起動しない');
}

export function urlFor(base, hashPath, extra = '') {
  return `${base}/?now=${NOW}${extra}#${hashPath}`;
}
