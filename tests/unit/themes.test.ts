import { describe, expect, it } from 'vitest';
import { ACCENTS, BASES, contrast, resolveTheme } from '../../src/design/themes';

// WCAG 2.x：本文の文字は 4.5:1 以上
describe('テーマのコントラスト', () => {
  for (const mode of ['light', 'dark'] as const) {
    const b = BASES[mode];
    it(`${mode}：本文・補足の文字が地に対して 4.5:1 以上`, () => {
      expect(contrast(b.text, b.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(b.text2, b.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(b.text3, b.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(b.text3, b.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(b.danger, b.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(b.danger, b.surface)).toBeGreaterThanOrEqual(4.5);
    });
    for (const a of ACCENTS) {
      it(`${mode}・${a.label}：アクセントの文字（ink）が地に 4.5:1 以上`, () => {
        expect(contrast(a.ink[mode], b.bg)).toBeGreaterThanOrEqual(4.5);
      });
      it(`${mode}・${a.label}：塗りの上の文字（onFill）が 4.5:1 以上`, () => {
        expect(contrast(a.onFill[mode], a.fill[mode])).toBeGreaterThanOrEqual(4.5);
      });
      it(`${mode}・${a.label}：塗り（選択中の線など）が地に 1.4:1 以上で見分けられる`, () => {
        // 非文字の要素（WCAG 1.4.11 は 3:1）。黄・水色は明るい地で 3:1 に届かないため、
        // 選択中のタブは「線＋文字の太さ・色」の両方で示している（色だけに頼らない）。
        expect(contrast(a.fill[mode], b.bg)).toBeGreaterThanOrEqual(1.4);
      });
    }
  }
  it('推しカラーは最推しのメンバーカラーに合わせる', () => {
    expect(resolveTheme({ base: 'light', accent: 'oshi' }, '青').accent.id).toBe('blue');
    expect(resolveTheme({ base: 'light', accent: 'oshi' }, undefined).accent.id).toBe('mono');
  });
});
