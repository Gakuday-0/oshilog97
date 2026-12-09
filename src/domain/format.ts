/** ¥12,300 */
export function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString('ja-JP')}`;
}
/** 12,300 */
export function num(n: number): string {
  return Math.round(n).toLocaleString('ja-JP');
}

/** かな → 五十音の行（名鑑の索引） */
const ROWS: [string, string][] = [
  ['あ', 'あいうえおぁぃぅぇぉゔ'],
  ['か', 'かきくけこがぎぐげご'],
  ['さ', 'さしすせそざじずぜぞ'],
  ['た', 'たちつてとだぢづでどっ'],
  ['な', 'なにぬねの'],
  ['は', 'はひふへほばびぶべぼぱぴぷぺぽ'],
  ['ま', 'まみむめも'],
  ['や', 'やゆよゃゅょ'],
  ['ら', 'らりるれろ'],
  ['わ', 'わをん'],
];
/** 索引に並べる行（この順） */
export const KANA_ROWS: readonly string[] = [...ROWS.map(([r]) => r), 'A–Z', '他'];
export function kanaRow(kana: string): string {
  const c = toHiragana(kana.trim().charAt(0));
  for (const [row, chars] of ROWS) if (chars.includes(c)) return row;
  if (/[a-zA-Z]/.test(c)) return 'A–Z';
  return '他';
}
export function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}
/** 検索用に揃える（ひらがな化・小文字化・空白除去） */
export function normalizeForSearch(s: string): string {
  return toHiragana(s.normalize('NFKC').toLowerCase()).replace(/[\s・･＿_\-ー〜~。、.]/g, '');
}
