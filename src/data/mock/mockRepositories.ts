/**
 * 仮データのリポジトリ（端末の中だけで動く）。
 * - 名鑑・ニュース・特集：seed*.ts の固定データ（読み取りだけ）
 * - ユーザーの記録：localStorage に保存（キー oshilog97:v1:user）
 * Supabase に移すときは、同じ Repositories を返す createSupabaseRepositories() を作って差し替える。
 */
import type { Repositories, DirectoryQuery, NewCheki, NewExpense, NewRecord } from '../repositories';
import type { Account, AppSettings, AttendanceRecord, Cheki, Expense, ID, Membership, OshiEntry, UserProfile } from '../../domain/types';
import { normalizeForSearch } from '../../domain/format';
import { AGENCIES, GROUPS, MEMBERS, VENUES } from './seedDirectory';
import { FEATURES, NEWS } from './seedContent';
import {
  DEFAULT_SETTINGS,
  EMPTY_PROFILE,
  SAMPLE_CHEKIS,
  SAMPLE_EXPENSES,
  SAMPLE_OSHI,
  SAMPLE_PROFILE,
  SAMPLE_RECORDS,
} from './seedUser';

export const STORAGE_KEY = 'oshilog97:v1:user';

interface UserState {
  schema: 1;
  oshi: OshiEntry[];
  chekis: Cheki[];
  records: AttendanceRecord[];
  expenses: Expense[];
  profile: UserProfile;
  settings: AppSettings;
  account: Account;
  membership: Membership;
}

