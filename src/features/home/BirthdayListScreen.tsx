import { useState } from 'react';
import { Badge, ChipGroup, EmptyState, List, ListHeading, ListRow, Monogram, QueryView, Screen } from '../../components';
import { useRegion } from '../../app/region';
import { useQuery } from '../../data/RepositoryProvider';
import { parseISO, todayISO } from '../../domain/date';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import type { Member } from '../../domain/types';
import { oshiLevelLabel } from '../shared/OshiControl';
import s from './Article.module.css';

/** 誕生日：今月・来月・1年（月ごと）。名鑑の全件ではなく、この地方のメンバーを窓口から引く */
export function BirthdayListScreen() {
  const today = todayISO();
  const t = parseISO(today);
  const dir = useDirectoryIndex();
  const { region } = useRegion();
  const [range, setRange] = useState<'this' | 'next' | 'year'>('this');
  const membersQ = useQuery(
    async (r) => {
      const list = (await r.directory.listMembers({ regionId: region.id })).filter((m) => m.status === 'active' && m.birthday);
      dir.prime({ members: list });
      return list;
    },
    [region.id],
    ['directory'],
  );
  const { data: oshi } = useQuery((r) => r.oshi.list(), [], ['oshi']);
  const levelOf = new Map((oshi ?? []).filter((o) => o.targetType === 'member').map((o) => [o.targetId, o.level]));
  const thisMonth = t.getMonth() + 1;
  const nextMonth = (thisMonth % 12) + 1;
  const months = range === 'this' ? [thisMonth] : range === 'next' ? [nextMonth] : Array.from({ length: 12 }, (_, i) => ((thisMonth - 1 + i) % 12) + 1);

  return (
    <Screen
      title="誕生日"
      back
      toolbar={
        <ChipGroup
          label="期間"
          value={range}
          onChange={setRange}
          options={[
            { value: 'this', label: `今月（${thisMonth}月）` },
            { value: 'next', label: `来月（${nextMonth}月）` },
            { value: 'year', label: '1年' },
          ]}
        />
      }
    >
      <div className={s.pad}>
        <QueryView
          state={membersQ}
          what="誕生日"
          isEmpty={(list) => list.length === 0}
          empty={<EmptyState icon="cake" title="誕生日が載っているメンバーはいません" />}
        >
          {(active) => {
            const byMonth = (mo: number): Member[] => active.filter((m) => m.birthday!.month === mo).sort((a, b) => a.birthday!.day - b.birthday!.day);
            return (
              <List label="誕生日の一覧">
                {months.map((mo) => {
                  const list = byMonth(mo);
                  return [
                    <ListHeading key={`h${mo}`}>
                      {mo}月　<span className="num">{list.length}</span>人
                    </ListHeading>,
                    ...list.map((m) => {
                      const isToday = m.birthday!.month === thisMonth && m.birthday!.day === t.getDate();
                      return (
                        <ListRow
                          key={m.id}
                          to={`/directory/members/${m.id}`}
                          leading={<Monogram name={m.name} color={m.color.hex} size="sm" />}
                          title={m.name}
                          meta={dir.group(m.groupId)?.name}
                          trailing={
                            <span className={s.bdTrail}>
                              {levelOf.has(m.id) && <Badge tone={levelOf.get(m.id) === 'main' ? 'accent' : 'muted'}>{oshiLevelLabel(levelOf.get(m.id)!)}</Badge>}
                              {isToday && <Badge tone="solid">今日</Badge>}
                              <span className="num">
                                {m.birthday!.month}/{m.birthday!.day}
                              </span>
                            </span>
                          }
                        />
                      );
                    }),
                  ];
                })}
              </List>
            );
          }}
        </QueryView>
        <p className={s.note}>{region.name}の名鑑に載っているメンバーのうち、誕生日（月日）を公開している人だけを載せています。</p>
      </div>
    </Screen>
  );
}
