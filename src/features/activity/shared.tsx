/** 推し活タブの中だけで使う小さな部品と読み込み */
import { useCallback, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Icon } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { parseISO, weekdayOf } from '../../domain/date';
import { yen } from '../../domain/format';
import type { AttendanceRecord, Cheki, Expense, ID, OshiEntry } from '../../domain/types';
import s from './activity.module.css';

export interface ActivityData {
  records: AttendanceRecord[];
  expenses: Expense[];
  oshi: OshiEntry[];
  /** アルバムのチェキ（記録につながっていない分の枚数・金額も集計に入れるため） */
  chekis: Cheki[];
}

/** 参戦記録・支出・推し登録・アルバムをまとめて読む。画面に出す名前もまとめて引いておく */
export function useActivityData() {
  const dir = useDirectoryIndex();
  return useQuery<ActivityData>(
    async (r) => {
      const [records, expenses, oshi, chekis] = await Promise.all([r.activity.listRecords(), r.activity.listExpenses(), r.oshi.list(), r.cheki.list()]);
      const groupIds = new Set<ID>();
      const memberIds = new Set<ID>();
      const venueIds = new Set<ID>();
      for (const x of records) {
        x.groupIds.forEach((id) => groupIds.add(id));
        x.memberIds.forEach((id) => memberIds.add(id));
        x.chekiShots.forEach((e) => e.memberIds.forEach((id) => memberIds.add(id)));
        if (x.venueId) venueIds.add(x.venueId);
      }
      for (const e of expenses) {
        if (e.groupId) groupIds.add(e.groupId);
        if (e.memberId) memberIds.add(e.memberId);
      }
      for (const o of oshi) (o.targetType === 'member' ? memberIds : groupIds).add(o.targetId);
      for (const c of chekis) c.memberIds.forEach((id) => memberIds.add(id));
      try {
        // 1件ずつ引きに行かないよう、まとめて引いて覚えておく
        dir.prime(await r.directory.getMany({ groupIds: [...groupIds], memberIds: [...memberIds], venueIds: [...venueIds] }));
      } catch {
        /* 名前は表示のときに引き直す */
      }
      return { records, expenses, oshi, chekis };
    },
    [],
    ['activity', 'oshi', 'cheki'],
  );
}

/** 記録ごとの、アルバムでつないだチェキの枚数 */
export function linkedChekiCounts(chekis: Cheki[]): Map<ID, number> {
  const m = new Map<ID, number>();
  for (const c of chekis) if (c.recordId) m.set(c.recordId, (m.get(c.recordId) ?? 0) + 1);
  return m;
}

/** URL の ?… を一部だけ書きかえる（履歴は増やさない） */
export function useParamState() {
  const [params, setParams] = useSearchParams();
  const setParam = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      setParams(next, { replace: true });
    },
    [params, setParams],
  );
  return [params, setParam] as const;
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

/** 一覧のイベント名（2行まで出し、それより長いときだけ省く） */
export function TwoLines({ children }: { children: ReactNode }) {
  return <span className={s.twoLines}>{children}</span>;
}

/** 画面でいちばん大事な金額（アクセント色はここだけ）。to があれば、数字そのものが支出の一覧などへの入口になる */
export function HeroTotal({ label, value, to, toText }: { label: string; value: number; to?: string; toText?: string }) {
  const body = (
    <>
      <span className={s.hero1Label}>{label}</span>
      <span className={`${s.hero1Value} num`}>{yen(value)}</span>
    </>
  );
  if (!to) return <div className={s.hero1}>{body}</div>;
  return (
    <Link to={to} className={s.hero1} data-link="">
      {body}
      <span className={s.hero1More}>
        {toText}
        <Icon name="chevron" size={16} />
      </span>
    </Link>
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
