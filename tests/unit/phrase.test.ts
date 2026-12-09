import { describe, expect, it } from 'vitest';
import { splitPhrases } from '../../src/lib/phrase';

describe('splitPhrases（見出しの折り返し位置）', () => {
  it.each([
    ['あおぞらメトロノーム', ['あおぞら', 'メトロノーム']],
    ['鉄塔シンフォニア', ['鉄塔', 'シンフォニア']],
    ['月曜日のプリズム', ['月曜日の', 'プリズム']],
    ['ひだまりレコード', ['ひだまり', 'レコード']],
    ['NEON LANTERN', ['NEON ', 'LANTERN']],
    ['いせのうみ。', ['いせのうみ。']],
    ['栄の定期公演が通算100回に', ['栄の', '定期公演が', '通算', '100回に']],
    ['「推しLOG97」を公開', ['「推し', 'LOG97」を', '公開']],
  ])('%s', (text, want) => {
    expect(splitPhrases(text)).toEqual(want);
  });

  it('つなげると元の文字列に戻る', () => {
    const t = '柳ヶ瀬すぴか（岐阜）12月の定期公演';
    expect(splitPhrases(t).join('')).toBe(t);
  });
});
