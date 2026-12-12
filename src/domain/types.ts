/**
 * 推しLOG97 のデータの形（エンティティ）。
 * Supabase に移すときは、この形をテーブルの1行に対応させる（src/data/supabase/README.md）。
 * 日付は 'YYYY-MM-DD'、日時は ISO 8601 の文字列で持つ。金額は円の整数。
 */

export type ID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string;

/* ---------- 地域（全国展開を見越して、地方 → 都道府県の2段） ---------- */
export interface Region {
  id: string; // 'tokai' など
  name: string; // '東海'
  available: boolean; // 掲載中か（東海だけ true）
}
export interface Prefecture {
  id: string; // 'aichi'
  name: string; // '愛知'
  regionId: string;
}

/* ---------- 名鑑 ---------- */
export type LinkKind = 'website' | 'x' | 'instagram' | 'tiktok' | 'youtube' | 'shop' | 'other';
export interface OfficialLink {
  kind: LinkKind;
  url: string;
  label?: string;
}

export interface MemberColor {
  name: string; // '赤' など（推しカラーのテーマにも使う）
  hex: string;
}

export interface Agency {
  id: ID;
  name: string;
  kana: string;
  prefectureId: string;
  address: string;
  foundedYear?: number;
  description: string;
  links: OfficialLink[];
}

export type GroupStatus = 'active' | 'hiatus' | 'disbanded';
export interface Group {
  id: ID;
  name: string;
  kana: string;
  agencyId?: ID;
  /** 本拠地の都道府県 */
  prefectureId: string;
  /** 本拠地のほかによく活動する都道府県（地域の絞り込みでも当たる） */
  activityPrefectureIds?: string[];
  formedOn: ISODate;
  status: GroupStatus;
  genres: string[];
  description: string;
  links: OfficialLink[];
}

export type MemberStatus = 'active' | 'graduated';

/**
 * 所属の履歴（兼任・移籍・再加入に対応する）。
 * 人（Member の id）は変わらず、所属だけが増えたり終わったりする。
 */
export type AffiliationRole = 'member' | 'concurrent' | 'trainee'; // 正規 / 兼任 / 研究生
export interface Affiliation {
  groupId: ID;
  role: AffiliationRole;
  from?: ISODate;
  /** 終わった日。いまも続いていれば無し */
  to?: ISODate;
  /** 終わった理由（卒業・移籍・グループの解散） */
  endReason?: 'graduated' | 'transferred' | 'disbanded';
}

/** 活動名を変えたときの前の名前 */
export interface FormerName {
  name: string;
  kana: string;
  until?: ISODate;
}

export interface Member {
  id: ID;
  /**
   * 代表の所属（いまの所属。どこにも所属していなければ最後の所属）。
   * 一覧の見出しなどに使う。過去の所属は affiliations を見る。
   */
  groupId: ID;
  affiliations: Affiliation[];
  name: string;
  kana: string;
  formerNames?: FormerName[];
  /** 誕生日（月日）。生まれ年は公開されないことが多いので持たない */
  birthday?: { month: number; day: number };
  color: MemberColor;
  joinedOn?: ISODate;
  status: MemberStatus;
  hometown?: string;
  profile: string;
  links: OfficialLink[];
}

export interface Venue {
  id: ID;
  name: string;
  kana: string;
  prefectureId: string;
  city: string;
  address: string;
  capacity?: number;
  access: string;
  description: string;
  links: OfficialLink[];
}

/* ---------- 記事 ---------- */
export type NewsCategory = 'お知らせ' | 'リリース' | 'メンバー' | 'イベント' | '編集部';
export interface NewsItem {
  id: ID;
  title: string;
  publishedAt: ISODateTime;
  category: NewsCategory;
  lead: string;
  body: string[];
  groupIds: ID[];
  memberIds: ID[];
  source: string;
}

export interface Feature {
  id: ID;
  /** 号数などの小さな見出し（例：特集 01） */
  kicker: string;
  title: string;
  subtitle: string;
  publishedAt: ISODateTime;
  sections: { heading: string; body: string[] }[];
  groupIds: ID[];
}

/* ---------- ユーザーの記録 ---------- */
export type OshiLevel = 'main' | 'oshi' | 'interested'; // 最推し / 推し / 気になる
export type OshiTargetType = 'member' | 'group';
export interface OshiEntry {
  id: ID;
  targetType: OshiTargetType;
  targetId: ID;
  level: OshiLevel;
  since?: ISODate;
  createdAt: ISODateTime;
}

