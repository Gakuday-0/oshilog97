import { useState } from 'react';
import { ChipGroup, List, ListHeading, ListRow, Monogram, Screen, Badge } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { parseISO, todayISO } from '../../domain/date';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import type { Member } from '../../domain/types';
import s from './Article.module.css';

/** 誕生日：今月・来月・1年（月ごと） */
export function BirthdayListScreen() {
  const today = todayISO();
  const t = parseISO(today);
  const dir = useDirectoryIndex();
  const [range, setRange] = useState<'this' | 'next' | 'year'>('this');
  const { data: oshi } = useQuery((r) => r.oshi.list(), []);
  const oshiIds = new Set((oshi ?? []).filter((o) => o.targetType === 'member').map((o) => o.targetId));
  const thisMonth = t.getMonth() + 1;
  const nextMonth = (thisMonth % 12) + 1;
  const months = range === 'this' ? [thisMonth] : range === 'next' ? [nextMonth] : Array.from({ length: 12 }, (_, i) => ((thisMonth - 1 + i) % 12) + 1);
  const active = dir.members.filter((m) => m.status === 'active' && m.birthday);
  const byMonth = (mo: number): Member[] => active.filter((m) => m.birthday!.month === mo).sort((a, b) => a.birthday!.day - b.birthday!.day);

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
                        {oshiIds.has(m.id) && <Badge tone="accent">推し</Badge>}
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
        <p className={s.note}>誕生日は公開されている月日だけを載せています（仮データ）。</p>
      </div>
    </Screen>
  );
}
