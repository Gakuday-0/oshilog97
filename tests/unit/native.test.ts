import { expect, it } from 'vitest';
import { reminders } from '../../src/lib/notifications';
import { DEFAULT_SETTINGS } from '../../src/domain/defaults';
import { PREFECTURES, REGIONS } from '../../src/domain/area';
import { MEMBERS } from '../../src/data/mock/seedDirectory';

it('年をまたぐ誕生日の1週間前と当日を予約する', () => {
  const items = reminders(DEFAULT_SETTINGS.notifications, [{ ...MEMBERS[0]!, birthday: { month: 1, day: 2 } }], new Date(2026, 11, 10));
  expect(items.map((x) => x.schedule!.at)).toEqual([new Date(2026, 11, 26, 9), new Date(2027, 0, 2, 9)]);
});
it('47都道府県にそれぞれ選べる地方がある', () => {
  expect(new Set(PREFECTURES.map((x) => x.id)).size).toBe(47);
  expect(PREFECTURES.every((x) => REGIONS.some((y) => y.available && y.id === x.regionId))).toBe(true);
});
