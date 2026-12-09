import type { ISODate } from './types';

/**
 * 「今日」。画面の確認とテストで日付を固定できるよう、ここだけで決める。
 * URL の ?now=YYYY-MM-DD があればその日を使う。
 */
let fixedToday: ISODate | null = null;

export function setFixedToday(d: ISODate | null): void {
  fixedToday = d;
}

export function todayISO(): ISODate {
  if (fixedToday) return fixedToday;
  return toISO(new Date());
}

export function toISO(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  const ms = parseISO(b).getTime() - parseISO(a).getTime();
  return Math.round(ms / 86400000);
}

export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function weekdayOf(s: ISODate): string {
  return WEEKDAYS[parseISO(s).getDay()] ?? '';
}

/** 2026.12.09（水） */
export function formatDateDot(s: ISODate, withWeekday = true): string {
  const [y, m, d] = s.split('-');
  return `${y}.${m}.${d}${withWeekday ? `（${weekdayOf(s)}）` : ''}`;
}

/** 12月9日 */
export function formatMonthDay(month: number, day: number): string {
  return `${month}月${day}日`;
}

export function yearMonth(s: ISODate): string {
  return s.slice(0, 7);
}

/** 次の誕生日まで何日か（今日なら 0） */
export function daysUntilBirthday(today: ISODate, month: number, day: number): number {
  const t = parseISO(today);
  let next = new Date(t.getFullYear(), month - 1, day);
  if (next.getTime() < t.getTime()) next = new Date(t.getFullYear() + 1, month - 1, day);
  return Math.round((next.getTime() - t.getTime()) / 86400000);
}

/** その月のカレンダー（6週 × 7日）。範囲外の日は null */
export function monthMatrix(year: number, month: number, weekStart: 'sun' | 'mon'): (ISODate | null)[][] {
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const offset = (first.getDay() - (weekStart === 'mon' ? 1 : 0) + 7) % 7;
  const cells: (ISODate | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(toISO(new Date(year, month - 1, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (ISODate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
