/**
 * 仮データのリポジトリ（端末の中だけで動く）。
 * - 名鑑・ニュース・特集：seed*.ts の固定データ（読み取りだけ）
 * - ユーザーの記録：localStorage に保存（キー oshilog97:v2:user）。画像は入れない
 * - チェキの画像：画像の保管庫（IndexedDB）に1枚ずつ保存（imageStore.ts）
 * Supabase に移すときは、同じ Repositories を返す createSupabaseRepositories() を作って差し替える。
 *
 * 保存データの読み込みに失敗しても、見本で上書きしない：
 * - 壊れていて読めない → 元のデータを別のキーに保管し、空の状態で開いて知らせる
 * - 新しい版のアプリのデータ → 上書きしないよう、保存を止めて知らせる
 * - 古い版（v1）のデータ → v2 に移す（画像は保管庫へ。移し終えるまで v1 は残し、途中で閉じても次に開いたとき続きから移す）
 * - 保存を止めているあいだの書き込みは、成功したふりをせず StorageReadOnlyError を返す
 * - 「すべて消す」「見本に戻す」は画像の保管庫も空にする。開いたときに、どのチェキにも使われていない画像を片付ける
 */
import type {
  ChekiFacets,
  ChekiImageInput,
  ChekiListQuery,
  ChekiSaveOptions,
  DirectoryBatch,
  DirectoryKind,
  DirectoryQuery,
  MemberQuery,
  NewCheki,
  NewExpense,
  NewRecord,
  Repositories,
  StorageStatus,
} from '../repositories';
import type { Account, Agency, AppSettings, AttendanceRecord, Cheki, ChekiShot, Expense, Group, ID, Member, Membership, OshiEntry, UserProfile, Venue } from '../../domain/types';
import { kanaRow, normalizeForSearch } from '../../domain/format';
import { PREFECTURES } from '../../domain/area';
import { isCurrentMemberOf, wasMemberOf } from '../../domain/member';
import { daysUntilBirthday } from '../../domain/date';
import { StorageFullError, StorageReadOnlyError } from '../errors';
import { normalizeShots } from '../../domain/aggregate';
import { AGENCIES, GROUPS, MEMBERS, VENUES } from './seedDirectory';
import { FEATURES, NEWS } from './seedContent';
import { createDefaultImageStore, type ImageStore } from './imageStore';
import { DEFAULT_SETTINGS, EMPTY_PROFILE, SAMPLE_CHEKIS, SAMPLE_EXPENSES, SAMPLE_OSHI, SAMPLE_PROFILE, SAMPLE_RECORDS } from './seedUser';

export const STORAGE_KEY = 'oshilog97:v2:user';
export const LEGACY_KEY_V1 = 'oshilog97:v1:user';
export const STATUS_KEY = 'oshilog97:storage-status';
const BACKUP_PREFIX = 'oshilog97:backup:';
const SCHEMA = 2;

interface UserState {
  schema: 2;
  oshi: OshiEntry[];
  chekis: Cheki[];
  records: AttendanceRecord[];
  expenses: Expense[];
  profile: UserProfile;
  settings: AppSettings;
  account: Account;
  membership: Membership;
  /** v1 から移している途中（画像を保管庫に入れ終えていない）。入れ終えたら消す */
  pendingMigration?: { from: 'v1'; keys: string[] };
}

