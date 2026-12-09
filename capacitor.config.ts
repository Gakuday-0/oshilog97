import type { CapacitorConfig } from '@capacitor/cli';

// ネイティブ（ios/ android/）はまだ追加していない。追加は Mac / Android Studio のある環境で
// `npx cap add ios` `npx cap add android` を実行する（docs/設計書.md「今後の課題」）。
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
