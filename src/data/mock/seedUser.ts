/** ユーザーの記録の見本（推し登録・参戦記録・支出・チェキ・プロフィール・設定） */
import type { ChekiShot, AttendanceRecord, Cheki, ChekiKind, Expense, OshiEntry, UserProfile } from '../../domain/types';

const T = '2026-12-01T00:00:00+09:00';

export const SAMPLE_OSHI: OshiEntry[] = [
  { id: 'o1', targetType: 'member', targetId: 'm101', level: 'main', since: '2023-06-01', createdAt: T },
  { id: 'o2', targetType: 'member', targetId: 'm203', level: 'oshi', since: '2025-01-25', createdAt: T },
  { id: 'o3', targetType: 'member', targetId: 'm302', level: 'interested', createdAt: T },
  { id: 'o4', targetType: 'group', targetId: 'g1', level: 'oshi', since: '2023-06-01', createdAt: T },
];

type R = [id: string, date: string, title: string, venueId: string, groupIds: string[], memberIds: string[], ticket: number, chekiCount: number, chekiYen: number, goods: number, transport: number, drink: number, memo?: string];
const ROWS: R[] = [
  ['r01', '2025-11-16', 'あおぞらメトロノーム 定期公演 vol.20', 'v1', ['g1'], ['m101'], 2500, 3, 4500, 0, 840, 600],
  ['r02', '2025-12-14', '天野そら生誕祭 2025', 'v1', ['g1'], ['m101'], 3500, 5, 7500, 3000, 840, 600, '生誕Tシャツを買った。'],
  ['r03', '2025-12-27', '年末合同ライブ「冬至」', 'v4', ['g1', 'g2', 'g4'], ['m101'], 3500, 3, 4500, 0, 840, 600],
  ['r04', '2026-01-11', 'あおぞらメトロノーム 新春定期公演', 'v1', ['g1'], ['m101'], 2500, 3, 4500, 0, 840, 600],
  ['r05', '2026-01-25', '対バン「Monday Night」', 'v3', ['g2', 'g1'], ['m203'], 3000, 2, 2000, 0, 520, 600, 'るかちゃんと初めてチェキを撮った。'],
  ['r06', '2026-02-14', 'バレンタイン合同ライブ', 'v4', ['g1', 'g3', 'g4'], ['m101'], 3500, 4, 6000, 2000, 840, 600, 'タオルを買った。'],
  ['r07', '2026-03-08', 'あおぞらメトロノーム 定期公演 vol.27', 'v1', ['g1'], ['m101'], 2500, 3, 4500, 0, 840, 600],
  ['r08', '2026-03-29', 'NEON LANTERN 1st Anniversary', 'v6', ['g3'], ['m302'], 4000, 2, 3000, 3500, 840, 600],
  ['r09', '2026-04-19', '春の対バン「さくらどき」', 'v2', ['g1', 'g2', 'g5'], ['m101'], 2800, 4, 6000, 0, 840, 600],
  ['r10', '2026-05-05', '柳ヶ瀬すぴか 主催ライブ（遠征）', 'v7', ['g6', 'g1'], ['m101'], 2500, 2, 3000, 0, 1680, 600, '岐阜まで名鉄で。'],
  ['r11', '2026-05-24', 'あおぞらメトロノーム 定期公演 vol.29', 'v1', ['g1'], ['m101'], 2500, 3, 4500, 1500, 840, 600],
  ['r12', '2026-06-14', '月曜日のプリズム 定期公演', 'v3', ['g2'], ['m203'], 2500, 3, 3000, 0, 520, 600],
  ['r13', '2026-07-12', '夏の合同ライブ「SUMMER LOOP」', 'v4', ['g1', 'g3', 'g4', 'g2'], ['m101'], 4000, 5, 7500, 3000, 840, 600],
  ['r14', '2026-07-26', 'いせのうみ。主催ライブ（遠征）', 'v8', ['g7', 'g1'], ['m101'], 3000, 2, 3000, 0, 2200, 600],
  ['r15', '2026-08-08', '白鳥かのん生誕祭', 'v1', ['g1'], ['m104'], 3500, 2, 3000, 0, 840, 600],
  ['r16', '2026-08-30', 'あおぞらメトロノーム 定期公演 vol.32', 'v1', ['g1'], ['m101'], 2500, 4, 6000, 0, 840, 600],
  ['r17', '2026-09-20', '鉄塔シンフォニア 対バン', 'v5', ['g4', 'g1'], ['m101'], 3000, 2, 3000, 0, 840, 600],
  ['r18', '2026-10-11', 'あおぞらメトロノーム 定期公演 vol.34', 'v1', ['g1'], ['m101'], 2500, 3, 4500, 2500, 840, 600],
  ['r19', '2026-10-31', 'ハロウィン合同ライブ', 'v6', ['g1', 'g2', 'g3'], ['m101', 'm203'], 4000, 5, 7500, 0, 840, 600, '仮装チェキ。'],
  ['r20', '2026-11-15', '月曜日のプリズム 3周年', 'v3', ['g2'], ['m203'], 3500, 3, 3000, 4000, 520, 600],
  ['r21', '2026-11-29', 'あおぞらメトロノーム 定期公演 vol.36', 'v1', ['g1'], ['m101'], 2500, 4, 6000, 0, 840, 600],
  ['r22', '2026-12-06', '冬の対バン「White Signal」', 'v4', ['g1', 'g2', 'g4'], ['m101'], 3000, 4, 6000, 0, 840, 600],
];

