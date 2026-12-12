import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => Capacitor.isNativePlatform();
export const platformName = (): string => Capacitor.getPlatform(); // 'web' | 'ios' | 'android'

export function openExternal(url: string): void {
  if (!/^https?:\/\//i.test(url)) return;
  if (isNative()) {
    void import('@capacitor/browser').then(({ Browser }) => Browser.open({ url }));
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'unsupported';

export async function shareContent(data: { title: string; text?: string; url?: string; file?: File }): Promise<ShareResult> {
  if (isNative()) {
    const { Share } = await import('@capacitor/share');
    const cached = data.file ? await cacheFile(data.file) : undefined;
    const files = cached ? [cached.uri] : undefined;
    try {
      await Share.share({ files, title: data.title, text: data.text, url: data.url });
      return 'shared';
    } catch {
      return 'cancelled';
    } finally {
      if (cached) setTimeout(cached.remove, 60000);
    }
  }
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

async function cacheFile(file: File) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]!);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const options = { path: 'oshi-share/' + crypto.randomUUID() + '-' + file.name, directory: Directory.Cache };
  const { uri } = await Filesystem.writeFile({ ...options, data, recursive: true });
  return { uri, remove: () => Filesystem.deleteFile(options).catch(() => {}) };
}
export async function savePhoto(url: string, name: string) {
  if (!isNative()) return downloadDataUrl(url, name);
  const { Media } = await import('@capacitor-community/media');
  let albumIdentifier;
  if (platformName() === 'android') {
    const album = async () => (await Media.getAlbums()).albums.find((a) => a.name === '推しLOG97');
    if (!(await album())) await Media.createAlbum({ name: '推しLOG97' });
    albumIdentifier = (await album())?.identifier;
    if (!albumIdentifier) throw Error();
  }
  const cached = await cacheFile(new File([await (await fetch(url)).blob()], name));
  try {
    await Media.savePhoto({ path: cached.uri, albumIdentifier, fileName: name.split('.')[0] });
  } finally {
    await cached.remove();
  }
}
export async function saveText(text: string, name: string, type = 'application/json') {
  const file = new File([text], name, { type });
  if (isNative()) {
    if ((await shareContent({ title: name, file })) !== 'shared') throw Error();
  } else {
    const url = URL.createObjectURL(file);
    downloadDataUrl(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
