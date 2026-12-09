import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import {
  Badge,
  ChipGroup,
  EmptyState,
  HeaderButton,
  Icon,
  LinkButton,
  List,
  ListHeading,
  ListRow,
  Loading,
  Notice,
  Screen,
  Stat,
  StatGrid,
} from '../../components';
import { formatDateDot, todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import { EXPENSE_CATEGORIES, categoryLabel, monthRange, toExpenseLines } from '../../domain/aggregate';
import type { ExpenseCategory } from '../../domain/types';
import { parseYm, shiftMonth, toYm, useActivityData } from './shared';
import s from './activity.module.css';

type Cat = ExpenseCategory | 'all';

/** 支出管理：参戦記録の費用と、ほかの支出を月ごとに1つの一覧で */
export function ExpenseListScreen() {
  const [params, setParams] = useSearchParams();
  const today = todayISO();
  const { year, month } = parseYm(params.get('ym'), today);
  const cat = (params.get('cat') ?? 'all') as Cat;
  const { data } = useActivityData();

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const [from, to] = monthRange(year, month);
  const lines = useMemo(() => {
    if (!data) return [];
    const rs = data.records.filter((r) => r.date >= from && r.date <= to);
    const es = data.expenses.filter((e) => e.date >= from && e.date <= to);
    return toExpenseLines(rs, es);
  }, [data, from, to]);
  const shown = cat === 'all' ? lines : lines.filter((l) => l.category === cat);
  const monthTotal = lines.reduce((a, l) => a + l.amountYen, 0);
  const shownTotal = shown.reduce((a, l) => a + l.amountYen, 0);
  const isLatest = toYm(year, month) >= today.slice(0, 7);

  const byDate = useMemo(() => {
    const m = new Map<string, typeof shown>();
    for (const l of shown) m.set(l.date, [...(m.get(l.date) ?? []), l]);
    return [...m.entries()];
  }, [shown]);

  const move = (d: number) => {
    const n = shiftMonth(year, month, d);
    setParam({ ym: toYm(n.year, n.month) });
  };

  return (
    <Screen title="支出管理" back actions={<HeaderButton icon="plus" label="支出を記録" to="/activity/expenses/new" />}>
      <div className={s.pad}>
        <div className={s.periodNav}>
          <button type="button" className={s.periodBtn} onClick={() => move(-1)} aria-label="前の月">
            <Icon name="back" size={20} />
          </button>
          <p className={s.periodTitle} aria-live="polite">
            <span className="num">{year}</span>年<span className="num">{month}</span>月
          </p>
          <button type="button" className={s.periodBtn} onClick={() => move(1)} disabled={isLatest} aria-label="次の月">
            <Icon name="chevron" size={20} />
          </button>
        </div>

        <StatGrid cols={2}>
          <Stat label="この月の支出" value={yen(monthTotal)} accent />
          <Stat
            label={cat === 'all' ? '件数' : `${categoryLabel(cat)}の合計`}
            value={cat === 'all' ? shown.length : yen(shownTotal)}
            unit={cat === 'all' ? '件' : undefined}
          />
        </StatGrid>

        <div className={s.filterWrap}>
          <ChipGroup<Cat>
            label="分類で絞り込む"
            options={[{ value: 'all', label: 'すべて' }, ...EXPENSE_CATEGORIES.map((c) => ({ value: c.id as Cat, label: c.label }))]}
            value={cat}
            onChange={(v) => setParam({ cat: v === 'all' ? null : v })}
          />
        </div>

        {!data ? (
          <Loading />
        ) : shown.length === 0 ? (
          <EmptyState
            title="この月の支出はありません"
            body={cat === 'all' ? '参戦記録の費用も、ここに自動で並びます。' : `「${categoryLabel(cat as ExpenseCategory)}」の支出はありません。`}
            action={
              <LinkButton to="/activity/expenses/new" icon="plus" variant="secondary">
                支出を記録
              </LinkButton>
            }
          />
        ) : (
          <List label={`${year}年${month}月の支出`}>
            {byDate.map(([date, ls]) => [
              <ListHeading key={`h-${date}`}>
                <span className="num">{formatDateDot(date)}</span>
              </ListHeading>,
              ...ls.map((l) => (
                <ListRow
                  key={l.key}
                  to={l.source === 'record' ? `/activity/records/${l.sourceId}` : `/activity/expenses/${l.sourceId}/edit`}
                  overline={
                    <>
                      {categoryLabel(l.category)}
                      {l.source === 'record' && (
                        <span className={s.sourceTag}>
                          <Badge tone="muted">参戦記録から</Badge>
                        </span>
                      )}
                    </>
                  }
                  title={l.title}
                  trailing={<span className="num">{yen(l.amountYen)}</span>}
                />
              )),
            ])}
          </List>
        )}

        <Notice kind="info" title="参戦記録の費用は、記録の画面で直します">
          「参戦記録から」の行を押すと、その日の記録が開きます。通販・配信・企画などは右上の＋から記録できます。
        </Notice>
      </div>
    </Screen>
  );
}
