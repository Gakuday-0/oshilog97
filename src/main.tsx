import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/noto-sans-jp';
import './design/global.css';
import { App } from './app/App';
import { setFixedToday } from './domain/date';

// 確認用のURLの指定（本番の動きには影響しない）
//   ?now=2026-12-09   … 「今日」を固定（画面の確認・テスト用）
//   ?debugSafeArea=1  … iPhone の切り欠きとホームバーの余白を再現
const params = new URLSearchParams(window.location.search);
const now = params.get('now');
if (now && /^\d{4}-\d{2}-\d{2}$/.test(now)) setFixedToday(now);
if (params.get('debugSafeArea') === '1') document.documentElement.dataset.debugSafeArea = '1';

import { createMockRepositories } from './data/mock/mockRepositories';
async function start() {
  let catalog;
  if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY) {
    const { authLinks, cloud } = await import('./data/supabase/client');
    void authLinks().catch(() => {});
    const empty = { AGENCIES: [], GROUPS: [], MEMBERS: [], VENUES: [], FEATURES: [], NEWS: [] };
    catalog = empty;
    const cacheKey = 'oshilog97:catalog:' + import.meta.env.VITE_SUPABASE_URL;
    const valid = (o: unknown) => !!o && typeof o === 'object' && Object.keys(empty).every((k) => Array.isArray((o as Record<string, unknown>)[k]));
    try {
      const { data, error } = await cloud!.from('catalog').select('payload').abortSignal(AbortSignal.timeout(5000)).maybeSingle();
      if (error) throw error;
      if (valid(data?.payload)) catalog = data!.payload;
      try {
        localStorage.setItem(cacheKey, JSON.stringify(catalog));
      } catch {
        /* 容量が少ないときは次回再取得 */
      }
    } catch {
      try {
        const cached = JSON.parse(localStorage.getItem(cacheKey) ?? 'null');
        if (valid(cached)) catalog = cached;
      } catch {
        /* 端末の記録は開ける */
      }
    }
  }
  const repos = createMockRepositories({ catalog });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App repos={repos} />
    </StrictMode>,
  );
}
void start();
