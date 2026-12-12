import type { Prefecture, Region } from './types';

export const REGIONS: readonly Region[] = [
  { id: 'tokai', name: '東海', available: true },
  { id: 'hokkaido', name: '北海道', available: true },
  { id: 'tohoku', name: '東北', available: true },
  { id: 'kanto', name: '関東', available: true },
  { id: 'koshinetsu', name: '甲信越', available: true },
  { id: 'hokuriku', name: '北陸', available: true },
  { id: 'kansai', name: '関西', available: true },
  { id: 'chugoku', name: '中国', available: true },
  { id: 'shikoku', name: '四国', available: true },
  { id: 'kyushu', name: '九州・沖縄', available: true },
];

export const PREFECTURES: readonly Prefecture[] = [
  { id: 'aichi', name: '愛知', regionId: 'tokai' },
  { id: 'gifu', name: '岐阜', regionId: 'tokai' },
  { id: 'mie', name: '三重', regionId: 'tokai' },
  { id: 'shizuoka', name: '静岡', regionId: 'tokai' },
  { id: 'hokkaido', name: '北海道', regionId: 'hokkaido' },
  { id: 'aomori', name: '青森', regionId: 'tohoku' },
  { id: 'iwate', name: '岩手', regionId: 'tohoku' },
  { id: 'miyagi', name: '宮城', regionId: 'tohoku' },
  { id: 'akita', name: '秋田', regionId: 'tohoku' },
  { id: 'yamagata', name: '山形', regionId: 'tohoku' },
  { id: 'fukushima', name: '福島', regionId: 'tohoku' },
  { id: 'ibaraki', name: '茨城', regionId: 'kanto' },
  { id: 'tochigi', name: '栃木', regionId: 'kanto' },
  { id: 'gunma', name: '群馬', regionId: 'kanto' },
  { id: 'saitama', name: '埼玉', regionId: 'kanto' },
  { id: 'chiba', name: '千葉', regionId: 'kanto' },
  { id: 'tokyo', name: '東京', regionId: 'kanto' },
  { id: 'kanagawa', name: '神奈川', regionId: 'kanto' },
  { id: 'niigata', name: '新潟', regionId: 'koshinetsu' },
  { id: 'yamanashi', name: '山梨', regionId: 'koshinetsu' },
  { id: 'nagano', name: '長野', regionId: 'koshinetsu' },
  { id: 'toyama', name: '富山', regionId: 'hokuriku' },
  { id: 'ishikawa', name: '石川', regionId: 'hokuriku' },
  { id: 'fukui', name: '福井', regionId: 'hokuriku' },
  { id: 'shiga', name: '滋賀', regionId: 'kansai' },
  { id: 'kyoto', name: '京都', regionId: 'kansai' },
  { id: 'osaka', name: '大阪', regionId: 'kansai' },
  { id: 'hyogo', name: '兵庫', regionId: 'kansai' },
  { id: 'nara', name: '奈良', regionId: 'kansai' },
  { id: 'wakayama', name: '和歌山', regionId: 'kansai' },
  { id: 'tottori', name: '鳥取', regionId: 'chugoku' },
  { id: 'shimane', name: '島根', regionId: 'chugoku' },
  { id: 'okayama', name: '岡山', regionId: 'chugoku' },
  { id: 'hiroshima', name: '広島', regionId: 'chugoku' },
  { id: 'yamaguchi', name: '山口', regionId: 'chugoku' },
  { id: 'tokushima', name: '徳島', regionId: 'shikoku' },
  { id: 'kagawa', name: '香川', regionId: 'shikoku' },
  { id: 'ehime', name: '愛媛', regionId: 'shikoku' },
  { id: 'kochi', name: '高知', regionId: 'shikoku' },
  { id: 'fukuoka', name: '福岡', regionId: 'kyushu' },
  { id: 'saga', name: '佐賀', regionId: 'kyushu' },
  { id: 'nagasaki', name: '長崎', regionId: 'kyushu' },
  { id: 'kumamoto', name: '熊本', regionId: 'kyushu' },
  { id: 'oita', name: '大分', regionId: 'kyushu' },
  { id: 'miyazaki', name: '宮崎', regionId: 'kyushu' },
  { id: 'kagoshima', name: '鹿児島', regionId: 'kyushu' },
  { id: 'okinawa', name: '沖縄', regionId: 'kyushu' },
];

export function prefectureName(id: string | undefined): string {
  return PREFECTURES.find((p) => p.id === id)?.name ?? '—';
}

export function regionOf(id: string | undefined): Region {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0]!;
}
export function prefecturesOf(regionId: string): Prefecture[] {
  return PREFECTURES.filter((p) => p.regionId === regionId);
}
