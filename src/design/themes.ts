/**
 * テーマ（配色）の定義。
 *
 * - 地（背景・文字・線）は「明るい」「暗い」の2種類だけ。白黒が基調。
 * - 色は「アクセント」1色だけを差す。使う場所は決めてある（docs/デザイン方針.md）。
 * - アクセントは用途ごとに3つの値を持つ。
 *     fill   … 塗り（選択中のタブの印・推し登録済みのボタン・カレンダーの印）
 *     onFill … 塗りの上に載せる文字色
 *     ink    … 地の上に直接置く文字・細線の色（明るい地／暗い地それぞれ 4.5:1 以上）
 * - コントラストは tests/unit/themes.test.ts で検査する。
 */

export type BaseMode = 'light' | 'dark';

export type AccentId =
  | 'mono'
  | 'red'
  | 'pink'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'oshi'; // 最推しのメンバーカラーに合わせる

export interface AccentSpec {
  id: Exclude<AccentId, 'oshi'>;
  label: string;
  fill: { light: string; dark: string };
  onFill: { light: string; dark: string };
  ink: { light: string; dark: string };
}

export const ACCENTS: readonly AccentSpec[] = [
  { id: 'mono', label: '標準（黒）', fill: { light: '#111111', dark: '#F2F2F2' }, onFill: { light: '#FFFFFF', dark: '#111111' }, ink: { light: '#111111', dark: '#F2F2F2' } },
  { id: 'red', label: '赤', fill: { light: '#D0202E', dark: '#F04452' }, onFill: { light: '#FFFFFF', dark: '#111111' }, ink: { light: '#C01F2B', dark: '#FF6B76' } },
  { id: 'pink', label: 'ピンク', fill: { light: '#E0457F', dark: '#F27AA6' }, onFill: { light: '#111111', dark: '#111111' }, ink: { light: '#C02A63', dark: '#F590B5' } },
  { id: 'orange', label: 'オレンジ', fill: { light: '#EC7A1C', dark: '#F59A4A' }, onFill: { light: '#111111', dark: '#111111' }, ink: { light: '#B0510A', dark: '#F7A45E' } },
  { id: 'yellow', label: '黄', fill: { light: '#F5C400', dark: '#F7D23A' }, onFill: { light: '#111111', dark: '#111111' }, ink: { light: '#806600', dark: '#F7D23A' } },
  { id: 'green', label: '緑', fill: { light: '#1E9A55', dark: '#3CC77A' }, onFill: { light: '#111111', dark: '#111111' }, ink: { light: '#167A43', dark: '#4FD488' } },
  { id: 'aqua', label: '水色', fill: { light: '#22A6D9', dark: '#5CC6EE' }, onFill: { light: '#111111', dark: '#111111' }, ink: { light: '#0F6F96', dark: '#6FCFF2' } },
  { id: 'blue', label: '青', fill: { light: '#2A55D4', dark: '#6C8EF0' }, onFill: { light: '#FFFFFF', dark: '#111111' }, ink: { light: '#2A55D4', dark: '#8EA9F5' } },
  { id: 'purple', label: '紫', fill: { light: '#7A45C4', dark: '#A883E6' }, onFill: { light: '#FFFFFF', dark: '#111111' }, ink: { light: '#6E3BB8', dark: '#B697EB' } },
];

export interface BaseSpec {
  bg: string;
  surface: string;
  text: string;
  text2: string;
  text3: string;
  line: string;
  rule: string;
  /** 注意・エラー・消す操作の文字色（地の上で 4.5:1 以上） */
  danger: string;
  statusBar: 'light' | 'dark';
}

export const BASES: Record<BaseMode, BaseSpec> = {
  light: {
    bg: '#FFFFFF',
    surface: '#F4F4F2',
    text: '#111111',
    text2: '#4A4A4A',
    text3: '#6E6E6E',
    line: '#E2E2E0',
    rule: '#111111',
    danger: '#C01F2B',
    statusBar: 'dark',
  },
  dark: {
    bg: '#0E0E0E',
    surface: '#1A1A1A',
    text: '#F2F2F2',
    text2: '#BDBDBD',
    text3: '#9A9A9A',
    line: '#2C2C2C',
    rule: '#F2F2F2',
    danger: '#FF6B76',
    statusBar: 'light',
  },
};

export interface ThemeSetting {
  base: BaseMode;
  accent: AccentId;
}

export const DEFAULT_THEME: ThemeSetting = { base: 'light', accent: 'mono' };

/** マイページの「テーマ」画面で上に並べるおすすめの組み合わせ */
export const THEME_PRESETS: readonly { id: string; label: string; setting: ThemeSetting }[] = [
  { id: 'standard', label: '標準', setting: { base: 'light', accent: 'mono' } },
  { id: 'dark', label: 'ダーク', setting: { base: 'dark', accent: 'mono' } },
  { id: 'oshi', label: '推しカラー', setting: { base: 'light', accent: 'oshi' } },
];

export function findAccent(id: Exclude<AccentId, 'oshi'>): AccentSpec {
  return ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]!;
}

/** メンバーカラーの名前（データ側）→ アクセントの id */
export function accentFromColorName(name: string | undefined): Exclude<AccentId, 'oshi'> {
  const map: Record<string, Exclude<AccentId, 'oshi'>> = {
    赤: 'red',
    ピンク: 'pink',
    オレンジ: 'orange',
    黄: 'yellow',
    緑: 'green',
    水色: 'aqua',
    青: 'blue',
    紫: 'purple',
  };
  return (name && map[name]) || 'mono';
}

export interface ResolvedTheme {
  base: BaseMode;
  accent: AccentSpec;
  vars: Record<string, string>;
}

export function resolveTheme(setting: ThemeSetting, oshiColorName?: string): ResolvedTheme {
  const base = BASES[setting.base];
  const accentId = setting.accent === 'oshi' ? accentFromColorName(oshiColorName) : setting.accent;
  const accent = findAccent(accentId);
  const m = setting.base;
  return {
    base: setting.base,
    accent,
    vars: {
      '--c-bg': base.bg,
      '--c-surface': base.surface,
      '--c-text': base.text,
      '--c-text-2': base.text2,
      '--c-text-3': base.text3,
      '--c-line': base.line,
      '--c-rule': base.rule,
      '--c-danger': base.danger,
      '--c-accent': accent.fill[m],
      '--c-on-accent': accent.onFill[m],
      '--c-accent-ink': accent.ink[m],
    },
  };
}

/* ---- コントラスト計算（WCAG 2.x） ---- */
function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
export function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** メンバーカラーの見本色の上に載せる文字色（白か黒の読みやすい方） */
export function readableOn(hex: string): '#111111' | '#FFFFFF' {
  return contrast(hex, '#111111') >= contrast(hex, '#FFFFFF') ? '#111111' : '#FFFFFF';
}
