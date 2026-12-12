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
import type { ChekiMoneyChoices } from '../domain/aggregate';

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
  /** 誕生日がその月（1〜12）の人だけ（誕生日の一覧。月ごとに引く） */
  birthdayMonth?: number;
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
  /**
   * regionId を付けると、その地方のグループ・メンバーのニュースと、グループに関係しないニュースだけ。
   */
  listNews(opts?: { limit?: number; groupIds?: ID[]; memberIds?: ID[]; regionId?: string }): Promise<NewsItem[]>;
  getNews(id: ID): Promise<NewsItem | undefined>;
  listFeatures(opts?: { regionId?: string }): Promise<Feature[]>;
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
export type NewCheki = Omit<Cheki, 'id' | 'createdAt' | 'updatedAt' | 'imageKey' | 'thumbKey' | 'originalKey' | 'recipe'>;
/**
 * 書き換えるときの条件。ifUpdatedAt を付けると、保存されている updatedAt（無ければ createdAt）が同じときだけ書き換え、
 * ちがえば ConflictError を返す（ほかの画面・端末の変更を黙って上書きしない）。
 */
export interface UpdateOptions {
  ifUpdatedAt?: string;
}
/** 保存する画像（data URL）。thumb は一覧用の小さい画像 */
export interface ChekiImageInput {
  recipe?: Cheki['edit'];
  original?: string;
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
  /** ページ分け（アルバムで全部を一度に読まないため） */
  limit?: number;
  offset?: number;
}
/** アルバムの数字と絞り込みの候補（一覧とは別に、数だけを引く） */
export interface ChekiFacets {
  total: number;
  /** メンバーごとの枚数（多い順） */
  members: { memberId: ID; count: number }[];
  /** メンバーが入っていない枚数 */
  noMember: number;
  /** 撮った月ごとの枚数（新しい順。'YYYY-MM'） */
  months: { month: string; count: number }[];
  /** タグごとの枚数（多い順） */
  tags: { tag: string; count: number }[];
}
/**
 * チェキを保存するときの、参戦記録のチェキ代の扱い（画面で選んだもの。無ければ決まりどおり）。
 * 保存では、最新のデータで planChekiMoney（domain/aggregate）を使い、記録のチェキ代とチェキの includedYen を同じ書き込みの中で直す。
 * Supabase では、この計算と書き込みを1つの関数（RPC）の中で行う。
 */
export interface ChekiSaveOptions extends UpdateOptions {
  money?: ChekiMoneyChoices;
}
export interface ChekiRepository {
  list(opts?: ChekiListQuery): Promise<Cheki[]>;
  /** 条件に当たる枚数（limit・offset は見ない） */
  count(opts?: ChekiListQuery): Promise<number>;
  /**
   * メンバーごとの先頭の数枚と枚数を、1回でまとめて引く（アルバムのメンバー別。メンバーの数だけ通信しない）。
   * memberIds に null を入れると「メンバー未設定」。月・タグなどの絞り込みは opts のものを使う。
   * Supabase では1つの関数（RPC）で、メンバーごとに limit 件ずつ（window 関数）と件数を返す。
   */
  byMember(memberIds: (ID | null)[], opts: Omit<ChekiListQuery, 'memberId' | 'noMember' | 'limit' | 'offset'> & { limit: number }): Promise<{ memberId: ID | null; items: Cheki[]; total: number }[]>;
  /** アルバムの数字と絞り込みの候補 */
  facets(): Promise<ChekiFacets>;
  get(id: ID): Promise<Cheki | undefined>;
  /**
   * 追加。画像を先に保管し、記録の保存に失敗したら入れた画像を消す（画像だけが残らないように）。
   */
  create(input: NewCheki, image: ChekiImageInput, opts?: ChekiSaveOptions): Promise<Cheki>;
  replaceImage(id: ID, image: ChekiImageInput, edit: Cheki['edit'], version: string): Promise<void>;
  update(id: ID, patch: Partial<NewCheki>, opts?: ChekiSaveOptions): Promise<Cheki>;
  remove(id: ID): Promise<void>;
  /**
   * 画像のキーから表示用の URL を引く（Supabase では署名つき URL になる）。
   * 見本の絵（'placeholder:'）は undefined を返すので、画面が絵を作る。
   * expiresAt があれば、その時刻を過ぎた URL は使わず引き直す（保存もしない）。
   */
  imageUrl(key: string): Promise<string | undefined>;
  imageUrlWithExpiry?(key: string): Promise<{ url: string; expiresAt?: number } | undefined>;
  /** 使われているタグ（多い順） */
  tags(): Promise<{ tag: string; count: number }[]>;
}

