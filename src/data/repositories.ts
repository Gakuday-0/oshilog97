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
  /** 地方（'tokai' など）。指定すると、その地方の都道府県だけ */
  regionId?: string;
  prefectureId?: string | 'all';
  /** 五十音の行（'あ'・'か'…'わ'・'英数'）。読みの最初の文字で絞る */
  kanaRow?: string;
  /** その事務所のグループだけ（グループの検索で使う） */
  agencyId?: ID;
  /** ページ分け。全国に広げても一度に全部を読まないように */
  limit?: number;
  offset?: number;
}
export type DirectoryKind = 'groups' | 'members' | 'agencies' | 'venues';
export type MemberQuery = DirectoryQuery & {
  /** そのグループのメンバー（includeGraduated のときは卒業・移籍した人も） */
  groupId?: ID;
  includeGraduated?: boolean;
  /** 誕生日が from から days 日以内の人だけ（ホームの誕生日。全員を読まないため） */
  birthdayWithin?: { from: string; days: number };
};

/** ID で一度にまとめて引くときの入れ物 */
export interface DirectoryIds {
  groupIds?: ID[];
  memberIds?: ID[];
  venueIds?: ID[];
  agencyIds?: ID[];
}
export interface DirectoryBatch {
  groups: Group[];
  members: Member[];
  venues: Venue[];
  agencies: Agency[];
}

/** 名鑑（グループ・メンバー・事務所・ライブハウス）。読み取りだけ */
export interface DirectoryRepository {
  listGroups(query?: DirectoryQuery): Promise<Group[]>;
  getGroup(id: ID): Promise<Group | undefined>;
  listMembers(query?: MemberQuery): Promise<Member[]>;
  getMember(id: ID): Promise<Member | undefined>;
  listAgencies(query?: DirectoryQuery): Promise<Agency[]>;
  getAgency(id: ID): Promise<Agency | undefined>;
  listVenues(query?: DirectoryQuery): Promise<Venue[]>;
  getVenue(id: ID): Promise<Venue | undefined>;
  /** 検索に当たる件数（ページ分けの「あと何件」に使う）。limit・offset は見ない */
  count(kind: DirectoryKind, query?: MemberQuery): Promise<number>;
  /** ID でまとめて引く（画面が名鑑の全件を読まなくてよいように） */
  getMany(ids: DirectoryIds): Promise<DirectoryBatch>;
  /** グループごとのいまのメンバー数 */
  memberCounts(groupIds: ID[]): Promise<Record<ID, number>>;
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
  /**
   * 登録または段階の変更。
   * 最推し（main）は「メンバー1人」と「グループ1組」まで。同じ種類のほかの main は oshi に下げる。
   */
  upsert(targetType: OshiTargetType, targetId: ID, level: OshiLevel): Promise<OshiEntry>;
  remove(id: ID): Promise<void>;
}

/** 新しいチェキ（画像の保存場所のキーは窓口が決める） */
export type NewCheki = Omit<Cheki, 'id' | 'createdAt' | 'imageKey' | 'thumbKey'>;
/** 保存する画像（data URL）。thumb は一覧用の小さい画像 */
export interface ChekiImageInput {
  full: string;
  thumb?: string;
}
export interface ChekiListQuery {
  memberId?: ID;
  recordId?: ID;
  /** メンバーが入っていないものだけ */
  noMember?: boolean;
  /** 'YYYY-MM'（撮った月） */
  month?: string;
  year?: number;
  tag?: string;
  /** 参戦記録につながっていないものだけ */
  unlinked?: boolean;
}
export interface ChekiRepository {
  list(opts?: ChekiListQuery): Promise<Cheki[]>;
  get(id: ID): Promise<Cheki | undefined>;
  create(input: NewCheki, image: ChekiImageInput): Promise<Cheki>;
  update(id: ID, patch: Partial<NewCheki>): Promise<Cheki>;
  remove(id: ID): Promise<void>;
  /**
   * 画像のキーから表示用の URL を引く（Supabase では署名つき URL になる）。
   * 見本の絵（'placeholder:'）は undefined を返すので、画面が絵を作る。
   */
  imageUrl(key: string): Promise<string | undefined>;
  /** 使われているタグ（多い順） */
  tags(): Promise<{ tag: string; count: number }[]>;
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

/** 保存データの状態（読み込みに失敗したときに、元のデータを失わないための知らせ） */
export interface StorageStatus {
  /**
   * ok：問題なし
   * corrupt：保存データが壊れていて読めなかった（元のデータは別に保管してある）
   * newer：新しい版のアプリで保存されたデータで、この版では読めない（上書きしない）
   */
  state: 'ok' | 'corrupt' | 'newer';
  /** 保管した元のデータの場所の名前（書き出しで使う） */
  backupKey?: string;
  detectedAt?: string;
}

export interface UserRepository {
  getProfile(): Promise<UserProfile>;
  saveProfile(p: UserProfile): Promise<UserProfile>;
  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<AppSettings>;
  getAccount(): Promise<Account>;
  getMembership(): Promise<Membership>;
  /** 端末の中の記録を JSON にまとめる（書き出し。いまはアプリに戻す機能はない。画像は入らない） */
  exportAll(): Promise<string>;
  getStorageStatus(): Promise<StorageStatus>;
  /** 読めなかった元の保存データをそのまま取り出す（書き出して保管するため） */
  exportBackup(): Promise<string | undefined>;
  /** 知らせを閉じる（保管した元のデータは消さない） */
  dismissStorageIssue(): Promise<void>;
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