export type ChekiKind = 'solo' | 'two_shot' | 'group' | 'sign_only' | 'other';
export interface ChekiEdit {
  rotation: 0 | 90 | 180 | 270;
  brightness: number; // 100 = そのまま
  contrast: number; // 100 = そのまま
  crop: 'original' | 'cheki' | 'square';
  /**
   * 切り抜く位置（中央からのずれ）。x は -1（左いっぱい）〜 1（右いっぱい）、y は -1（上）〜 1（下）。
   * 無ければ中央。回したあとの向きで数える。
   */
  cropOffset?: { x: number; y: number };
}
export interface Cheki {
  id: ID;
  /**
   * 画像の保存場所のキー（表示用の URL ではない）。
   * 端末の中では画像の保管庫（IndexedDB）のキー、Supabase では Storage のパス。
   * 見本の絵は 'placeholder:<id>'。表示用の URL は ChekiRepository.imageUrl() で引く。
   */
  recipe?: ChekiEdit;
  originalKey?: string;
  imageKey: string;
  /** 一覧用の小さい画像のキー（無ければ imageKey を使う） */
  thumbKey?: string;
  memberIds: ID[];
  /** このチェキのグループ（アルバムの見出しなどに使う1つ） */
  groupId?: ID;
  /**
   * 写っているメンバーごとの、撮った日の所属（メンバーの ID → グループの ID）。
   * 2つのグループのメンバーが写ったチェキや、兼任の人のチェキで「どのグループとして写ったか」を残す。
   * Supabase では cheki_members.group_id。無いメンバーは、撮った日の代表の所属（groupOn）で出す。
   */
  memberGroups?: Record<ID, ID>;
  takenOn: ISODate;
  eventName: string;
  venueId?: ID;
  recordId?: ID;
  kind: ChekiKind;
  /**
   * この1枚の金額。参戦記録につながっているときは、記録の「チェキ代」に含まれるので集計に足さない。
   * 記録につながっていないときだけ、支出（チェキ）として集計に入る。
   */
  priceYen?: number;
  /**
   * この1枚の金額のうち、つないだ参戦記録の「チェキ代」に入っている金額（0〜priceYen）。
   * 集計では、入っていない残り（priceYen − includedYen）だけを支出（チェキ）として足す。
   * 無いときは priceYen と同じ（前の版のデータ：つないだチェキの金額は記録に入っているとみなしていた）。
   * 記録につないでいないときは使わない（金額はまるごと支出）。
   */
  includedYen?: number;
  memo: string;
  tags: string[];
  edit?: ChekiEdit;
  createdAt: ISODateTime;
  /** 最後に変えた日時（ほかの画面・端末の変更を上書きしないために使う） */
  updatedAt?: ISODateTime;
}

/** チェキの内訳の1行（同じ顔ぶれで撮った実物の枚数） */
export interface ChekiShot {
  memberIds: ID[];
  count: number;
}

/** 参戦記録（1回のライブ・イベントに行った記録） */
export interface AttendanceRecord {
  id: ID;
  date: ISODate;
  title: string;
  venueId?: ID;
  venueName?: string; // 名鑑にない会場
  /** その日に出演していて、見たグループ（当時の出演者として残す） */
  groupIds: ID[];
  /** その日に特に推したメンバー */
  memberIds: ID[];
  ticketYen: number;
  /** 撮ったチェキの枚数（実物の枚数の合計。内訳とは別に入れる） */
  chekiCount: number;
  /**
   * チェキの内訳。1行＝同じ顔ぶれで撮った実物の枚数。
   * 2人が写った1枚は { memberIds: [A, B], count: 1 }（実物は1枚。A・B それぞれの「延べ枚数」には1枚ずつ入る）。
   * 内訳の合計（実物）は chekiCount を超えない。足りない分は「メンバー未設定」。
   */
  chekiShots: ChekiShot[];
  /**
   * 前の版の内訳（メンバーごとの延べ枚数）で、実物の枚数と合わず内訳に直せなかったもの。
   * 勝手に枚数を増やさないよう、そのまま残して、利用者に内訳を入れ直してもらう（入れ直して保存すると消える）。
   */
  legacyChekiByMember?: { memberId: ID; count: number }[];
  chekiYen: number;
  goodsYen: number;
  transportYen: number;
  otherYen: number;
  memo: string;
  createdAt: ISODateTime;
  updatedAt?: ISODateTime;
}

export type ExpenseCategory = 'ticket' | 'cheki' | 'goods' | 'transport' | 'online' | 'gift' | 'other';
/** 参戦記録に入らない支出（通販・配信・誕生日企画など） */
export interface Expense {
  id: ID;
  date: ISODate;
  category: ExpenseCategory;
  title: string;
  amountYen: number;
  groupId?: ID;
  memberId?: ID;
  memo: string;
  createdAt: ISODateTime;
  updatedAt?: ISODateTime;
}

/* ---------- マイページ ---------- */
export interface UserProfile {
  nickname: string;
  handle: string;
  bio: string;
  prefectureId?: string;
  otakuSince?: ISODate; // 推し活を始めた日
  avatarColor: string;
  /** 見本のプロフィールのまま（まだ自分で編集していない） */
  isSample?: boolean;
}

export interface NotificationSettings {
  birthday: boolean; // 推しの誕生日
  news: boolean; // 推しのニュース
  feature: boolean; // 新しい特集
  recordReminder: boolean; // 記録のつけ忘れ
  reminderTime: string; // 'HH:MM'
}

export interface AppSettings {
  editorial?: boolean;
  /** 見ている地方（いまは東海だけ）。ホームの題字・名鑑の地域の選択肢がこれに合わせて変わる */
  regionId: string;
  theme: { base: 'light' | 'dark'; accent: string };
  textSize: 'standard' | 'large';
  weekStart: 'sun' | 'mon';
  notifications: NotificationSettings;
  /** 名鑑で最初に表示する地域 */
  defaultPrefectureId: string | 'all';
}

export type AccountStatus = 'guest';
export interface Account {
  status: AccountStatus;
  createdAt: ISODateTime;
}

export type MembershipPlan = 'free' | 'premium';
export interface Membership {
  plan: MembershipPlan;
}
