import { describe, expect, it, vi } from 'vitest';
import { DirectoryCache, FRESH_MS } from '../../src/data/directoryCache';
import type { Repositories } from '../../src/data/repositories';
import type { Group } from '../../src/domain/types';

const g = (id: string, name = id) => ({ id, name }) as unknown as Group;
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(getMany: () => Promise<unknown>) {
  let now = 1_000_000;
  let calls = 0;
  const repos = {
    directory: {
      getMany: async () => {
        calls += 1;
        return getMany();
      },
    },
  } as unknown as Repositories;
  const cache = new DirectoryCache(repos, () => now);
  return { cache, calls: () => calls, advance: (ms: number) => (now += ms) };
}

describe('名鑑の共有キャッシュ', () => {
  it('引けなかったら、しばらくは引き直さない（描き直しのたびに通信しない）', async () => {
    const t = setup(() => Promise.reject(new Error('通信できない')));
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.calls()).toBe(1);
    expect(t.cache.hasFailed('groups', 'g1')).toBe(true);
    for (let i = 0; i < 5; i++) t.cache.get('groups', 'g1');
    await flush();
    expect(t.calls()).toBe(1);
    t.advance(2500);
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.calls()).toBe(2);
    // 失敗が続くと待つ時間が延びる（2秒 → 4秒）
    t.advance(2500);
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.calls()).toBe(2);
  });
  it('引いた中身は時間がたつと、表示はそのままで引き直す', async () => {
    let name = '前の名前';
    const t = setup(() => Promise.resolve({ groups: [g('g1', name)], members: [], venues: [], agencies: [] }));
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.cache.get('groups', 'g1')?.name).toBe('前の名前');
    expect(t.calls()).toBe(1);
    name = '新しい名前';
    t.advance(FRESH_MS + 1);
    expect(t.cache.get('groups', 'g1')?.name).toBe('前の名前'); // 引き直しの間も前の中身
    await flush();
    expect(t.cache.get('groups', 'g1')?.name).toBe('新しい名前');
    expect(t.calls()).toBe(2);
  });
  it('無かった ID は覚えて、すぐには引き直さない。消えたものは捨てる', async () => {
    let list = [g('g1')];
    const t = setup(() => Promise.resolve({ groups: list, members: [], venues: [], agencies: [] }));
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.cache.get('groups', 'g1')).toBeTruthy();
    list = [];
    t.advance(FRESH_MS + 1);
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.cache.get('groups', 'g1')).toBeUndefined();
    const before = t.calls();
    t.cache.get('groups', 'g1');
    await flush();
    expect(t.calls()).toBe(before);
  });
  it('引けなかったら、待ち時間のあとに画面へ知らせる（画面が引き直す）。「もう一度」ですぐ引き直せる', async () => {
    vi.useFakeTimers();
    try {
      const t = setup(() => Promise.reject(new Error('通信できない')));
      let told = 0;
      t.cache.subscribe(() => (told += 1));
      t.cache.get('groups', 'g1');
      await vi.advanceTimersByTimeAsync(0);
      const afterFail = told;
      t.advance(2000);
      await vi.advanceTimersByTimeAsync(2000);
      expect(told).toBeGreaterThan(afterFail);
      t.cache.retryFailed();
      expect(t.cache.hasFailed('groups', 'g1')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
