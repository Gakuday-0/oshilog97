import { useState } from "react";
import {
  Badge,
  Button,
  ChipGroup,
  EmptyState,
  List,
  ListHeading,
  ListRow,
  Monogram,
  QueryView,
  Screen,
} from "../../components";
import type { OshiLevel } from "../../domain/types";
import { useRegion } from "../../app/region";
import { useQuery } from "../../data/RepositoryProvider";
import { parseISO, todayISO } from "../../domain/date";
import { useDirectoryIndex } from "../../hooks/useDirectoryIndex";
import { oshiLevelLabel } from "../shared/OshiControl";
import s from "./Article.module.css";

/**
 * 誕生日：月ごと（今月・来月・ほかの月）と、1年（今月から順に3か月ずつ読む）。
 * 名鑑の全件を一度に読まず、月ごとに窓口から引く。
 */
export function BirthdayListScreen() {
  const today = todayISO();
  const t = parseISO(today);
  const { region } = useRegion();
  const thisMonth = t.getMonth() + 1;
  const nextMonth = (thisMonth % 12) + 1;
  const [pick, setPick] = useState<string>(String(thisMonth));
  const [yearShown, setYearShown] = useState(3);
  const { data: oshi } = useQuery((r) => r.oshi.list(), [], ["oshi"]);
  const levelOf = new Map(
    (oshi ?? [])
      .filter((o) => o.targetType === "member")
      .map((o) => [o.targetId, o.level]),
  );
  // 今月から1年分の月（今月・来月は名前つき）。「1年」は見つけやすいよう、いつもいちばん前
  const order = Array.from(
    { length: 12 },
    (_, i) => ((thisMonth - 1 + i) % 12) + 1,
  );
  const options = [
    { value: "year", label: "1年" },
    ...order.map((mo) => ({
      value: String(mo),
      label:
        mo === thisMonth
          ? `今月（${mo}月）`
          : mo === nextMonth
            ? `来月（${mo}月）`
            : `${mo}月`,
    })),
  ];
  const months = pick === "year" ? order.slice(0, yearShown) : [Number(pick)];

  return (
    <Screen
      title="誕生日"
      back
      toolbar={
        <ChipGroup
          label="月"
          value={pick}
          onChange={setPick}
          options={options}
        />
      }
    >
      <div className={s.pad}>
        <List label={pick === "year" ? "1年の誕生日" : `${pick}月の誕生日`}>
          {months.map((mo) => (
            <MonthBlock
              key={mo}
              month={mo}
              regionId={region.id}
              today={t}
              thisMonth={thisMonth}
              levelOf={levelOf}
              single={pick !== "year"}
            />
          ))}
        </List>
        {pick === "year" && yearShown < 12 && (
          <div className={s.moreWrap}>
            <Button
              variant="secondary"
              block
              onClick={() => setYearShown((n) => Math.min(12, n + 3))}
            >
              続きの月を見る
            </Button>
          </div>
        )}
        <p className={s.note}>
          {region.name}
          の名鑑に載っているメンバーのうち、誕生日（月日）を公開している人だけを載せています。
        </p>
      </div>
    </Screen>
  );
}

/** 1か月分で、はじめに出す人数 */
const PAGE = 30;

/** 1か月分（その月が誕生日のメンバーだけを引く） */
function MonthBlock({
  month,
  regionId,
  today,
  thisMonth,
  levelOf,
  single,
}: {
  month: number;
  regionId: string;
  today: Date;
  thisMonth: number;
  levelOf: Map<string, OshiLevel>;
  single: boolean;
}) {
  const dir = useDirectoryIndex();
  // 多い月は、はじめの人数だけ出して「もっと見る」で広げる（長くなりすぎて、次の月が見つからないように）
  const [shown, setShown] = useState(PAGE);
  const q = useQuery(
    async (r) => {
      const list = (
        await r.directory.listMembers({ regionId, birthdayMonth: month })
      )
        .filter((m) => m.status === "active" && m.birthday)
        .sort(
          (a, b) =>
            a.birthday!.day - b.birthday!.day ||
            a.kana.localeCompare(b.kana, "ja"),
        );
      dir.prime({ members: list });
      return list;
    },
    [regionId, month],
    ["directory"],
  );
  return (
    <>
      <ListHeading>
        {month}月　
        {q.data ? (
          <>
            <span className="num">{q.data.length}</span>人
          </>
        ) : null}
      </ListHeading>
      <QueryView
        state={q}
        what="誕生日"
        isEmpty={(l) => l.length === 0}
        empty={
          single ? (
            <EmptyState
              icon="cake"
              title={`${month}月が誕生日のメンバーは載っていません`}
            />
          ) : (
            <p className={s.note}>載っていません。</p>
          )
        }
      >
        {(list) => (
          <>
            {list.slice(0, shown).map((m) => {
              const isToday =
                m.birthday!.month === thisMonth &&
                m.birthday!.day === today.getDate();
              return (
                <ListRow
                  key={m.id}
                  to={`/directory/members/${m.id}`}
                  leading={
                    <Monogram name={m.name} color={m.color.hex} size="sm" />
                  }
                  title={m.name}
                  meta={dir.group(m.groupId)?.name}
                  trailing={
                    <span className={s.bdTrail}>
                      {levelOf.has(m.id) && (
                        <Badge
                          tone={
                            levelOf.get(m.id) === "main" ? "accent" : "muted"
                          }
                        >
                          {oshiLevelLabel(levelOf.get(m.id)!)}
                        </Badge>
                      )}
                      {isToday && <Badge tone="solid">今日</Badge>}
                      <span className="num">
                        {m.birthday!.month}/{m.birthday!.day}
                      </span>
                    </span>
                  }
                />
              );
            })}
            {list.length > shown && (
              <div className={s.moreWrap}>
                <Button
                  variant="secondary"
                  block
                  onClick={() => setShown((n) => n + PAGE)}
                >
                  {month}月をもっと見る（あと{list.length - shown}人）
                </Button>
              </div>
            )}
          </>
        )}
      </QueryView>
    </>
  );
}
