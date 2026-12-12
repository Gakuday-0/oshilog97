import { useMemo } from 'react';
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
  Notice,
  QueryView,
  Screen,
  Stat,
  StatGrid,
} from '../../components';
import { formatDateDot, todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import { EXPENSE_CATEGORIES, categoryLabel, inPeriod, yearRange,monthRange, toExpenseLines, type ExpenseLine } from '../../domain/aggregate';
import type { ExpenseCategory } from '../../domain/types';
import { TwoLines, parseYm, shiftMonth, toYm, useActivityData, useParamState, type ActivityData } from './shared';
import s from './activity.module.css';

type Cat = ExpenseCategory | 'all';

const lineTo = (l: ExpenseLine) =>
  l.source === 'record' ? `/activity/records/${l.sourceId}` : l.source === 'cheki' ? `/cheki/${l.sourceId}` : `/activity/expenses/${l.sourceId}/edit`;
const SOURCE_TAG: Partial<Record<ExpenseLine['source'], string>> = { record: '参戦記録から', cheki: 'アルバムのチェキ' };

/** 支出管理：参戦記録の費用・アルバムのチェキの金額・ほかの支出を、月ごとに1つの一覧で */
export function ExpenseListScreen() {
  const [params, setParam] = useParamState();
  const today = todayISO();
  const { year, month } = parseYm(params.get('ym'), today);
  const catParam = params.get('cat');
  const cat: Cat = EXPENSE_CATEGORIES.some((c) => c.id === catParam) ? (catParam as ExpenseCategory) : 'all';
  const state = useActivityData();
  const annual=params.get("p")==="year";
  const isLatest = annual? year>=Number(today.slice(0,4)) :  toYm(year, month) >= today.slice(0, 7);

  const move = (d: number) => {
    if(annual){setParam({ym:toYm(year+d,month)});return}
    const n = shiftMonth(year, month, d);
    setParam({ ym: toYm(n.year, n.month) });
  };

  return (
    <Screen title="支出管理" back="/activity" actions={<HeaderButton icon="plus" label="支出を記録" to="/activity/expenses/new" />}>
      <div className={s.pad}>
        <div className={s.periodNav}>
          <button type="button" className={s.periodBtn} onClick={() => move(-1)} aria-label={annual?"前の年":"前の月"}>
            <Icon name="back" size={20} />
          </button>
          <p className={s.periodTitle} aria-live="polite">
            <span className="num">{year}</span>年{!annual&&<><span className="num">{month}</span>月</>}
          </p>
          <button type="button" className={s.periodBtn} onClick={() => move(1)} disabled={isLatest} aria-label={annual?"次の年":"次の月"}>
            <Icon name="chevron" size={20} />
          </button>
        </div>

        <QueryView state={state} what="支出">
          {(data) => <MonthLines annual={annual} data={data} year={year} month={month} cat={cat} setParam={setParam} />}
        </QueryView>
      </div>
    </Screen>
  );
}

function MonthLines({ annual,
  data,
  year,
  month,
  cat,
  setParam,
}: {
  annual:boolean; data: ActivityData;
  year: number;
  month: number;
  cat: Cat;
  setParam: (patch: Record<string, string | null>) => void;
}) {
  const [from, to] = annual?yearRange(year):monthRange(year, month);
  const lines = useMemo(() => {
    const allIds = new Set(data.records.map((r) => r.id));
    const rs = data.records.filter((r) => inPeriod(r.date, from, to));
    const es = data.expenses.filter((e) => inPeriod(e.date, from, to));
    const cs = data.chekis.filter((c) => inPeriod(c.takenOn, from, to));
    return toExpenseLines(rs, es, cs, allIds);
  }, [data, from, to]);
  const shown = cat === 'all' ? lines : lines.filter((l) => l.category === cat);
  const monthTotal = lines.reduce((a, l) => a + l.amountYen, 0);
  const shownTotal = shown.reduce((a, l) => a + l.amountYen, 0);

  const byDate = useMemo(() => {
    const m = new Map<string, ExpenseLine[]>();
    for (const l of shown) m.set(l.date, [...(m.get(l.date) ?? []), l]);
    return [...m.entries()];
  }, [shown]);

  return (
    <>
      <StatGrid cols={2}>
        <Stat label="この月の支出" value={yen(monthTotal)} accent />
        <Stat label={cat === 'all' ? '件数' : `${categoryLabel(cat)}の合計`} value={cat === 'all' ? shown.length : yen(shownTotal)} unit={cat === 'all' ? '件' : undefined} />
      </StatGrid>

      <div className={s.filterWrap}>
        <ChipGroup<Cat>
          label="分類で絞り込む"
          options={[{ value: 'all', label: 'すべて' }, ...EXPENSE_CATEGORIES.map((c) => ({ value: c.id as Cat, label: c.label }))]}
          value={cat}
          onChange={(v) => setParam({ cat: v === 'all' ? null : v })}
        />
      </div>

      <div className={s.addBtn}>
        <LinkButton to="/activity/expenses/new" icon="plus" variant="secondary" block>
          支出を記録
        </LinkButton>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title="この月の支出はありません"
          body={cat === 'all' ? '参戦記録の費用も、ここに自動で並びます。' : `「${categoryLabel(cat as ExpenseCategory)}」の支出はありません。`}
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
                to={lineTo(l)}
                wrap
                overline={
                  <>
                    {categoryLabel(l.category)}
                    {SOURCE_TAG[l.source] && (
                      <span className={s.sourceTag}>
                        <Badge tone="muted">{SOURCE_TAG[l.source]}</Badge>
                      </span>
                    )}
                  </>
                }
                title={<TwoLines>{l.title}</TwoLines>}
                trailing={<span className="num">{yen(l.amountYen)}</span>}
              />
            )),
          ])}
        </List>
      )}

      <Notice kind="info" title="参戦記録とアルバムの金額も入っています">
        「参戦記録から」の行は参戦記録の画面で、「アルバムのチェキ」の行はチェキの画面で編集します。アルバムのチェキは、参戦記録につないでいないものだけを数えます。
      </Notice>
    </>
  );
}
