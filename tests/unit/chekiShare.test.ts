import { describe, expect, it } from 'vitest';
import { buildSharePayload, SHARE_DEFAULT, shareFileName, type ShareFacts } from '../../src/lib/chekiShare';

const facts: ShareFacts = {
  members: [{ name: '天野 そら', group: 'あおぞらメトロノーム' }],
  dateText: '2026.12.06（日）',
  kindText: '2ショット',
  eventName: '冬の対バン',
  venueName: '金山ブリッジホール',
  priceText: '¥1,500',
  memo: 'メモ',
};

describe('チェキの共有', () => {
  it('画像から外した情報は、文にも入らない', () => {
    const p = buildSharePayload(facts, 'card', { ...SHARE_DEFAULT, members: false, date: false });
    expect(p.text).not.toContain('天野');
    expect(p.text).not.toContain('2026');
    expect(p.lines.map((l) => l.text).join()).not.toContain('天野');
  });
  it('画像だけのときは、何の情報も入れない', () => {
    const p = buildSharePayload(facts, 'photo', SHARE_DEFAULT);
    expect(p.lines).toEqual([]);
    expect(p.frameCaption).toBeUndefined();
    expect(p.text).toBe('#推しLOG97');
  });
  it('ファイル名に日付・名前を入れない（毎回ちがう短い文字）', () => {
    const a = shareFileName();
    const b = shareFileName();
    expect(a).toMatch(/^oshilog97-[a-z0-9]{8}\.png$/);
    expect(a).not.toMatch(/20\d\d/);
    expect(a).not.toBe(b);
  });
});