/** 2人以上を推した日のメンバー別の枚数（それ以外は推したメンバー1人に全部） */
/** チェキの内訳の見本。r19 は「そら2枚・るか1枚・2人で写った1枚」＋メンバー未設定1枚（合計5枚） */
const SHOTS: Record<string, ChekiShot[]> = {
  r19: [
    { memberIds: ['m101'], count: 2 },
    { memberIds: ['m203'], count: 1 },
    { memberIds: ['m101', 'm203'], count: 1 },
  ],
};

export const SAMPLE_RECORDS: AttendanceRecord[] = ROWS.map(([id, date, title, venueId, groupIds, memberIds, ticketYen, chekiCount, chekiYen, goodsYen, transportYen, drink, memo]) => ({
  id, date, title, venueId, groupIds, memberIds, ticketYen, chekiCount, chekiYen, goodsYen, transportYen,
  chekiShots: SHOTS[id] ?? (memberIds.length === 1 && chekiCount > 0 ? [{ memberIds: [memberIds[0]!], count: chekiCount }] : []),
  otherYen: drink,
  memo: memo ? `${memo}（ドリンク代 ¥${drink} は「その他」）` : `ドリンク代 ¥${drink} は「その他」`,
  createdAt: `${date}T23:00:00+09:00`,
}));

export const SAMPLE_EXPENSES: Expense[] = [
  { id: 'e01', date: '2026-02-01', category: 'online', title: '通販：1stミニアルバム', amountYen: 2500, groupId: 'g1', memo: '', createdAt: T },
  { id: 'e02', date: '2026-04-10', category: 'online', title: 'オンラインチェキ（天野そら）', amountYen: 3000, memberId: 'm101', memo: '', createdAt: T },
  { id: 'e03', date: '2026-06-01', category: 'online', title: '配信ライブの視聴', amountYen: 1500, groupId: 'g2', memo: '', createdAt: T },
  { id: 'e04', date: '2026-08-01', category: 'gift', title: '白鳥かのん生誕祭 フラワースタンド企画', amountYen: 3000, memberId: 'm104', memo: '有志の企画に参加', createdAt: T },
  { id: 'e05', date: '2026-09-10', category: 'goods', title: '通販：缶バッジ', amountYen: 1200, groupId: 'g1', memo: '', createdAt: T },
  { id: 'e06', date: '2026-11-20', category: 'online', title: 'オンラインサイン会', amountYen: 2000, memberId: 'm203', memo: '', createdAt: T },
  { id: 'e07', date: '2026-12-01', category: 'gift', title: '天野そら生誕祭 企画の参加費', amountYen: 5000, memberId: 'm101', memo: '', createdAt: T },
  { id: 'e08', date: '2026-12-05', category: 'other', title: 'ペンライトの電池', amountYen: 800, memo: '', createdAt: T },
];

type CK = [id: string, recordId: string, memberIds: string[], kind: ChekiKind, priceYen: number, memo: string, tags: string[]];
const CK_ROWS: CK[] = [
  ['c01', 'r22', ['m101'], 'two_shot', 1500, '冬の衣装。手でハートを半分ずつ。', ['冬衣装']],
  ['c02', 'r22', ['m101'], 'solo', 1500, 'サイン：「また来てね」', []],
  ['c03', 'r21', ['m101'], 'two_shot', 1500, '', ['定期公演']],
  ['c04', 'r20', ['m203'], 'two_shot', 1000, '3周年の記念フレーム。', ['周年']],
  ['c05', 'r19', ['m101', 'm203'], 'group', 2000, 'ハロウィン。そらは魔女、るかは猫。', ['仮装']],
  ['c06', 'r19', ['m101'], 'two_shot', 1500, '', ['仮装']],
  ['c07', 'r18', ['m101'], 'solo', 1500, '', ['定期公演']],
  ['c08', 'r16', ['m101'], 'two_shot', 1500, '夏の終わり。', []],
  ['c09', 'r13', ['m101'], 'two_shot', 1500, '浴衣衣装。', ['夏']],
  ['c10', 'r08', ['m302'], 'two_shot', 1500, 'はじめてのMIOちゃん。', []],
  ['c11', 'r05', ['m203'], 'two_shot', 1000, 'るかちゃんと初チェキ。', ['初']],
  ['c12', 'r02', ['m101'], 'two_shot', 1500, '生誕祭 2025。', ['生誕祭']],
];
const RECORD_BY_ID = new Map(SAMPLE_RECORDS.map((r) => [r.id, r]));
export const SAMPLE_CHEKIS: Cheki[] = CK_ROWS.map(([id, recordId, memberIds, kind, priceYen, memo, tags]) => {
  const r = RECORD_BY_ID.get(recordId)!;
  return {
    id,
    imageKey: `placeholder:${id}`,
    memberIds,
    groupId: undefined,
    takenOn: r.date,
    eventName: r.title,
    venueId: r.venueId,
    recordId,
    kind,
    priceYen,
    memo,
    tags,
    createdAt: `${r.date}T23:30:00+09:00`,
  };
});

export const SAMPLE_PROFILE: UserProfile = {
  nickname: 'ゲストさん',
  handle: 'guest_oshi',
  bio: '栄の定期公演によく行きます。',
  prefectureId: 'aichi',
  otakuSince: '2023-06-01',
  avatarColor: '#2A55D4',
  isSample: true,
};

export const EMPTY_PROFILE: UserProfile = {
  nickname: 'ゲストさん',
  handle: '',
  bio: '',
  avatarColor: '#111111',
};

export { DEFAULT_SETTINGS } from '../../domain/defaults';
