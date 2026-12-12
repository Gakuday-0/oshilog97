import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryImageStore, type ImageStore } from '../../src/data/mock/imageStore';

/** localStorage の代わり（テストは node で動くため） */
class MemoryLocalStorage {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

let ls: MemoryLocalStorage;
let images: ImageStore;
type Store = typeof import('../../src/features/cheki/draftStore');
let store: Store;
const edit = { rotation: 0 as const, brightness: 100, contrast: 100, crop: 'cheki' as const };

beforeEach(async () => {
  ls = new MemoryLocalStorage();
  vi.stubGlobal('localStorage', ls);
  vi.resetModules();
  store = await import('../../src/features/cheki/draftStore');
  images = createMemoryImageStore();
  store.setDraftImageStoreForTest(images);
});
const meta = () => JSON.parse(ls.getItem('oshilog97:cheki-draft')!) as { gen: string; edit: typeof edit; savedAt: number };

describe('チェキの追加の途中（下書き）', () => {
  it('画像を入れ終えてから true を返し、世代つきのキーで残す', async () => {
    expect(await store.setDraft({ image: 'data:A', source: 'library', edit })).toBe(true);
    const g = meta().gen;
    expect(await images.get(`${g}:source`)).toBe('data:A');
  });
  it('画像を入れ替えるとき、入れられなかったら前の下書き（前の画像）がそのまま残る（混ざらない）', async () => {
    await store.setDraft({ image: 'data:A', source: 'library', edit });
    const g1 = meta().gen;
    store.setDraftImageStoreForTest({ ...images, put: async () => Promise.reject(new Error('容量')) });
    expect(await store.setDraft({ image: 'data:B', source: 'library', edit, result: { image: 'data:B2' } })).toBe(false);
    expect(meta().gen).toBe(g1);
    expect(await images.keys()).toEqual([`${g1}:source`]);
    // 開き直すと前の下書きが読める
    vi.resetModules();
    store = await import('../../src/features/cheki/draftStore');
    store.setDraftImageStoreForTest(images);
    expect((await store.loadDraft())?.image).toBe('data:A');
  });
  it('画像を入れ替えたら、前の世代の画像は消える', async () => {
    await store.setDraft({ image: 'data:A', source: 'library', edit });
    const d = store.getDraft()!;
    await store.setDraft({ ...d, result: { image: 'data:R' } });
    const g = meta().gen;
    expect((await images.keys()).sort()).toEqual([`${g}:result`, `${g}:source`]);
  });
  it('編集の値は、画像を入れ直さずに残す（次へを押す前に閉じても続きから）', async () => {
    await store.setDraft({ image: 'data:A', source: 'library', edit });
    const put = vi.spyOn(images, 'put');
    expect(store.saveDraftEdit({ ...edit, rotation: 90 })).toBe(true);
    expect(meta().edit.rotation).toBe(90);
    expect(put).not.toHaveBeenCalled();
  });
  it('7日たった下書きは読まず、画像も片付ける', async () => {
    await store.setDraft({ image: 'data:A', source: 'library', edit });
    const m = meta();
    ls.setItem('oshilog97:cheki-draft', JSON.stringify({ ...m, savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 }));
    vi.resetModules();
    store = await import('../../src/features/cheki/draftStore');
    store.setDraftImageStoreForTest(images);
    expect(await store.loadDraft()).toBeNull();
    expect(await images.keys()).toEqual([]);
  });
  it('開いたときの片付けで、いまの下書き以外の画像を消す', async () => {
    await store.setDraft({ image: 'data:A', source: 'library', edit });
    await images.put('gold:source', 'data:old');
    await store.cleanupDraftImages();
    expect(await images.keys()).toEqual([`${meta().gen}:source`]);
  });
});
