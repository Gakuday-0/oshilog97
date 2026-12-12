import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  BarChart,
  Calendar,
  ChipGroup,
  EmptyState,
  HeaderButton,
  Icon,
  List,
  ListHeading,
  ListRow,
  QueryView,
  Screen,
  Section,
  Segmented,
  ShareBars,
  Sheet,
  Stat,
  StatGrid,
  Swatch,
  LinkButton,
  type DayMark,
} from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { formatDateDot, todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import {
  EXPENSE_CATEGORIES,
  categoryLabel,
  monthRange,
  monthlySeries,
  recordChekiTaken,
  recordTotalYen,
  summarize,
  toExpenseLines,
  yearRange,
} from '../../domain/aggregate';
import type { AttendanceRecord, ISODate } from '../../domain/types';
import { DateBlock, HeroTotal, TwoLines, linkedChekiCounts, parseYm, shiftMonth, toYm, useActivityData, useParamState, type ActivityData } from './shared';
import s from './activity.module.css';

type View = 'records' | 'summary' | 'calendar';
const VIEWS: { value: View; label: string }[] = [
  { value: 'records', label: '記録' },
  { value: 'summary', label: '集計' },
  { value: 'calendar', label: 'カレンダー' },
];

/** 推し活タブ：参戦記録の一覧・月/年の集計・カレンダー（表示は ?view= で覚える） */
export function ActivityScreen() {
  const [params, setParam] = useParamState();
  const view = (VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : 'records') as View;
  const [addOpen, setAddOpen] = useState(false);
  const closeAdd = useCallback(() => setAddOpen(false), []);
  const navigate = useNavigate();
  const state = useActivityData();
  const dir = useDirectoryIndex();
  const today = todayISO();

  return (
    <Screen
      root
      label="ACTIVITY"
      title="推し活"
      actions={<HeaderButton icon="plus" label="記録を追加" onClick={() => setAddOpen(true)} />}
      toolbar={<Segmented label="表示の切り替え" options={VIEWS} value={view} onChange={(v) => setParam({ view: v === 'records' ? null : v })} />}
    >
      <QueryView state={state} what="推し活の記録">
        {(data) =>
          view === 'records' ? (
            <RecordsView data={data} dir={dir} today={today} />
          ) : view === 'summary' ? (
            <SummaryView data={data} dir={dir} today={today} params={params} setParam={setParam} />
          ) : (
            <CalendarView data={data} dir={dir} today={today} params={params} setParam={setParam} />
          )
        }
      </QueryView>

      <Sheet open={addOpen} title="記録を追加" onClose={closeAdd}>
        <ul className={s.choice}>
          <li>
            <button type="button" className={s.choiceBtn} onClick={() => navigate('/activity/records/new')}>
              <Icon name="log" />
              <span className={s.choiceText}>
                <span className={s.choiceTitle}>参戦を記録</span>
                <span className={s.choiceDesc}>ライブ・イベントに行った日。チケット・チェキ・物販・交通をまとめて。</span>
              </span>
              <Icon name="chevron" size={18} />
            </button>
          </li>
          <li>
            <button type="button" className={s.choiceBtn} onClick={() => navigate('/activity/expenses/new')}>
              <Icon name="card" />
              <span className={s.choiceText}>
                <span className={s.choiceTitle}>支出を記録</span>
                <span className={s.choiceDesc}>通販・配信・生誕祭の企画など、ライブ以外の支出。</span>
              </span>
              <Icon name="chevron" size={18} />
            </button>
          </li>
        </ul>
      </Sheet>
    </Screen>
  );
}

/** 一覧の補足（会場・チェキの枚数・金額）。金額はイベント名より目立たせない */
function recordMeta(r: AttendanceRecord, dir: DirectoryIndex, taken: number): string {
  return [dir.venue(r.venueId)?.name ?? r.venueName, taken ? `チェキ ${taken}枚` : null, yen(recordTotalYen(r))].filter(Boolean).join('・');
}

/* ---------------- 記録 ---------------- */
function RecordsView({ data, dir, today }: { data: ActivityData; dir: DirectoryIndex; today: ISODate }) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const [from, to] = monthRange(y, m);
  const month = summarize(data.records, data.expenses, from, to, data.chekis);
  const linked = useMemo(() => linkedChekiCounts(data.chekis), [data.chekis]);
  const taken = (r: AttendanceRecord) => recordChekiTaken(r, linked.get(r.id) ?? 0);

  const groups = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const r of data.records) {
      const k = r.date.slice(0, 7);
      map.set(k, [...(map.get(k) ?? []), r]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [data.records]);

  return (
    <>
      <Section major title={`${m}月のまとめ`} label="THIS MONTH" more={{ to: '/activity?view=summary', text: `${m}月の集計` }}>
        <StatGrid cols={2}>
          <Stat label="参戦" value={month.attendanceCount} unit="回" accent />
          <Stat label="撮影したチェキ" value={month.chekiCount} unit="枚" sub={`アルバム登録 ${month.albumCount}枚`} />
        </StatGrid>
        <List label="支出">
          <ListRow
            to={`/activity/expenses?ym=${toYm(y, m)}`}
            leading={<Icon name="card" />}
            overline={`${m}月の支出`}
            title={<span className="num">{yen(month.totalYen)}</span>}
            trailing="支出の一覧"
          />
        </List>
      </Section>

      <Section major title="参戦記録" label="LOG">
        <div className={s.addBtn}>
          <LinkButton to="/activity/records/new" icon="plus" block>
            参戦を記録
          </LinkButton>
        </div>
        {groups.length === 0 ? (
          <EmptyState title="まだ記録がありません" body="ライブに行った日を記録すると、チェキの枚数や使ったお金が自動でまとまります。" />
        ) : (
          <List label="参戦記録">
            {groups.map(([ym, rs]) => {
              const n = rs.reduce((a, r) => a + taken(r), 0);
              return [
                <ListHeading key={`h-${ym}`}>
                  <span className={s.monthHead}>
                    <span>
                      {Number(ym.slice(0, 4))}年{Number(ym.slice(5, 7))}月
                    </span>
                    <span className={`${s.monthHeadSum} num`}>
                      {rs.length}回{n ? `・チェキ ${n}枚` : ''}
                    </span>
                  </span>
                </ListHeading>,
                ...rs.map((r) => (
                  <ListRow
                    key={r.id}
                    to={`/activity/records/${r.id}`}
                    leading={<DateBlock date={r.date} />}
                    wrap
                    title={<TwoLines>{r.title}</TwoLines>}
                    meta={recordMeta(r, dir, taken(r))}
                  />
                )),
              ];
            })}
          </List>
        )}
      </Section>
    </>
  );
}

