/**
 * データの取り出し口（リポジトリ）の約束ごと。
 *
 * 画面はこのインターフェースだけを使い、仮データや Supabase を直接触らない。
 * いまの実装は data/mock（端末の中だけ）。Supabase に移すときは、
 * 同じインターフェースを data/supabase に実装して RepositoryProvider で差し替える。
 *
 * すべて Promise を返す（通信する実装に差し替えても画面を直さなくてよいように）。
 */
import type {
  Account,
  Agency,
  AppSettings,
  AttendanceRecord,
  Cheki,
  Expense,
  Feature,
  Group,
  ID,
  Member,
  Membership,
  NewsItem,
  OshiEntry,
  OshiLevel,
  OshiTargetType,
  UserProfile,
  Venue,
} from '../domain/types';

export interface DirectoryQuery {
  q?: string;
  prefectureId?: string | 'all';
}

/** 名鑑（グループ・メンバー・事務所・ライブハウス）。読み取りだけ */
export interface DirectoryRepository {
  listGroups(query?: DirectoryQuery): Promise<Group[]>;
  getGroup(id: ID): Promise<Group | undefined>;
  listMembers(query?: DirectoryQuery & { groupId?: ID; includeGraduated?: boolean }): Promise<Member[]>;
  getMember(id: ID): Promise<Member | undefined>;
  listAgencies(query?: DirectoryQuery): Promise<Agency[]>;
  getAgency(id: ID): Promise<Agency | undefined>;
  listVenues(query?: DirectoryQuery): Promise<Venue[]>;
  getVenue(id: ID): Promise<Venue | undefined>;
}

/** ニュース・特集。読み取りだけ */
export interface ContentRepository {
  listNews(opts?: { limit?: number; groupIds?: ID[]; memberIds?: ID[] }): Promise<NewsItem[]>;
  getNews(id: ID): Promise<NewsItem | undefined>;
  listFeatures(): Promise<Feature[]>;
  getFeature(id: ID): Promise<Feature | undefined>;
}

/** 推し登録 */
export interface OshiRepository {
  list(): Promise<OshiEntry[]>;
  find(targetType: OshiTargetType, targetId: ID): Promise<OshiEntry | undefined>;
  /** 登録または段階の変更。最推し（main）は1人だけなので、ほかの main は oshi に下げる */
  upsert(targetType: OshiTargetType, targetId: ID, level: OshiLevel): Promise<OshiEntry>;
  remove(id: ID): Promise<void>;
}

export type NewCheki = Omit<Cheki, 'id' | 'createdAt'>;
export interface ChekiRepository {
  list(opts?: { memberId?: ID; recordId?: ID }): Promise<Cheki[]>;
  get(id: ID): Promise<Cheki | undefined>;
  create(input: NewCheki): Promise<Cheki>;
  update(id: ID, patch: Partial<NewCheki>): Promise<Cheki>;
  remove(id: ID): Promise<void>;
}

export type NewRecord = Omit<AttendanceRecord, 'id' | 'createdAt'>;
export type NewExpense = Omit<Expense, 'id' | 'createdAt'>;
export interface ActivityRepository {
  listRecords(opts?: { from?: string; to?: string }): Promise<AttendanceRecord[]>;
  getRecord(id: ID): Promise<AttendanceRecord | undefined>;
  createRecord(input: NewRecord): Promise<AttendanceRecord>;
  updateRecord(id: ID, patch: Partial<NewRecord>): Promise<AttendanceRecord>;
  removeRecord(id: ID): Promise<void>;
  listExpenses(opts?: { from?: string; to?: string }): Promise<Expense[]>;
  getExpense(id: ID): Promise<Expense | undefined>;
  createExpense(input: NewExpense): Promise<Expense>;
  updateExpense(id: ID, patch: Partial<NewExpense>): Promise<Expense>;
  removeExpense(id: ID): Promise<void>;
}

export interface UserRepository {
  getProfile(): Promise<UserProfile>;
  saveProfile(p: UserProfile): Promise<UserProfile>;
  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<AppSettings>;
  getAccount(): Promise<Account>;
  getMembership(): Promise<Membership>;
  /** 端末の中の記録を JSON にまとめる（バックアップ用） */
  exportAll(): Promise<string>;
  /** 仮データに戻す／空にする */
  reset(mode: 'sample' | 'empty'): Promise<void>;
}

export interface Repositories {
  directory: DirectoryRepository;
  content: ContentRepository;
  oshi: OshiRepository;
  cheki: ChekiRepository;
  activity: ActivityRepository;
  user: UserRepository;
}