export type NewRecord = Omit<AttendanceRecord, 'id' | 'createdAt' | 'updatedAt'>;
export type NewExpense = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;
export interface ActivityRepository {
  listRecords(opts?: { from?: string; to?: string }): Promise<AttendanceRecord[]>;
  getRecord(id: ID): Promise<AttendanceRecord | undefined>;
  /** 保存の前に値を確かめる（おかしければ ValidationError。内訳の合計が撮影した枚数より多い、など） */
  createRecord(input: NewRecord): Promise<AttendanceRecord>;
  updateRecord(id: ID, patch: Partial<NewRecord>, opts?: UpdateOptions): Promise<AttendanceRecord>;
  removeRecord(id: ID): Promise<void>;
  listExpenses(opts?: { from?: string; to?: string }): Promise<Expense[]>;
  getExpense(id: ID): Promise<Expense | undefined>;
  createExpense(input: NewExpense): Promise<Expense>;
  updateExpense(id: ID, patch: Partial<NewExpense>, opts?: UpdateOptions): Promise<Expense>;
  removeExpense(id: ID): Promise<void>;
}

/** 保存データの状態（読み込みに失敗したときに、元のデータを失わないための知らせ） */
export interface StorageStatus {
  /**
   * ok：問題なし
   * corrupt：保存データが壊れていて読めなかった（元のデータは別に保管してある）
   * newer：新しい版のアプリで保存されたデータで、この版では読めない（上書きしない）
   * partial：読めない行が一部あった（その行だけを外して開いた。元のデータは別に保管してある）
   */
  state: 'ok' | 'corrupt' | 'newer' | 'partial';
  /** partial のとき、外した行の数 */
  dropped?: number;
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
  /** 画像付きの記録を一括で復元する */
  restore(json: string): Promise<void>;
  exportAll(): Promise<string>;
  getStorageStatus(): Promise<StorageStatus>;
  /** 読めなかった元の保存データをそのまま取り出す（書き出して保管するため） */
  exportBackup(): Promise<string | undefined>;
  /** 知らせを閉じる（保管した元のデータは消さない） */
  dismissStorageIssue(): Promise<void>;
  /**
   * 仮データに戻す／空にする。チェキの画像（元の画像・小さい画像）も保管庫から消す。
   * 読めなかった記録を保管しているあいだは、その記録の画像を守るため、いまの記録の画像だけを消す。
   * imagesCleared が false なら、消せなかった画像がある（次に開いたとき、もう一度片付ける）。
   */
  reset(mode: 'sample' | 'empty'): Promise<{ imagesCleared: boolean }>;
  /**
   * 保管している「読めなかった記録」を消す（利用者が書き出し・確認を終えたあと）。
   * 消すと、その記録だけが使っていたチェキの画像も片付けの対象になる。
   */
  discardBackups(): Promise<void>;
  /** 保管している「読めなかった記録」があるか */
  hasBackups(): Promise<boolean>;
  /** 書き込みができる状態か（新しい版のデータを読んだとき・保管に失敗したときは false） */
  isWritable(): Promise<boolean>;
}

export interface Repositories {
  directory: DirectoryRepository;
  content: ContentRepository;
  oshi: OshiRepository;
  cheki: ChekiRepository;
  activity: ActivityRepository;
  user: UserRepository;
}
