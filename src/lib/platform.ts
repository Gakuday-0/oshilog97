/**
 * 端末の機能（共有・外部リンク・画像の取り込み）の入口。
 * いまはブラウザーの機能だけで動かしている。ネイティブ（Capacitor のプラグイン）は未実装。
 *   - 外部リンク：@capacitor/browser（未導入）
 *   - 共有：@capacitor/share（未導入）→ いまは Web Share API、なければリンクのコピー
 *   - カメラ：@capacitor/camera（未導入）→ いまは <input type="file" capture>
 *   - 画像の保存：@capacitor/filesystem（未導入）→ いまはダウンロード
 */
import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => Capacitor.isNativePlatform();
export const platformName = (): string => Capacitor.getPlatform(); // 'web' | 'ios' | 'android'

export function openExternal(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'unsupported';

export async function shareContent(data: { title: string; text?: string; url?: string; file?: File }): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const payload: ShareData = { title: data.title, text: data.text, url: data.url };
  if (data.file && nav.canShare?.({ files: [data.file] })) payload.files = [data.file];
  if (typeof nav.share === 'function') {
    try {
      await nav.share(payload);
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  const text = [data.title, data.text, data.url].filter(Boolean).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'unsupported';
  }
}

/** 画像をファイルとして保存（ブラウザーではダウンロード） */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** ファイル → data URL（長い辺を maxSide に縮める・JPEG） */
export async function fileToDataUrl(file: File, maxSide = 1200): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像を読み込めませんでした'));
    img.src = src;
  });
}
