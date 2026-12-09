/** 推し活タブの中だけで使う小さな部品と読み込み */
import { useQuery } from '../../data/RepositoryProvider';
import { parseISO, weekdayOf } from '../../domain/date';
import { yen } from '../../domain/format';
import type { AttendanceRecord, Expense, OshiEntry } from '../../domain/types';
import s from './activity.module.css';

export interface ActivityData {
  records: AttendanceRecord[];
  expenses: Expense[];
  oshi: OshiEntry[];
}

/** 参戦記録・支出・推し登録をまとめて読む */
export function useActivityData() {
  return useQuery<ActivityData>(async (r) => {
    const [records, expenses, oshi] = await Promise.all([r.activity.listRecords(), r.activity.listExpenses(), r.oshi.list()]);
    return { records, expenses, oshi };
  }, []);
}

/** 一覧の左の日付（日にちを大きく、曜日を小さく） */
export function DateBlock({ date }: { date: string }) {
  const d = parseISO(date);
  const wd = weekdayOf(date);
  return (
    <span className={s.dateBlock} aria-hidden data-sun={wd === '日' ? '' : undefined} data-sat={wd === '土' ? '' : undefined}>
      <span className={`${s.dateDay} num`}>{d.getDate()}</span>
      <span className={s.dateWd}>{wd}</span>
    </span>
  );
}

/** 画面でいちばん大事な金額（アクセント色はここだけ） */
export function HeroTotal({ label, value }: { label: string; value: number }) {
  return (
    <div className={s.hero1}>
      <span className={s.hero1Label}>{label}</span>
      <span className={`${s.hero1Value} num`}>{yen(value)}</span>
    </div>
  );
}

/** 'YYYY-MM' を年・月に */
export function parseYm(ym: string | null, fallback: string): { year: number; month: number } {
  const v = ym && /^\d{4}-\d{2}$/.test(ym) ? ym : fallback.slice(0, 7);
  return { year: Number(v.slice(0, 4)), month: Number(v.slice(5, 7)) };
}
export function toYm(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}
export function shiftMonth(year: number, month: number, d: number): { year: number; month: number } {
  const t = year * 12 + (month - 1) + d;
  return { year: Math.floor(t / 12), month: (t % 12) + 1 };
}
