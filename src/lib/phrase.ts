/**
 * 日本語の見出しを「語のまとまり」で折り返すための区切り。
 * 「あおぞらメトロ／ノーム」のように語の途中で切れるのを防ぐ。
 * 辞書は使わず、文字の種類（漢字・ひらがな・カタカナ・英数字）が変わる所を区切りにする。
 * 漢字のあとのひらがな（送りがな・助詞）、英数字のあとの漢字（「100回」）、記号は前にくっつける。
 */
type Kind = 'K' | 'H' | 'T' | 'L' | 'P' | 'S';

function kindOf(ch: string): Kind {
  const c = ch.codePointAt(0) ?? 0;
  if (ch === '々' || ch === 'ヶ' || ch === 'ヵ' || ch === '〆') return 'K';
  if (c >= 0x4e00 && c <= 0x9fff) return 'K';
  if (c >= 0x3041 && c <= 0x309f) return 'H';
  if ((c >= 0x30a0 && c <= 0x30ff) || (c >= 0xff66 && c <= 0xff9f)) return 'T';
  if (/[0-9A-Za-z０-９Ａ-Ｚａ-ｚ]/.test(ch)) return 'L';
  if (/\s/.test(ch)) return 'S';
  return 'P';
}

/** 開きかっこ（うしろとくっつける記号） */
const OPEN = /[「『（(【〈《［\[“‘]/;
/** 閉じかっこ（うしろの助詞とくっつける） */
const CLOSE = /[」』）)】〉》］\]”’]/;

export function splitPhrases(text: string): string[] {
  const chars = Array.from(text);
  const out: string[] = [];
  let cur = '';
  let prev: Kind | null = null;
  let prevCh = '';
  for (const ch of chars) {
    const k = kindOf(ch);
    let brk = false;
    if (prev !== null && cur !== '') {
      if (prev === 'S') brk = true;
      else if (OPEN.test(prevCh)) brk = false;
      else if (k === 'P' || k === 'S') brk = OPEN.test(ch);
      else if (prev === 'P') brk = !(CLOSE.test(prevCh) && k === 'H');
      else if (prev === k) brk = false;
      else if (prev === 'K' && k === 'H') brk = false;
      else if (prev === 'L' && k === 'K') brk = false;
      else if (prev === 'T' && k === 'H') brk = false;
      else brk = true;
    }
    if (brk) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
    prev = k;
    prevCh = ch;
  }
  if (cur) out.push(cur);
  return out;
}