function clone<T>(v: T): T {
  // undefined（削除などの戻り値）は JSON にできないのでそのまま返す
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

function sampleState(): UserState {
  return {
    schema: SCHEMA,
    oshi: clone(SAMPLE_OSHI),
    chekis: clone(SAMPLE_CHEKIS),
    records: clone(SAMPLE_RECORDS),
    expenses: clone(SAMPLE_EXPENSES),
    profile: clone(SAMPLE_PROFILE),
    settings: clone(DEFAULT_SETTINGS),
    account: { status: 'guest', createdAt: '2026-12-01T00:00:00+09:00' },
    membership: { plan: 'free' },
  };
}
function emptyState(keepSettings?: AppSettings): UserState {
  return {
    ...sampleState(),
    oshi: [],
    chekis: [],
    records: [],
    expenses: [],
    profile: clone(EMPTY_PROFILE),
    settings: keepSettings ? clone(keepSettings) : clone(DEFAULT_SETTINGS),
  };
}

function normalizeSettings(s: Partial<AppSettings> | undefined): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    theme: { ...DEFAULT_SETTINGS.theme, ...s?.theme },
    notifications: { ...DEFAULT_SETTINGS.notifications, ...s?.notifications },
  };
}
/** 足りない項目を補う（形が崩れていたら例外にして「壊れている」扱いにする） */
function normalizeState(raw: Partial<UserState>): UserState {
  const arr = <T,>(v: T[] | undefined, name: string): T[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new Error(`${name} の形がちがいます`);
    return v;
  };
  return {
    schema: SCHEMA,
    oshi: arr(raw.oshi, 'oshi'),
    chekis: arr(raw.chekis, 'chekis'),
    records: arr(raw.records, 'records').map((r) => normalizeRecord(r)),
    expenses: arr(raw.expenses, 'expenses'),
    profile: { ...EMPTY_PROFILE, ...raw.profile },
    settings: normalizeSettings(raw.settings),
    account: raw.account ?? { status: 'guest', createdAt: new Date().toISOString() },
    membership: raw.membership ?? { plan: 'free' },
    ...(raw.pendingMigration?.keys?.length ? { pendingMigration: raw.pendingMigration } : {}),
  };
}
/** 記録の内訳を整える（前の試作の chekiByMember は、1人ずつ写った行に直す） */
function normalizeRecord(r: AttendanceRecord & { chekiByMember?: { memberId: ID; count: number }[] }): AttendanceRecord {
  const { chekiByMember, ...rest } = r;
  const shots: ChekiShot[] = Array.isArray(r.chekiShots)
    ? r.chekiShots
    : Array.isArray(chekiByMember)
      ? chekiByMember.map((x) => ({ memberIds: [x.memberId], count: x.count }))
      : [];
  return { ...rest, chekiShots: normalizeShots(shots) };
}

/** v1 の保存データ（画像を文字データの中に持ち、メンバー別の枚数が無い） */
interface V1Cheki extends Omit<Cheki, 'imageKey' | 'thumbKey'> {
  image: string;
}
interface V1State extends Omit<UserState, 'schema' | 'chekis' | 'records' | 'pendingMigration'> {
  schema: 1;
  chekis: V1Cheki[];
  records: Omit<AttendanceRecord, 'chekiShots'>[];
}
/** v1 のチェキの画像（保管庫に入れるもの）を取り出す */
function v1Images(v1: V1State): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of v1.chekis ?? []) if (c.image && !c.image.startsWith('placeholder:')) out.set(`img_${c.id}`, c.image);
  return out;
}
/**
 * v1 → v2。画像は pending に出す（保管庫に入れ終えるまで v1 を消さない）。
 * チェキの内訳：推したメンバーが1人なら、その人が1人で写った枚数にする。2人以上なら分け方がわからないので「メンバー未設定」。
 */
