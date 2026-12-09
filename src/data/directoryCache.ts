import type { Agency, Group, ID, Member, Venue } from '../domain/types';
import type { DirectoryBatch, Repositories } from './repositories';

type Kind = 'groups' | 'members' | 'venues' | 'agencies';
type Entity = { groups: Group; members: Member; venues: Venue; agencies: Agency };

/**
 * 名鑑の ID → 中身の共有キャッシュ。
 * 画面は「名鑑の全件」を読まず、表示に要る ID だけを引く。
 * 同じ瞬間に頼まれた ID はまとめて1回で引く（getMany）。一度引いたものはアプリを閉じるまで使い回す。
 */
export class DirectoryCache {
  private store: { [K in Kind]: Map<ID, Entity[K]> } = { groups: new Map(), members: new Map(), venues: new Map(), agencies: new Map() };
  /** 引いたが無かった ID（何度も引かないように） */
  private missing: { [K in Kind]: Set<ID> } = { groups: new Set(), members: new Set(), venues: new Set(), agencies: new Set() };
  private queued: { [K in Kind]: Set<ID> } = { groups: new Set(), members: new Set(), venues: new Set(), agencies: new Set() };
  private inflight = 0;
  private scheduled = false;
  private version = 0;
  private listeners = new Set<() => void>();
  private repos: Repositories;

  constructor(repos: Repositories) {
    this.repos = repos;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getVersion = () => this.version;
  /** 引いている途中か */
  get busy(): boolean {
    return this.inflight > 0 || this.scheduled;
  }

  /** 中身を返す。まだ無ければ引きに行く（引き終わると購読者に知らせる） */
  get<K extends Kind>(kind: K, id: ID | undefined): Entity[K] | undefined {
    if (!id) return undefined;
    const hit = this.store[kind].get(id) as Entity[K] | undefined;
    if (hit || this.missing[kind].has(id)) return hit;
    if (!this.queued[kind].has(id)) {
      this.queued[kind].add(id);
      this.schedule();
    }
    return undefined;
  }

  /** 一覧などで読んだものを入れておく（同じものを引き直さない） */
  prime(batch: Partial<DirectoryBatch>) {
    let changed = false;
    for (const kind of ['groups', 'members', 'venues', 'agencies'] as const) {
      for (const x of batch[kind] ?? []) {
        if (!this.store[kind].has(x.id)) changed = true;
        (this.store[kind] as Map<ID, unknown>).set(x.id, x);
      }
    }
    if (changed) this.notify();
  }

  private schedule() {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => void this.flush());
  }

  private async flush() {
    this.scheduled = false;
    const ids = {
      groupIds: [...this.queued.groups],
      memberIds: [...this.queued.members],
      venueIds: [...this.queued.venues],
      agencyIds: [...this.queued.agencies],
    };
    for (const k of ['groups', 'members', 'venues', 'agencies'] as const) this.queued[k].clear();
    if (!ids.groupIds.length && !ids.memberIds.length && !ids.venueIds.length && !ids.agencyIds.length) return;
    this.inflight += 1;
    try {
      const batch = await this.repos.directory.getMany(ids);
      this.prime(batch);
      const mark = (kind: Kind, want: ID[]) => {
        for (const id of want) if (!this.store[kind].has(id)) this.missing[kind].add(id);
      };
      mark('groups', ids.groupIds);
      mark('members', ids.memberIds);
      mark('venues', ids.venueIds);
      mark('agencies', ids.agencyIds);
    } catch {
      // 失敗したら次に頼まれたときに引き直す
    } finally {
      this.inflight -= 1;
      this.notify();
    }
  }

  private notify() {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }
}
