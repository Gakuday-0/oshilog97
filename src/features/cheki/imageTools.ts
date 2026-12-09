/**
 * チェキの画像の編集（回転・明るさ・コントラスト・切り抜きとその位置）、一覧用の小さい画像、共有用の画像づくり。
 * ブラウザーの canvas で行う。Chromium でだけ確かめた（iOS Safari・実機は未確認）。
 */
import type { ChekiEdit } from '../../domain/types';
import { loadImage } from '../../lib/platform';
import type { ShareLine } from '../../lib/chekiShare';

export interface Loaded {
  img: HTMLImageElement;
  w: number;
  h: number;
}

/** 画像を読み込む。SVG（仮データの絵）は大きさを持たないので 46:62 の大きさで扱う */
export async function loadForCanvas(src: string): Promise<Loaded> {
  const img = await loadImage(src);
  if (src.startsWith('data:image/svg') || !img.naturalWidth || !img.naturalHeight) return { img, w: 920, h: 1240 };
  return { img, w: img.naturalWidth, h: img.naturalHeight };
}

export function isNeutralFilter(e: Pick<ChekiEdit, 'brightness' | 'contrast'>): boolean {
  return e.brightness === 100 && e.contrast === 100;
}
export function filterCss(e: Pick<ChekiEdit, 'brightness' | 'contrast'>): string | undefined {
  return isNeutralFilter(e) ? undefined : `brightness(${e.brightness}%) contrast(${e.contrast}%)`;
}

/** canvas の filter が使えるか（iOS Safari の古い版では使えない） */
export function supportsCanvasFilter(): boolean {
  const ctx = document.createElement('canvas').getContext('2d');
  return !!ctx && typeof (ctx as unknown as { filter?: unknown }).filter === 'string';
}

export const CROP_RATIO: Record<ChekiEdit['crop'], number | null> = {
  cheki: 46 / 62,
  square: 1,
  original: null,
};

/** 回したあとの画像の大きさ（rw×rh）と、切り抜く範囲（cw×ch）・その中心の、画像の中心からのずれ（dx, dy） */
export interface CropBox {
  rw: number;
  rh: number;
  cw: number;
  ch: number;
  dx: number;
  dy: number;
}

const clamp1 = (n: number) => (Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0);

export function cropBox(w: number, h: number, edit: ChekiEdit): CropBox {
  const swap = edit.rotation === 90 || edit.rotation === 270;
  const rw = swap ? h : w;
  const rh = swap ? w : h;
  const ratio = CROP_RATIO[edit.crop] ?? rw / rh;
  let cw = rw;
  let ch = rh;
  if (rw / rh > ratio) cw = rh * ratio;
  else ch = rw / ratio;
  const dx = (clamp1(edit.cropOffset?.x ?? 0) * (rw - cw)) / 2;
  const dy = (clamp1(edit.cropOffset?.y ?? 0) * (rh - ch)) / 2;
  return { rw, rh, cw, ch, dx, dy };
}

/** 切り抜く位置を動かせる向き（はみ出す分が1px以上ある向き） */
export function pannable(box: CropBox): { x: boolean; y: boolean } {
  return { x: box.rw - box.cw >= 1, y: box.rh - box.ch >= 1 };
}

/**
 * 画面の上で動かした量（表示の px）から、新しい切り抜きの位置を出す。
 * 画像を右に動かす＝切り抜く範囲は左へ動く。displayWidth は切り抜いた画像を表示している幅。
 */
export function panOffset(box: CropBox, start: { x: number; y: number }, moved: { x: number; y: number }, displayWidth: number): { x: number; y: number } {
  const k = box.cw / Math.max(1, displayWidth); // 表示の 1px が元の画像の何 px か
  const ex = (box.rw - box.cw) / 2;
  const ey = (box.rh - box.ch) / 2;
  return {
    x: ex >= 0.5 ? clamp1(start.x - (moved.x * k) / ex) : 0,
    y: ey >= 0.5 ? clamp1(start.y - (moved.y * k) / ey) : 0,
  };
}

