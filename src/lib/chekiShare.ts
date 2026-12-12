/**
 * チェキの共有で「どの情報を出すか」を1か所で決める。
 * 共有用の画像に描く行と、共有の文（SNS に一緒に渡す文）は、同じ公開設定から作る。
 * 画像で隠した情報（メンバー名・日付・イベント名など）が、文にだけ残らないようにするため。
 */

/** 共有に入れる情報の公開設定 */
export interface ShareVisibility {
  members: boolean;
  date: boolean;
  event: boolean;
  price: boolean;
  memo: boolean;
}

/** 'card'：情報つき／'photo'：画像だけ（情報は画像にも文にも入れない） */
export type ShareLayout = 'card' | 'photo';

export const SHARE_DEFAULT: ShareVisibility = { members: true, date: true, event: true, price: false, memo: false };
const SHARE_NONE: ShareVisibility = { members: false, date: false, event: false, price: false, memo: false };

/** 共有に使うチェキの情報（表示用の文字にしたもの） */
export interface ShareFacts {
  members: { name: string; group?: string }[];
  /** 撮った日（例：2026.12.09（水）） */
  dateText: string;
  /** 種類（例：2ショット） */
  kindText: string;
  eventName: string;
  venueName?: string;
  /** 金額（例：¥1,500）。無ければ undefined */
  priceText?: string;
  memo: string;
}

export interface ShareLine {
  text: string;
  strong?: boolean;
}

export interface SharePayload {
  /** チェキの枠の下の余白に書く一言（メンバーの下の名前） */
  frameCaption?: string;
  /** 共有用の画像に描く行（上から） */
  lines: ShareLine[];
  /** 共有の文 */
  text: string;
}

export const SHARE_HASHTAG = '#推しLOG97';

/**
 * 共有する画像のファイル名。日付・メンバー名などは入れない（隠した情報がファイル名から分からないように）。
 * 毎回ちがう短い文字にする。
 */
export function shareFileName(rand: () => number = Math.random): string {
  const id = Array.from({ length: 8 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(rand() * 32)]).join('');
  return `oshilog97-${id}.png`;
}

/** 実際に使う公開設定（「画像だけ」なら何も出さない） */
export function effectiveVisibility(layout: ShareLayout, vis: ShareVisibility): ShareVisibility {
  return layout === 'photo' ? SHARE_NONE : vis;
}

function shortName(name: string): string {
  return name.trim().split(/\s+/).pop() ?? name;
}

/**
 * 公開設定から、画像の行・枠の一言・共有の文をまとめて作る。
 * 文は画像の行と同じ中身にする（画像に無いものは文にも無い）。
 */
export function buildSharePayload(facts: ShareFacts, layout: ShareLayout, vis: ShareVisibility): SharePayload {
  const v = effectiveVisibility(layout, vis);
  const lines: ShareLine[] = [];
  if (v.members && facts.members.length) {
    lines.push({ text: facts.members.map((m) => (m.group ? `${m.name}（${m.group}）` : m.name)).join('・'), strong: true });
  }
  if (v.date) lines.push({ text: facts.kindText ? `${facts.dateText}・${facts.kindText}` : facts.dateText });
  if (v.event && facts.eventName.trim()) lines.push({ text: facts.eventName.trim() });
  if (v.event && facts.venueName) lines.push({ text: facts.venueName });
  if (v.price && facts.priceText) lines.push({ text: facts.priceText });
  if (v.memo && facts.memo.trim()) lines.push({ text: facts.memo.trim() });

  const frameCaption = v.members && facts.members.length ? facts.members.map((m) => shortName(m.name)).join('・') : undefined;
  const text = [...lines.map((l) => l.text), SHARE_HASHTAG].join('\n');
  return { frameCaption, lines: layout === 'card' ? lines : [], text };
}
