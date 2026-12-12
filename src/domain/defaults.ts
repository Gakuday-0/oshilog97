import type { AppSettings } from './types';

/** 設定の初期値（データの実装によらない） */
export const DEFAULT_SETTINGS: AppSettings = {
  regionId: 'tokai',
  theme: { base: 'light', accent: 'mono' },
  textSize: 'standard',
  weekStart: 'sun',
  notifications: { birthday: true, news: true, feature: false, recordReminder: false, reminderTime: '21:00' },
  defaultPrefectureId: 'all',
};