/** 編集を当てた canvas を作る（切り抜きは cropOffset の位置。無ければ中央） */
export function renderEdited(src: Loaded, edit: ChekiEdit, maxSide: number, applyFilter: boolean): HTMLCanvasElement {
  const { img, w, h } = src;
  const box = cropBox(w, h, edit);
  const scale = Math.min(1, maxSide / Math.max(box.cw, box.ch));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(box.cw * scale));
  out.height = Math.max(1, Math.round(box.ch * scale));
  const ctx = out.getContext('2d')!;
  const f = filterCss(edit);
  if (applyFilter && f && supportsCanvasFilter()) ctx.filter = f;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.scale(scale, scale);
  // 切り抜く範囲の中心（回したあとの向きで dx, dy）を、出力の中心に合わせる
  ctx.translate(-box.dx, -box.dy);
  ctx.rotate((edit.rotation * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return out;
}

/**
 * 編集を画像に焼き込む。
 * - できたら：焼き込んだ JPEG と、切り抜きの種類だけを覚えた edit（位置は焼き込んだので持たない）
 * - canvas の filter が使えないとき：回転と切り抜きだけ焼き込み、明るさ等は表示のときに CSS で当てる
 * - 画像を書き出せないとき：元の画像のまま、edit を表示のときに当てる
 */
export async function bakeEdit(image: string, edit: ChekiEdit): Promise<{ image: string; edit?: ChekiEdit }> {
  try {
    const src = await loadForCanvas(image);
    const canFilter = supportsCanvasFilter();
    const canvas = renderEdited(src, edit, 1200, true);
    const data = canvas.toDataURL('image/jpeg', 0.85);
    if (isNeutralFilter(edit) || canFilter) return { image: data, edit: { rotation: 0, brightness: 100, contrast: 100, crop: edit.crop } };
    return { image: data, edit: { rotation: 0, brightness: edit.brightness, contrast: edit.contrast, crop: edit.crop } };
  } catch {
    return { image, edit };
  }
}

/** 一覧用の小さい画像（幅 240px の JPEG）。作れなければ undefined（一覧は元の画像を使う） */
export async function makeThumb(image: string, width = 240): Promise<string | undefined> {
  try {
    const src = await loadForCanvas(image);
    const scale = Math.min(1, width / src.w);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(src.w * scale));
    canvas.height = Math.max(1, Math.round(src.h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(src.img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return undefined;
  }
}

/* ---------------- 共有用の画像（1080×1350） ---------------- */

const FONT = '"Hiragino Sans", "Noto Sans JP Variable", "Noto Sans JP", sans-serif';

export interface ShareCardOptions {
  image: string;
  edit?: ChekiEdit;
  layout: 'photo' | 'card';
  /** 枠の下の余白に書く一言（メンバー名など） */
  frameCaption?: string;
  /** 情報つきのときの行（上から）。共有の文と同じ公開設定で作る（lib/chekiShare） */
  lines: ShareLine[];
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const ch of [...text]) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      out.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) out.push(line);
  return out;
}

/** 共有用の画像を canvas に描く */
export async function drawShareCard(canvas: HTMLCanvasElement, o: ShareCardOptions): Promise<void> {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  try {
    await document.fonts?.load(`700 40px ${FONT}`);
  } catch {
    /* 文字の読み込みに失敗しても代わりの書体で描く */
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, W, 10);

  const src = await loadForCanvas(o.image);
  // 保存のときに焼き込めなかった編集（回転・切り抜きの位置など）も、ここで当てる
  const edited = o.edit ? renderEdited(src, o.edit, 1200, true) : null;
  const pic: CanvasImageSource = edited ?? src.img;
  const pw = edited ? edited.width : src.w;
  const ph = edited ? edited.height : src.h;

  const fw = o.layout === 'photo' ? 640 : 500;
  const fh = (fw * 86) / 54;
  const fx = (W - fw) / 2;
  const fy = o.layout === 'photo' ? (H - fh) / 2 - 10 : 90;

  // 枠（instax mini：カード 54×86、写真 46×62）
  ctx.fillStyle = '#FBFBF8';
  ctx.fillRect(fx, fy, fw, fh);
  ctx.strokeStyle = '#DADAD6';
  ctx.lineWidth = 2;
  ctx.strokeRect(fx + 1, fy + 1, fw - 2, fh - 2);
  const wx = fx + fw * 0.074;
  const wy = fy + fw * 0.111;
  const ww = fw * 0.852;
  const wh = (ww * 62) / 46;
  // 写真の窓（中央で切り抜き）
  const r = Math.max(ww / pw, wh / ph);
  const sw = ww / r;
  const sh = wh / r;
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  ctx.drawImage(pic, (pw - sw) / 2, (ph - sh) / 2, sw, sh, wx, wy, ww, wh);
  ctx.restore();
  if (o.frameCaption) {
    ctx.fillStyle = '#222222';
    ctx.font = `500 ${Math.round(fw * 0.05)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const capY = wy + wh + (fy + fh - (wy + wh)) / 2;
    ctx.fillText(o.frameCaption, fx + fw / 2, capY, fw * 0.85);
  }

  // 情報
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (o.layout === 'card') {
    let y = fy + fh + 74;
    const x = 110;
    const maxW = W - x * 2;
    for (const line of o.lines) {
      ctx.font = line.strong ? `700 40px ${FONT}` : `400 32px ${FONT}`;
      ctx.fillStyle = line.strong ? '#111111' : '#4A4A4A';
      for (const t of wrap(ctx, line.text, maxW).slice(0, 2)) {
        if (y > H - 90) break;
        ctx.fillText(t, x, y);
        y += line.strong ? 54 : 46;
      }
    }
  }
  // 題字
  ctx.fillStyle = '#111111';
  ctx.font = `800 28px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('推しLOG97', W - 60, H - 48);
}
