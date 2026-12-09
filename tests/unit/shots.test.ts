import { describe, expect, it } from 'vitest';
import { addTogether, breakdownIds, dropFromShots, finalShots, followsTotal, setSolo, withMembers, withTotal } from '../../src/features/activity/shots';
import type { NewRecord } from '../../src/data/repositories';

const rec = (p: Partial<NewRecord>): NewRecord => ({ date: '2026-12-09', title: 'A', groupIds: [], memberIds: [], ticketYen: 0, chekiCount: 0, chekiShots: [], chekiYen: 0, goodsYen: 0, transportYen: 0, otherYen: 0, memo: '', ...p });

describe('参戦記録のチェキの内訳', () => {
  it('推しが1人なら、はじめは全部その人。撮影した枚数を変えるとついていく', () => {
    let x = withMembers(rec({ chekiCount: 3 }), ['a']);
    expect(x.chekiShots).toEqual([{ memberIds: ['a'], count: 3 }]);
    expect(followsTotal(x)).toBe(true);
    x = withTotal(x, 5);
    expect(x.chekiShots).toEqual([{ memberIds: ['a'], count: 5 }]);
  });
  it('推しが1人でも内訳を直せる（5枚のうち3枚だけ推しと）。直したら、ついていかない', () => {
    let x = withMembers(rec({ chekiCount: 5 }), ['a']);
    x = setSolo(x, 'a', 3);
    expect(followsTotal(x)).toBe(false);
    x = withTotal(x, 6);
    expect(x.chekiShots).toEqual([{ memberIds: ['a'], count: 3 }]);
    expect(x.chekiCount).toBe(6);
  });
  it('推し以外の人の行も保存する（対バンでほかのアイドルとも撮った）', () => {
    let x = withMembers(rec({ chekiCount: 2 }), ['a']);
    x = setSolo(x, 'a', 1);
    x = setSolo(x, 'z', 1);
    expect(finalShots(x)).toEqual([{ memberIds: ['a'], count: 1 }, { memberIds: ['z'], count: 1 }]);
    expect(breakdownIds(x)).toEqual(['a', 'z']);
    x = addTogether(x, breakdownIds(x));
    expect(x.chekiShots.at(-1)).toEqual({ memberIds: ['a', 'z'], count: 1 });
    expect(x.chekiCount).toBe(3);
  });
  it('推しを外しても、手で入れた内訳は消えない。自動で入れた分は付けかえる', () => {
    const manual = setSolo(withMembers(rec({ chekiCount: 4 }), ['a', 'b']), 'b', 2);
    expect(withMembers(manual, ['a']).chekiShots).toEqual([{ memberIds: ['b'], count: 2 }]);
    const auto = withMembers(rec({ chekiCount: 4 }), ['a']);
    expect(withMembers(auto, ['b']).chekiShots).toEqual([{ memberIds: ['b'], count: 4 }]);
    expect(withMembers(auto, []).chekiShots).toEqual([]);
  });
  it('グループを外したとき、その人を内訳から外す（いっしょの行は残った人の1人の行に）', () => {
    expect(dropFromShots([{ memberIds: ['a', 'z'], count: 2 }, { memberIds: ['a'], count: 1 }], new Set(['z']))).toEqual([{ memberIds: ['a'], count: 3 }]);
  });
});
