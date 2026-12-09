import type { Prefecture, Region } from './types';

/** 地方。いまは東海だけ掲載。全国展開のときは available を true にしてデータを足す */
export const REGIONS: readonly Region[] = [
  { id: 'tokai', name: '東海', available: true },
  { id: 'kanto', name: '関東', available: false },
  { id: 'kansai', name: '関西', available: false },
  { id: 'kyushu', name: '九州', available: false },
];

export const PREFECTURES: readonly Prefecture[] = [
  { id: 'aichi', name: '愛知', regionId: 'tokai' },
  { id: 'gifu', name: '岐阜', regionId: 'tokai' },
  { id: 'mie', name: '三重', regionId: 'tokai' },
  { id: 'shizuoka', name: '静岡', regionId: 'tokai' },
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
