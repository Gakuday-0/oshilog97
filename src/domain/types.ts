/**
 * 推しLOG97 のデータの形（エンティティ）。
 * Supabase に移すときは、この形をテーブルの1行に対応させる（docs/データ設計.md）。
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
  prefectureId: string;
  formedOn: ISODate;
  status: GroupStatus;
  genres: string[];
  description: string;
  links: OfficialLink[];
}

export type MemberStatus = 'active' | 'graduated';
export interface Member {
  id: ID;
  groupId: ID;
  name: string;
  kana: string;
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
}
export interface Cheki {
  id: ID;
  /** 画像。プロトタイプでは data URL。Supabase では Storage のパスにする */
  image: string;
  memberIds: ID[];
  groupId?: ID;
  takenOn: ISODate;
  eventName: string;
  venueId?: ID;
  recordId?: ID;
  kind: ChekiKind;
  priceYen?: number;
  memo: string;
  tags: string[];
  edit?: ChekiEdit;
  createdAt: ISODateTime;
}

/** 参戦記録（1回のライブ・イベントに行った記録） */
export interface AttendanceRecord {
  id: ID;
  date: ISODate;
  title: string;
  venueId?: ID;
  venueName?: string; // 名鑑にない会場
  groupIds: ID[];
  memberIds: ID[]; // その日に特に推したメンバー
  ticketYen: number;
  chekiCount: number;
  chekiYen: number;
  goodsYen: number;
  transportYen: number;
  otherYen: number;
  memo: string;
  createdAt: ISODateTime;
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
}

/* ---------- マイページ ---------- */
export interface UserProfile {
  nickname: string;
  handle: string;
  bio: string;
  prefectureId?: string;
  otakuSince?: ISODate; // 推し活を始めた日
  avatarColor: string;
}

export interface NotificationSettings {
  birthday: boolean; // 推しの誕生日
  news: boolean; // 推しのニュース
  feature: boolean; // 新しい特集
  recordReminder: boolean; // 記録のつけ忘れ
  reminderTime: string; // 'HH:MM'
}

export interface AppSettings {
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
