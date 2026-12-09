import type { Agency, Group, ID, Member, Venue } from '../domain/types';
import type { DirectoryBatch, Repositories } from './repositories';

type Kind = 'groups' | 'members' | 'venues' | 'agencies';
type Entity = { groups: Group; members: Member; venues: Venue; agencies: Agency };

const KINDS = ['groups', 'members', 'venues', 'agencies'] as const;
/** 引いた中身を新しいとみなす時間（過ぎたら、表示はそのままで裏で引き直す） */
export const FRESH_MS = 30 * 60 * 1000;
/** 引けなかった（通信の失敗など）ときに、次に引き直すまで待つ時間（失敗が続くと倍に。最長1分） */
const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 60 * 1000;

/**
 * 名鑑の ID → 中身の共有キャッシュ。
 * 画面は「名鑑の全件」を読まず、表示に要る ID だけを引く。
 * - 同じ瞬間に頼まれた ID はまとめて1回で引く（getMany）。
 * - 引いた中身は FRESH_MS のあいだ使い回す。過ぎたら、表示は前の中身のまま裏で引き直す（名鑑の更新を取り込む）。
 * - 引けなかったときは、しばらく待ってから引き直す（描き直しのたびに通信を繰り返さない）。
 * - 無かった ID（掲載が終わったなど）も同じ時間だけ覚えて、引き直さない。
 */
export class DirectoryCache {
  private store: { [K in Kind]: Map<ID, Entity[K]> } = { groups: new Map(), members: new Map(), venues: new Map(), agencies: new Map() };
  /** いつ引いたか（無かった ID も含む） */
  private fetchedAt: { [K in Kind]: Map<ID, number> } = { groups: new Map(), members: new Map(), venues: new Map(), agencies: new Map() };
  /** 引いたが無かった ID（何度も引かないように） */
  private missing: { [K in Kind]: Set<ID> } = { groups: new Set(), members: new Set(), venues: new Set(), agencies: new Set() };
  private queued: { [K in Kind]: Set<ID> } = { groups: new Set(), members: new Set(), venues: new Set(), agencies: new Set() };
  /** 引いている途中の ID（同じ ID を重ねて頼まない） */
  private pending: { [K in Kind]: Set<ID> } = { groups: new Set(), members: new Set(), venues: new Set(), agencies: new Set() };
  /** 引けなかった ID と、次に引き直してよい時刻・待つ長さ */
  private failed: { [K in Kind]: Map<ID, { retryAt: number; wait: number }> } = { groups: new Map(), members: new Map(), venues: new Map(), agencies: new Map() };
  private now: () => number;
  private inflight = 0;
  private scheduled = false;
  private version = 0;
  private listeners = new Set<() => void>();
  /** 引けなかったあと、待ち時間が過ぎたら画面に知らせて引き直してもらう（次に表示が変わるのを待たない） */
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private repos: Repositories;

  constructor(repos: Repositories, now: () => number = Date.now) {
    this.repos = repos;
    this.now = now;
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

  /** 中身を返す。まだ無い・古ければ引きに行く（引き終わると購読者に知らせる） */
  get<K extends Kind>(kind: K, id: ID | undefined): Entity[K] | undefined {
    if (!id) return undefined;
    const hit = this.store[kind].get(id) as Entity[K] | undefined;
    const t = this.now();
    const at = this.fetchedAt[kind].get(id);
    const fresh = at !== undefined && t - at < FRESH_MS;
    if ((hit || this.missing[kind].has(id)) && fresh) return hit;
    const f = this.failed[kind].get(id);
    if (f && t < f.retryAt) return hit; // 失敗のあと、しばらくは引き直さない
    if (!this.queued[kind].has(id) && !this.pending[kind].has(id)) {
      this.queued[kind].add(id);
      this.schedule();
    }
    return hit;
  }

  /** 引けなかった（しばらく待っている）か */
  hasFailed(kind: Kind, id: ID): boolean {
    return this.failed[kind].has(id);
  }

  /**
   * 覚えた中身を古いことにする（名鑑の読み直し・名鑑が更新されたと知らせを受けたとき・長く閉じていた画面に戻ったとき）。
   * 中身は残すので表示はそのまま。次に使うときに裏で引き直す。
   */
  invalidate() {
    for (const k of KINDS) {
      this.fetchedAt[k].clear();
      this.missing[k].clear();
      this.failed[k].clear();
    }
    this.notify();
  }
  /** 引けなかったものを、待ち時間を待たずに引き直す（「もう一度」・画面に戻ったとき） */
  retryFailed() {
    let any = false;
    for (const k of KINDS) {
      if (this.failed[k].size) any = true;
      this.failed[k].clear();
    }
    if (any) this.notify();
  }

  /** 一覧などで読んだものを入れておく（同じものを引き直さない） */
  prime(batch: Partial<DirectoryBatch>) {
    let changed = false;
    const t = this.now();
    for (const kind of KINDS) {
      for (const x of batch[kind] ?? []) {
        if (this.store[kind].get(x.id) !== x) changed = true;
        (this.store[kind] as Map<ID, unknown>).set(x.id, x);
        this.fetchedAt[kind].set(x.id, t);
        this.missing[kind].delete(x.id);
        this.failed[kind].delete(x.id);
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
    const want: { [K in Kind]: ID[] } = { groups: ids.groupIds, members: ids.memberIds, venues: ids.venueIds, agencies: ids.agencyIds };
    for (const k of KINDS) {
      this.queued[k].clear();
      for (const id of want[k]) this.pending[k].add(id);
    }
    if (!ids.groupIds.length && !ids.memberIds.length && !ids.venueIds.length && !ids.agencyIds.length) return;
    this.inflight += 1;
    try {
      const batch = await this.repos.directory.getMany(ids);
      this.prime(batch);
      const t = this.now();
      for (const kind of KINDS) {
        const got = new Set((batch[kind] ?? []).map((x) => x.id));
        for (const id of want[kind]) {
          if (got.has(id)) continue;
          // 無かった：掲載が終わったなど。前に引いた中身があれば消す
          this.store[kind].delete(id);
          this.missing[kind].add(id);
          this.fetchedAt[kind].set(id, t);
          this.failed[kind].delete(id);
        }
      }
    } catch {
      // 引けなかった：しばらく待ってから引き直す（待つ長さは失敗が続くと倍に）
      const t = this.now();
      for (const kind of KINDS)
        for (const id of want[kind]) {
          const prev = this.failed[kind].get(id);
          const wait = Math.min(RETRY_MAX_MS, prev ? prev.wait * 2 : RETRY_MIN_MS);
          this.failed[kind].set(id, { retryAt: t + wait, wait });
        }
      this.scheduleRetry();
    } finally {
      for (const k of KINDS) for (const id of want[k]) this.pending[k].delete(id);
      this.inflight -= 1;
      this.notify();
    }
  }

  /** いちばん早く引き直せる時刻に、画面へ知らせる（画面が get() し直して、引き直しが始まる） */
  private scheduleRetry() {
    let next = Infinity;
    for (const k of KINDS) for (const f of this.failed[k].values()) next = Math.min(next, f.retryAt);
    if (next === Infinity) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(
      () => {
        this.retryTimer = undefined;
        this.notify();
      },
      Math.max(0, next - this.now()),
    );
  }

  private notify() {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }
}
