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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