/* ---------------- 集計 ---------------- */
type Period = 'month' | 'year';
interface ParamProps {
  params: URLSearchParams;
  setParam: (patch: Record<string, string | null>) => void;
}

function SummaryView({ data, dir, today, params, setParam }: { data: ActivityData; dir: DirectoryIndex; today: ISODate } & ParamProps) {
  const openExpense=useNavigate();
  const period: Period = params.get('p') === 'year' ? 'year' : 'month';
  const { year, month } = parseYm(params.get('ym'), today);
  const [from, to] = period === 'month' ? monthRange(year, month) : yearRange(year);
  const sum = summarize(data.records, data.expenses, from, to, data.chekis);
  const series = period === 'year' ? monthlySeries(data.records, data.expenses, year, data.chekis) : [];
  const todayYm = today.slice(0, 7);
  const isFuture = period === 'month' ? toYm(year, month) >= todayYm : year >= Number(today.slice(0, 4));

  const move = (d: number) => {
    if (period === 'month') {
      const n = shiftMonth(year, month, d);
      setParam({ ym: toYm(n.year, n.month) });
    } else setParam({ ym: toYm(year + d, month) });
  };

  const catRows = EXPENSE_CATEGORIES.map((c) => ({ key: c.id, label: c.label, value: sum.byCategory[c.id] })).filter((r) => r.value > 0);
  const hasMemberRows = sum.chekiByMember.length > 0 || sum.chekiUnassigned > 0;

  return (
    <>
      <div className={s.pad}>
        <div className={s.filterWrap}>
          <ChipGroup
            label="集計の期間"
            options={[
              { value: 'month', label: '月ごと' },
              { value: 'year', label: '年ごと' },
            ]}
            value={period}
            onChange={(v) => setParam({ p: v === 'month' ? null : v })}
          />
        </div>
        <div className={s.periodNav}>
          <button type="button" className={s.periodBtn} onClick={() => move(-1)} aria-label={period === 'month' ? '前の月' : '前の年'}>
            <Icon name="back" size={20} />
          </button>
          <p className={s.periodTitle} aria-live="polite">
            <span className="num">{year}</span>年
            {period === 'month' && (
              <>
                <span className="num">{month}</span>月
              </>
            )}
          </p>
          <button type="button" className={s.periodBtn} onClick={() => move(1)} disabled={isFuture} aria-label={period === 'month' ? '次の月' : '次の年'}>
            <Icon name="chevron" size={20} />
          </button>
        </div>

        <HeroTotal
          label={period === 'month' ? `${month}月の支出合計` : `${year}年の支出合計`}
          value={sum.totalYen}
          to={`/activity/expenses?ym=${toYm(year, month)}`}
          toText={period === 'month' ? '支出の一覧' : `${month}月の支出の一覧`}
        />
        <StatGrid cols={3}>
          <Stat label="参戦" value={sum.attendanceCount} unit="回" />
          <Stat label="撮影した枚数" value={sum.chekiCount} unit="枚" />
          <Stat label="アルバム登録" value={sum.albumCount} unit="枚" />
        </StatGrid>
      </div>

      {period === 'year' && (
        <Section title="月ごとの支出">
          <BarChart onSelect={m=>setParam({p:null,ym:toYm(year,Number(m))})}
            label={`${year}年の月ごとの支出`}
            data={series.map((x) => ({ key: String(x.month), label: String(x.month), value: x.totalYen }))}
            highlight={year === Number(today.slice(0, 4)) ? String(Number(today.slice(5, 7))) : undefined}
            format={yen}
          />
        </Section>
      )}

      <Section
        major
        title="支出の内訳"
        label="BREAKDOWN"
        more={{ to: `/activity/expenses?ym=${toYm(year, month)}`, text: period === 'month' ? '支出の一覧' : `${month}月の支出の一覧` }}
        note="チェキは、参戦記録のチェキ代と、記録につないでいないアルバムのチェキの金額です（二重には数えません）。"
      >
        {catRows.length ? <ShareBars onSelect={cat=>openExpense(`/activity/expenses?ym=${toYm(year,month)}&cat=${cat}${period==='year'?'&p=year':''}`)} rows={catRows} format={yen} /> : <p className={s.empty}>この期間の支出はありません。</p>}
      </Section>

      <Section major title="グループ別の参戦" label="BY GROUP" note="1回の記録に複数のグループが出ていれば、それぞれに1回と数えます。">
        {sum.attendanceByGroup.length ? (
          <ol className={s.rankList}>
            {sum.attendanceByGroup.map((g, i) => (
              <li key={g.groupId} className={s.rank}>
                <span className={`${s.rankNo} num`}>{i + 1}</span>
                <Link to={`/directory/groups/${g.groupId}`} className={s.rankName}>
                  <span>{dir.group(g.groupId)?.name ?? '（名鑑にないグループ）'}</span>
                </Link>
                <span className={`${s.rankValue} num`}>
                  {g.count}
                  <small>回</small>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={s.empty}>この期間の参戦はありません。</p>
        )}
      </Section>

      <Section major title="メンバー別のチェキ" label="BY MEMBER" note="参戦記録の内訳と、アルバムのチェキ（記録につないでいないもの）から数えます。2人で写った1枚は、それぞれに1枚ずつ数えるので、合計は撮影した枚数より多くなることがあります。">
        {hasMemberRows ? (
          <ol className={s.rankList}>
            {sum.chekiByMember.map((x, i) => {
              const mem = dir.member(x.memberId);
              return (
                <li key={x.memberId} className={s.rank}>
                  <span className={`${s.rankNo} num`}>{i + 1}</span>
                  <Link to={`/directory/members/${x.memberId}`} className={s.rankName}>
                    {mem && <Swatch color={mem.color.hex} label={`メンバーカラー ${mem.color.name}`} />}
                    <span>{mem?.name ?? '（名鑑にないメンバー）'}</span>
                  </Link>
                  <span className={`${s.rankValue} num`}>
                    {x.count}
                    <small>枚</small>
                  </span>
                </li>
              );
            })}
            {sum.chekiUnassigned > 0 && (
              <li className={s.rank}>
                <span className={`${s.rankNo} num`} aria-hidden>
                  —
                </span>
                <span className={s.rankName}>
                  <span>メンバー未設定</span>
                </span>
                <span className={`${s.rankValue} num`}>
                  {sum.chekiUnassigned}
                  <small>枚</small>
                </span>
              </li>
            )}
          </ol>
        ) : (
          <p className={s.empty}>この期間のチェキの記録はありません。</p>
        )}
      </Section>
    </>
  );
}

/* ---------------- カレンダー ---------------- */
function CalendarView({ data, dir, today, params, setParam }: { data: ActivityData; dir: DirectoryIndex; today: ISODate } & ParamProps) {
  const { settings } = useSettings();
  const { year, month } = parseYm(params.get('ym'), today);
  const selected = params.get('d') ?? (today.slice(0, 7) === toYm(year, month) ? today : undefined);

  const oshiMembers = useMemo(
    () =>
      data.oshi
        .filter((o) => o.targetType === 'member')
        .map((o) => dir.member(o.targetId))
        .filter((m): m is NonNullable<typeof m> => !!m && !!m.birthday),
    [data.oshi, dir],
  );
  // 参戦記録につないでいない、金額の入ったアルバムのチェキ（支出に数える分）
  const chekiLines = useMemo(() => toExpenseLines([], [], data.chekis, new Set(data.records.map((r) => r.id))), [data.chekis, data.records]);

  const marks = useMemo(() => {
    const out: Record<ISODate, DayMark[]> = {};
    const add = (d: ISODate, m: DayMark) => (out[d] = [...(out[d] ?? []), m]);
    for (const r of data.records) add(r.date, { kind: 'record' });
    for (const e of data.expenses) add(e.date, { kind: 'expense' });
    for (const l of chekiLines) add(l.date, { kind: 'expense' });
    for (const m of oshiMembers) {
      const d = `${year}-${String(m.birthday!.month).padStart(2, '0')}-${String(m.birthday!.day).padStart(2, '0')}`;
      add(d, { kind: 'birthday', color: m.color.hex });
    }
    return out;
  }, [data.records, data.expenses, chekiLines, oshiMembers, year]);

  const dayRecords = selected ? data.records.filter((r) => r.date === selected) : [];
  const dayExpenses = selected ? data.expenses.filter((e) => e.date === selected) : [];
  const dayCheki = selected ? chekiLines.filter((l) => l.date === selected) : [];
  const dayBirthdays = selected
    ? oshiMembers.filter((m) => m.birthday!.month === Number(selected.slice(5, 7)) && m.birthday!.day === Number(selected.slice(8, 10)))
    : [];
  const nothing = dayRecords.length + dayExpenses.length + dayCheki.length + dayBirthdays.length === 0;
  const linked = useMemo(() => linkedChekiCounts(data.chekis), [data.chekis]);

  return (
    <>
      <div className={s.pad}>
        <Calendar
          year={year}
          month={month}
          weekStart={settings.weekStart}
          today={today}
          selected={selected}
          marks={marks}
          onSelect={(d) => setParam({ d })}
          onMonth={(y, m) => setParam({ ym: toYm(y, m), d: null })}
        />
      </div>

      {selected && (
        <Section major title={formatDateDot(selected)} label="DAY">
          {nothing ? (
            <p className={s.empty}>この日の記録はありません。</p>
          ) : (
            <List label={`${formatDateDot(selected)}の記録`}>
              {dayBirthdays.map((m) => (
                <ListRow
                  key={`b-${m.id}`}
                  to={`/directory/members/${m.id}`}
                  leading={<Icon name="cake" />}
                  overline="推しの誕生日"
                  title={
                    <>
                      <Swatch color={m.color.hex} /> {m.name}
                    </>
                  }
                  meta={dir.group(m.groupId)?.name}
                />
              ))}
              {dayRecords.map((r) => (
                <ListRow
                  key={r.id}
                  to={`/activity/records/${r.id}`}
                  leading={<Icon name="log" />}
                  overline="参戦"
                  wrap
                  title={<TwoLines>{r.title}</TwoLines>}
                  meta={recordMeta(r, dir, recordChekiTaken(r, linked.get(r.id) ?? 0))}
                />
              ))}
              {dayExpenses.map((e) => (
                <ListRow
                  key={e.id}
                  to={`/activity/expenses/${e.id}/edit`}
                  leading={<Icon name="card" />}
                  overline={`支出・${categoryLabel(e.category)}`}
                  wrap
                  title={<TwoLines>{e.title}</TwoLines>}
                  trailing={<span className="num">{yen(e.amountYen)}</span>}
                />
              ))}
              {dayCheki.map((l) => (
                <ListRow
                  key={l.key}
                  to={`/cheki/${l.sourceId}`}
                  leading={<Icon name="cheki" />}
                  overline="支出・アルバムのチェキ"
                  wrap
                  title={<TwoLines>{l.title}</TwoLines>}
                  trailing={<span className="num">{yen(l.amountYen)}</span>}
                />
              ))}
            </List>
          )}
          <div className={s.addBtn}>
            <LinkButton to={`/activity/records/new?date=${selected}`} variant="secondary" icon="plus" block>
              この日の参戦を記録
            </LinkButton>
          </div>
        </Section>
      )}
    </>
  );
}