function clone<T>(v: T): T {
  // undefined（削除などの戻り値）は JSON にできないのでそのまま返す
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

function sampleState(): UserState {
  return {
    schema: 1,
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

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 保存の容量を超えたときなどに投げる */
export class StorageFullError extends Error {
  constructor() {
    super('端末の保存容量の上限に達しました（プロトタイプは画像を端末の中に保存しています）');
  }
}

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
function inPref(query: DirectoryQuery | undefined, prefectureId: string): boolean {
  const p = query?.prefectureId;
  return !p || p === 'all' || p === prefectureId;
}
const byKana = <T extends { kana: string }>(a: T, b: T) => a.kana.localeCompare(b.kana, 'ja');

/** 通信のあるサービスに近づけるため、少しだけ待つ（0 で待たない） */
function delay<T>(v: T, ms: number): Promise<T> {
  return ms > 0 ? new Promise((r) => setTimeout(() => r(v), ms)) : Promise.resolve(v);
}

export function createMockRepositories(opts: { storage?: KeyValueStorage; latencyMs?: number } = {}): Repositories {
  const storage = opts.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const latency = opts.latencyMs ?? 0;

  function load(): UserState {
    if (!storage) return sampleState();
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      const s = sampleState();
      save(s);
      return s;
    }
    try {
      const s = JSON.parse(raw) as UserState;
      if (s.schema !== 1) throw new Error('schema');
      return { ...sampleState(), ...s, settings: { ...DEFAULT_SETTINGS, ...s.settings, notifications: { ...DEFAULT_SETTINGS.notifications, ...s.settings?.notifications } } };
    } catch {
      const s = sampleState();
      save(s);
      return s;
    }
  }
  function save(s: UserState): void {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch (e) {
      if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)) throw new StorageFullError();
      throw e;
    }
  }
  let state = load();
  function mutate<R>(fn: (s: UserState) => R): R {
    const next = clone(state);
    const r = fn(next);
    save(next); // 保存に失敗したら state は変えない
    state = next;
    return r;
  }
  const ok = <T>(v: T) => delay(clone(v), latency);

  const groupName = new Map(GROUPS.map((g) => [g.id, g.name]));

  const repos: Repositories = {
    directory: {
      listGroups: (q) => ok(GROUPS.filter((g) => inPref(q, g.prefectureId) && matches(q?.q, g.name, g.kana, ...g.genres)).sort(byKana)),
      getGroup: (id) => ok(GROUPS.find((g) => g.id === id)),
      listMembers: (q) =>
        ok(
          MEMBERS.filter((m) => {
            if (q?.groupId && m.groupId !== q.groupId) return false;
            if (!q?.includeGraduated && m.status === 'graduated') return false;
            const g = GROUPS.find((x) => x.id === m.groupId);
            if (g && !inPref(q, g.prefectureId)) return false;
            return matches(q?.q, m.name, m.kana, groupName.get(m.groupId), m.color.name);
          }).sort(byKana),
        ),
      getMember: (id) => ok(MEMBERS.find((m) => m.id === id)),
      listAgencies: (q) => ok(AGENCIES.filter((a) => inPref(q, a.prefectureId) && matches(q?.q, a.name, a.kana)).sort(byKana)),
      getAgency: (id) => ok(AGENCIES.find((a) => a.id === id)),
      listVenues: (q) => ok(VENUES.filter((v) => inPref(q, v.prefectureId) && matches(q?.q, v.name, v.kana, v.city)).sort(byKana)),
      getVenue: (id) => ok(VENUES.find((v) => v.id === id)),
    },

    content: {
      listNews: (o) => {
        let list = [...NEWS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
        if (o?.groupIds?.length || o?.memberIds?.length) {
          const gs = new Set(o.groupIds ?? []);
          const ms = new Set(o.memberIds ?? []);
          list = list.filter((n) => n.groupIds.some((g) => gs.has(g)) || n.memberIds.some((m) => ms.has(m)));
        }
        return ok(o?.limit ? list.slice(0, o.limit) : list);
      },
      getNews: (id) => ok(NEWS.find((n) => n.id === id)),
      listFeatures: () => ok([...FEATURES].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))),
      getFeature: (id) => ok(FEATURES.find((f) => f.id === id)),
    },

    oshi: {
      list: () => ok(state.oshi),
      find: (t, id) => ok(state.oshi.find((o) => o.targetType === t && o.targetId === id)),
      upsert: (targetType, targetId, level) =>
        ok(
          mutate((s) => {
            if (level === 'main') for (const o of s.oshi) if (o.level === 'main' && o.targetType === targetType) o.level = 'oshi';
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
      list: (o) =>
        ok(
          state.chekis
            .filter((c) => (!o?.memberId || c.memberIds.includes(o.memberId)) && (!o?.recordId || c.recordId === o.recordId))
            .sort((a, b) => b.takenOn.localeCompare(a.takenOn) || b.createdAt.localeCompare(a.createdAt)),
        ),
      get: (id) => ok(state.chekis.find((c) => c.id === id)),
      create: (input: NewCheki) =>
        ok(
          mutate((s) => {
            const c: Cheki = { ...input, id: newId('cheki'), createdAt: now() };
            s.chekis.push(c);
            return c;
          }),
        ),
      update: (id, patch) =>
        ok(
          mutate((s) => {
            const c = s.chekis.find((x) => x.id === id);
            if (!c) throw new Error('チェキが見つかりません');
            Object.assign(c, patch);
            return c;
          }),
        ),
      remove: (id) => ok(mutate((s) => void (s.chekis = s.chekis.filter((c) => c.id !== id)))),
    },

    activity: {
      listRecords: (o) =>
        ok(state.records.filter((r) => (!o?.from || r.date >= o.from) && (!o?.to || r.date <= o.to)).sort((a, b) => b.date.localeCompare(a.date))),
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
      saveProfile: (p) => ok(mutate((s) => (s.profile = clone(p)))),
      getSettings: () => ok(state.settings),
      saveSettings: (v) => ok(mutate((s) => (s.settings = clone(v)))),
      getAccount: () => ok(state.account),
      getMembership: () => ok(state.membership),
      exportAll: () => ok(JSON.stringify({ app: 'oshilog97', exportedAt: now(), ...state }, null, 2)),
      reset: (mode) =>
        ok(
          mutate((s) => {
            const fresh = mode === 'sample' ? sampleState() : emptyState(s.settings);
            if (mode === 'sample') fresh.settings = s.settings; // 見た目の設定は残す
            Object.assign(s, fresh);
          }),
        ),
    },
  };
  return repos;
}
