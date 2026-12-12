import type { CapacitorConfig } from '@capacitor/cli';

// ビルド後に npm run cap:sync で両方のプロジェクトに反映する。
const config: CapacitorConfig = {
  appId: 'jp.gaku97.oshilog',
  appName: '推しLOG97',
  webDir: 'dist',
  ios: {
    // 画面の端まで描き、余白は CSS の env(safe-area-inset-*) で取る
    contentInset: 'never',
  },
  plugins: {
    SystemBars: {
      // Android 15 以降の端までの表示でも、--safe-area-inset-* を CSS に渡す
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