export function migrateV1(v1: V1State, pending: Map<string, string>): UserState {
  const imgs = v1Images(v1);
  for (const [k, v] of imgs) pending.set(k, v);
  const chekis: Cheki[] = (v1.chekis ?? []).map(({ image, ...c }) => ({ ...c, imageKey: image.startsWith('placeholder:') ? image : `img_${c.id}` }));
  const records: AttendanceRecord[] = (v1.records ?? []).map((r) => ({
    ...r,
    chekiShots: r.memberIds.length === 1 && r.chekiCount > 0 ? [{ memberIds: [r.memberIds[0]!], count: r.chekiCount }] : [],
  }));
  const s = normalizeState({ ...(v1 as unknown as Partial<UserState>), chekis, records });
  if (imgs.size) s.pendingMigration = { from: 'v1', keys: [...imgs.keys()] };
  return s;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export { StorageFullError };

let seq = 0;
function newId(prefix: string): ID {
  const rnd = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rnd}`;
}
const now = () => new Date().toISOString();

function matches(q: string | undefined, ...fields: (string | undefined)[]): boolean {
  if (!q) return true;
  const nq = normalizeForSearch(q);
  if (!nq) return true;
  return fields.some((f) => f && normalizeForSearch(f).includes(nq));
}
function prefOk(query: DirectoryQuery | undefined, prefectureIds: string[]): boolean {
  const p = query?.prefectureId;
  if (query?.regionId) {
    const inRegion = new Set(PREFECTURES.filter((x) => x.regionId === query.regionId).map((x) => x.id));
    if (!prefectureIds.some((id) => inRegion.has(id))) return false;
  }
  return !p || p === 'all' || prefectureIds.includes(p);
}
function rowOk(query: DirectoryQuery | undefined, kana: string): boolean {
  return !query?.kanaRow || kanaRow(kana) === query.kanaRow;
}
const byKana = <T extends { kana: string }>(a: T, b: T) => a.kana.localeCompare(b.kana, 'ja');
function page<T>(list: T[], q: DirectoryQuery | undefined): T[] {
  const off = q?.offset ?? 0;
  return q?.limit !== undefined ? list.slice(off, off + q.limit) : list.slice(off);
}
const groupPrefs = (g: Group) => [g.prefectureId, ...(g.activityPrefectureIds ?? [])];

/** 通信のあるサービスに近づけるため、少しだけ待つ（0 で待たない） */
/** 保存容量の上限のエラーか（ブラウザーによって名前が違う） */
function isQuotaError(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || (e instanceof DOMException && e.code === 22);
}
/** 窓口の関数が、いつも Promise を返すようにする（その場で投げたエラーも reject にする） */
function alwaysAsync<T extends object>(o: T): T {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(o)) {
    out[k] =
      typeof v === 'function'
        ? (...a: unknown[]) => {
            try {
              return Promise.resolve((v as (...x: unknown[]) => unknown)(...a));
            } catch (e) {
              return Promise.reject(e);
            }
          }
        : v;
  }
  return out as T;
}

function delay<T>(v: T, ms: number): Promise<T> {
  return ms > 0 ? new Promise((r) => setTimeout(() => r(v), ms)) : Promise.resolve(v);
}

/** 仮データの窓口（テスト用に、開いたときの片付けの終わりを待てる） */
export type MockRepositories = Repositories & { ready: Promise<void> };

export function createMockRepositories(
  opts: { storage?: KeyValueStorage; latencyMs?: number; images?: ImageStore } = {},
): MockRepositories {
  const storage = opts.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const latency = opts.latencyMs ?? 0;
  const images = opts.images ?? createDefaultImageStore();
  /** 保管庫に入れ終えていない画像（v1 から移したもの） */
  const pendingImages = new Map<string, string>();
  /** 新しい版のデータを読んだとき・壊れたデータを保管できなかったときは、上書きしないよう保存を止める */
  let persist = true;
  let readOnlyReason: string | undefined;
  const stopSaving = (reason: string) => {
    persist = false;
    readOnlyReason = reason;
  };
  /** いま保管庫に入れている途中の画像（片付けで消さない） */
  const inFlight = new Set<string>();
  let status: StorageStatus = { state: 'ok' };

  function readStatus(): StorageStatus {
    try {
      const raw = storage?.getItem(STATUS_KEY);
      return raw ? (JSON.parse(raw) as StorageStatus) : { state: 'ok' };
    } catch {
      return { state: 'ok' };
    }
  }
  function writeStatus(st: StorageStatus) {
    status = st;
    try {
      if (st.state === 'ok') storage?.removeItem(STATUS_KEY);
      else storage?.setItem(STATUS_KEY, JSON.stringify(st));
    } catch {
      /* 知らせの保存に失敗しても開ける */
    }
  }
  function keepBackup(raw: string, why: 'corrupt' | 'newer'): string {
    const key = `${BACKUP_PREFIX}${why}:${now()}`;
    try {
      storage?.setItem(key, raw);
    } catch {
      // 保管できない（容量不足）ときは、元のキーを上書きしない
      stopSaving('前の記録を保管する場所が足りないため、記録を変更できません。端末の空きを増やしてから開き直してください');
      return STORAGE_KEY;
    }
    return key;
  }

  function load(): UserState {
    if (!storage) return sampleState();
    status = readStatus();
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      let parsed: { schema?: number } | undefined;
      try {
        parsed = JSON.parse(raw) as { schema?: number };
      } catch {
        parsed = undefined;
      }
      if (parsed && typeof parsed.schema === 'number' && parsed.schema > SCHEMA) {
        // 新しい版のアプリのデータ：読めないが、消さない
        stopSaving('この記録は新しい版のアプリで保存されたため、この版では変更できません。アプリを最新にしてください');
        writeStatus({ state: 'newer', backupKey: STORAGE_KEY, detectedAt: now() });
        return emptyState();
      }
      if (parsed && parsed.schema === SCHEMA) {
        try {
          return normalizeState(parsed as Partial<UserState>);
        } catch {
          /* 下の「壊れている」へ */
        }
      }
      const backupKey = keepBackup(raw, 'corrupt');
      writeStatus({ state: 'corrupt', backupKey, detectedAt: now() });
      const s = emptyState();
      save(s);
      return s;
    }
    const v1raw = storage.getItem(LEGACY_KEY_V1);
    if (v1raw) {
      try {
        const v1 = JSON.parse(v1raw) as V1State;
        if (v1.schema !== 1) throw new Error('schema');
        const s = migrateV1(v1, pendingImages);
        save(s); // 移している途中の印（pendingMigration）つきで保存。v1 は画像を入れ終えるまで残す
        return s;
      } catch {
        const backupKey = keepBackup(v1raw, 'corrupt');
        writeStatus({ state: 'corrupt', backupKey, detectedAt: now() });
        const s = emptyState();
        save(s);
        return s;
      }
    }
    const s = sampleState();
    save(s);
    return s;
  }
  function save(s: UserState): void {
    if (!storage || !persist) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch (e) {
      if (isQuotaError(e)) throw new StorageFullError();
      throw e;
    }
  }
  /** 保管庫に入れ終えていない画像を入れる。全部入れば true */
  async function flushPendingImages(): Promise<boolean> {
    let done = true;
    for (const [key, data] of [...pendingImages]) {
      try {
        await images.put(key, data);
        pendingImages.delete(key);
      } catch {
        done = false;
      }
    }
    return done;
  }

  let state = load();

  /**
   * v1 からの移し替えを終わらせる（開くたびに、途中なら続きから）。
   * 画像を全部保管庫に入れ終えてから、印を消して v1 を消す。途中で閉じても v1 が残っているので、次に開いたとき続きから移せる。
   */
  async function finishMigration(): Promise<void> {
    const pm = state.pendingMigration;
    if (!pm || !storage || !persist) return;
    if (!pendingImages.size) {
      // 前に開いたときの続き：v1 から画像を読み直す（保管庫にもう入っているものは入れ直さない）
      const v1raw = storage.getItem(LEGACY_KEY_V1);
      if (v1raw) {
        try {
          const imgs = v1Images(JSON.parse(v1raw) as V1State);
          const have = new Set(await images.keys().catch(() => [] as string[]));
          for (const k of pm.keys) {
            const data = imgs.get(k);
            if (data && !have.has(k)) pendingImages.set(k, data);
          }
        } catch {
          return; // v1 が読めないときは印を残す（次に開いたとき、もう一度）
        }
      } else {
        // v1 が無い：保管庫に全部あるか確かめる
        const have = new Set(await images.keys().catch(() => [] as string[]));
        if (pm.keys.some((k) => !have.has(k))) return;
      }
    }
    if (!(await flushPendingImages())) return;
    try {
      const next = clone(state);
      delete next.pendingMigration;
      save(next);
      state = next;
      storage.removeItem(LEGACY_KEY_V1);
    } catch {
      /* 次に開いたとき、もう一度 */
    }
  }
  /** どのチェキにも使われていない画像を片付ける（保存に失敗したときの残りなど） */
  async function sweepOrphans(): Promise<void> {
    if (!persist || state.pendingMigration) return;
    const keys = await images.keys().catch(() => [] as string[]);
    const used = new Set<string>();
    for (const c of state.chekis) {
      used.add(c.imageKey);
      if (c.thumbKey) used.add(c.thumbKey);
    }
    for (const k of keys) if (!used.has(k) && !inFlight.has(k) && !pendingImages.has(k)) await images.remove(k).catch(() => undefined);
  }
  /** 開いたときの片付け（テストで終わりを待てるよう Promise を持っておく） */
  const ready: Promise<void> = finishMigration().then(sweepOrphans, sweepOrphans);

  function mutate<R>(fn: (s: UserState) => R): R {
    if (!persist) throw new StorageReadOnlyError(readOnlyReason);
    const next = clone(state);
    const r = fn(next);
    save(next); // 保存に失敗したら state は変えない
    state = next;
    return r;
  }
  const ok = <T,>(v: T) => delay(clone(v), latency);

  const groupById = new Map(GROUPS.map((g) => [g.id, g]));
  const memberPrefs = (m: Member) => m.affiliations.flatMap((a) => {
    const g = groupById.get(a.groupId);
    return g ? groupPrefs(g) : [];
  });

  const filterGroups = (q?: DirectoryQuery) =>
    GROUPS.filter((g) => (!q?.agencyId || g.agencyId === q.agencyId) && prefOk(q, groupPrefs(g)) && rowOk(q, g.kana) && matches(q?.q, g.name, g.kana, ...g.genres)).sort(byKana);
  const filterMembers = (q?: MemberQuery) =>
    MEMBERS.filter((m) => {
      if (q?.groupId) {
        if (q.includeGraduated ? !wasMemberOf(m, q.groupId) : !isCurrentMemberOf(m, q.groupId)) return false;
      } else if (!q?.includeGraduated && m.status === 'graduated') return false;
      if (!prefOk(q, memberPrefs(m))) return false;
      if (!rowOk(q, m.kana)) return false;
      if (q?.birthdayWithin) {
        if (!m.birthday || daysUntilBirthday(q.birthdayWithin.from, m.birthday.month, m.birthday.day) > q.birthdayWithin.days) return false;
      }
      if (q?.birthdayMonth && m.birthday?.month !== q.birthdayMonth) return false;
      const groupNames = m.affiliations.map((a) => groupById.get(a.groupId)?.name);
      return matches(q?.q, m.name, m.kana, ...groupNames, m.color.name, ...(m.formerNames ?? []).flatMap((f) => [f.name, f.kana]));
    }).sort(byKana);
  const filterAgencies = (q?: DirectoryQuery) =>
    AGENCIES.filter((a) => prefOk(q, [a.prefectureId]) && rowOk(q, a.kana) && matches(q?.q, a.name, a.kana)).sort(byKana);
  const filterVenues = (q?: DirectoryQuery) =>
    VENUES.filter((v) => prefOk(q, [v.prefectureId]) && rowOk(q, v.kana) && matches(q?.q, v.name, v.kana, v.city)).sort(byKana);

  const chekiFilter = (c: Cheki, o?: ChekiListQuery) =>
    (!o?.memberId || c.memberIds.includes(o.memberId)) &&
    (!o?.recordId || c.recordId === o.recordId) &&
    (!o?.noMember || c.memberIds.length === 0) &&
    (!o?.month || c.takenOn.startsWith(o.month)) &&
    (!o?.year || c.takenOn.startsWith(`${o.year}-`)) &&
    (!o?.tag || c.tags.includes(o.tag)) &&
    (!o?.unlinked || !c.recordId);

  /** その地方のニュース・特集か（グループに関係しないものは、どの地方にも出す） */
  const inRegion = (regionId: string | undefined, groupIds: ID[], memberIds: ID[] = []) => {
    if (!regionId || (!groupIds.length && !memberIds.length)) return true;
    const gs = [...groupIds, ...memberIds.flatMap((id) => MEMBERS.find((m) => m.id === id)?.affiliations.map((a) => a.groupId) ?? [])];
    return gs.some((gid) => {
      const g = groupById.get(gid);
      return !!g && prefOk({ regionId }, groupPrefs(g));
    });
  };
  const sortCheki = (a: Cheki, b: Cheki) => b.takenOn.localeCompare(a.takenOn) || b.createdAt.localeCompare(a.createdAt);
  /** 参戦記録のチェキ代を直す（チェキをつなぐ・外すときに選んだ分） */
  const adjustRecords = (s: UserState, o?: ChekiSaveOptions) => {
    for (const a of o?.adjustRecordYen ?? []) {
      const r = s.records.find((x) => x.id === a.recordId);
      if (r) r.chekiYen = Math.max(0, r.chekiYen + Math.round(a.deltaYen));
    }
  };

  const repos: Repositories = {
    directory: {
      listGroups: (q) => ok(page(filterGroups(q), q)),
      getGroup: (id) => ok(groupById.get(id)),
      listMembers: (q) => ok(page(filterMembers(q), q)),
      getMember: (id) => ok(MEMBERS.find((m) => m.id === id)),
      listAgencies: (q) => ok(page(filterAgencies(q), q)),
      getAgency: (id) => ok(AGENCIES.find((a) => a.id === id)),
      listVenues: (q) => ok(page(filterVenues(q), q)),
      getVenue: (id) => ok(VENUES.find((v) => v.id === id)),
      count: (kind: DirectoryKind, q) =>
        ok(
          kind === 'groups'
            ? filterGroups(q).length
            : kind === 'members'
              ? filterMembers(q).length
              : kind === 'agencies'
                ? filterAgencies(q).length
                : filterVenues(q).length,
        ),
      getMany: (ids) => {
        const pick = <T extends { id: ID }>(all: T[], want?: ID[]): T[] => {
          if (!want?.length) return [];
          const set = new Set(want);
          return all.filter((x) => set.has(x.id));
        };
        const batch: DirectoryBatch = {
          groups: pick<Group>(GROUPS, ids.groupIds),
          members: pick<Member>(MEMBERS, ids.memberIds),
          venues: pick<Venue>(VENUES, ids.venueIds),
          agencies: pick<Agency>(AGENCIES, ids.agencyIds),
        };
        return ok(batch);
      },
      memberCounts: (groupIds) =>
        ok(Object.fromEntries(groupIds.map((gid) => [gid, MEMBERS.filter((m) => m.status === 'active' && isCurrentMemberOf(m, gid)).length]))),
    },

    content: {
      listNews: (o) => {
        let list = [...NEWS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
        if (o?.groupIds?.length || o?.memberIds?.length) {
          const gs = new Set(o.groupIds ?? []);
          const ms = new Set(o.memberIds ?? []);
          list = list.filter((n) => n.groupIds.some((g) => gs.has(g)) || n.memberIds.some((m) => ms.has(m)));
        }
        list = list.filter((n) => inRegion(o?.regionId, n.groupIds, n.memberIds));
        return ok(o?.limit ? list.slice(0, o.limit) : list);
      },
      getNews: (id) => ok(NEWS.find((n) => n.id === id)),
      listFeatures: (o) => ok([...FEATURES].filter((f) => inRegion(o?.regionId, f.groupIds)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))),
      getFeature: (id) => ok(FEATURES.find((f) => f.id === id)),
    },

    oshi: {
      list: () => ok(state.oshi),
      find: (t, id) => ok(state.oshi.find((o) => o.targetType === t && o.targetId === id)),
      upsert: (targetType, targetId, level) =>
        ok(
          mutate((s) => {
            // 最推しは「メンバー1人」「グループ1組」まで。同じ種類の前の最推しは「推し」に下げる
            if (level === 'main')
              for (const o of s.oshi) if (o.level === 'main' && o.targetType === targetType && o.targetId !== targetId) o.level = 'oshi';
            const cur = s.oshi.find((o) => o.targetType === targetType && o.targetId === targetId);
            if (cur) {
              cur.level = level;
              return cur;
            }
            const e: OshiEntry = { id: newId('oshi'), targetType, targetId, level, createdAt: now() };
            s.oshi.push(e);
            return e;
          }),
        ),
      remove: (id) => ok(mutate((s) => void (s.oshi = s.oshi.filter((o) => o.id !== id)))),
    },

    cheki: {
      list: (o) => ok(page(state.chekis.filter((c) => chekiFilter(c, o)).sort(sortCheki), o)),
      count: (o) => ok(state.chekis.filter((c) => chekiFilter(c, o)).length),
      facets: () => {
        const members = new Map<ID, number>();
        const months = new Map<string, number>();
        const tags = new Map<string, number>();
        let noMember = 0;
        for (const c of state.chekis) {
          if (!c.memberIds.length) noMember += 1;
          for (const id of new Set(c.memberIds)) members.set(id, (members.get(id) ?? 0) + 1);
          const mo = c.takenOn.slice(0, 7);
          months.set(mo, (months.get(mo) ?? 0) + 1);
          for (const t of c.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
        }
        const f: ChekiFacets = {
          total: state.chekis.length,
          members: [...members.entries()].sort((a, b) => b[1] - a[1]).map(([memberId, count]) => ({ memberId, count })),
          noMember,
          months: [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, count]) => ({ month, count })),
          tags: [...tags.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja')).map(([tag, count]) => ({ tag, count })),
        };
        return ok(f);
      },
      get: (id) => ok(state.chekis.find((c) => c.id === id)),
      create: async (input: NewCheki, image: ChekiImageInput, o?: ChekiSaveOptions) => {
        if (!persist) throw new StorageReadOnlyError(readOnlyReason);
        const id = newId('cheki');
        const imageKey = `img_${id}`;
        const thumbKey = image.thumb ? `thumb_${id}` : undefined;
        const written: string[] = [];
        inFlight.add(imageKey);
        if (thumbKey) inFlight.add(thumbKey);
        try {
          // 画像を先に保管庫へ。途中で失敗したら、入れた画像を消して記録も作らない（画像だけが残らないように）
          await images.put(imageKey, image.full);
          written.push(imageKey);
          if (thumbKey && image.thumb) {
            await images.put(thumbKey, image.thumb);
            written.push(thumbKey);
          }
          const c = mutate((s) => {
            const c: Cheki = { ...input, id, imageKey, ...(thumbKey ? { thumbKey } : {}), createdAt: now() };
            s.chekis.push(c);
            adjustRecords(s, o);
            return c;
          });
          return await ok(c);
        } catch (e) {
          for (const k of written) await images.remove(k).catch(() => undefined);
          throw e;
        } finally {
          inFlight.delete(imageKey);
          if (thumbKey) inFlight.delete(thumbKey);
        }
      },
      update: (id, patch, o) =>
        ok(
          mutate((s) => {
            const c = s.chekis.find((x) => x.id === id);
            if (!c) throw new Error('チェキが見つかりません');
            Object.assign(c, patch);
            if ('recordId' in patch && !patch.recordId) delete c.recordId;
            adjustRecords(s, o);
            return c;
          }),
        ),
      remove: async (id) => {
        const c = state.chekis.find((x) => x.id === id);
        mutate((s) => void (s.chekis = s.chekis.filter((x) => x.id !== id)));
        if (c && !c.imageKey.startsWith('placeholder:')) {
          await images.remove(c.imageKey).catch(() => undefined);
          if (c.thumbKey) await images.remove(c.thumbKey).catch(() => undefined);
        }
        return delay(undefined, latency);
      },
      imageUrl: async (key) => {
        if (key.startsWith('placeholder:')) return undefined;
        if (key.startsWith('data:')) return key;
        return pendingImages.get(key) ?? (await images.get(key).catch(() => undefined));
      },
      // 端末の中の画像は期限なし（Supabase では署名つき URL の期限を返す）
      imageUrlWithExpiry: async (key) => {
        const url = await repos.cheki.imageUrl(key);
        return url ? { url } : undefined;
      },
      tags: () => {
        const m = new Map<string, number>();
        for (const c of state.chekis) for (const t of c.tags) m.set(t, (m.get(t) ?? 0) + 1);
        return ok([...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja')).map(([tag, count]) => ({ tag, count })));
      },
    },

    activity: {
      listRecords: (o) =>
        ok(
          state.records
            .filter((r) => (!o?.from || r.date >= o.from) && (!o?.to || r.date <= o.to))
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
        ),
      getRecord: (id) => ok(state.records.find((r) => r.id === id)),
      createRecord: (input: NewRecord) =>
        ok(
          mutate((s) => {
            const r: AttendanceRecord = { ...input, id: newId('rec'), createdAt: now() };
            s.records.push(r);
            return r;
          }),
        ),
      updateRecord: (id, patch) =>
        ok(
          mutate((s) => {
            const r = s.records.find((x) => x.id === id);
            if (!r) throw new Error('記録が見つかりません');
            Object.assign(r, patch);
            return r;
          }),
        ),
      removeRecord: (id) =>
        ok(
          mutate((s) => {
            s.records = s.records.filter((r) => r.id !== id);
            for (const c of s.chekis) if (c.recordId === id) delete c.recordId; // チェキは残し、つながりだけ外す
          }),
        ),
      listExpenses: (o) =>
        ok(state.expenses.filter((e) => (!o?.from || e.date >= o.from) && (!o?.to || e.date <= o.to)).sort((a, b) => b.date.localeCompare(a.date))),
      getExpense: (id) => ok(state.expenses.find((e) => e.id === id)),
      createExpense: (input: NewExpense) =>
        ok(
          mutate((s) => {
            const e: Expense = { ...input, id: newId('exp'), createdAt: now() };
            s.expenses.push(e);
            return e;
          }),
        ),
      updateExpense: (id, patch) =>
        ok(
          mutate((s) => {
            const e = s.expenses.find((x) => x.id === id);
            if (!e) throw new Error('支出が見つかりません');
            Object.assign(e, patch);
            return e;
          }),
        ),
      removeExpense: (id) => ok(mutate((s) => void (s.expenses = s.expenses.filter((e) => e.id !== id)))),
    },

    user: {
      getProfile: () => ok(state.profile),
      saveProfile: (p) => ok(mutate((s) => (s.profile = { ...clone(p), isSample: false }))),
      getSettings: () => ok(state.settings),
      saveSettings: (v) => ok(mutate((s) => (s.settings = normalizeSettings(v)))),
      getAccount: () => ok(state.account),
      getMembership: () => ok(state.membership),
      exportAll: () => ok(JSON.stringify({ app: 'oshilog97', exportedAt: now(), note: 'チェキの画像は入っていません', ...state }, null, 2)),
      getStorageStatus: () => ok(status),
      exportBackup: () => ok(status.backupKey ? (storage?.getItem(status.backupKey) ?? undefined) : undefined),
      dismissStorageIssue: () => {
        // 新しい版のデータのときは、閉じても保存は止めたまま（上書きしない）
        if (status.state === 'corrupt') writeStatus({ state: 'ok' });
        return delay(undefined, latency);
      },
      reset: async (mode) => {
        mutate((s) => {
          const fresh = mode === 'sample' ? sampleState() : emptyState(s.settings);
          if (mode === 'sample') fresh.settings = s.settings; // 見た目の設定は残す
          for (const k of Object.keys(s) as (keyof UserState)[]) delete s[k];
          Object.assign(s, fresh);
        });
        // 画像の保管庫も空にする（画面から消えても端末に残らないように）。移している途中の v1 も消す
        pendingImages.clear();
        await images.clear().catch(() => undefined);
        storage?.removeItem(LEGACY_KEY_V1);
        return delay(undefined, latency);
      },
      isWritable: () => ok(persist),
    },
  };
  const safe = Object.fromEntries(Object.entries(repos).map(([k, v]) => [k, alwaysAsync(v as object)])) as unknown as Repositories;
  return Object.assign(safe, { ready });
}
