import { monthMatrix, WEEKDAYS } from '../domain/date';
import type { ISODate } from '../domain/types';
import { Icon } from './Icon';
import s from './Calendar.module.css';

export interface DayMark {
  /** 'record' 参戦 / 'expense' 支出 / 'birthday' 誕生日 */
  kind: 'record' | 'expense' | 'birthday';
  color?: string;
}

interface Props {
  year: number;
  month: number;
  weekStart: 'sun' | 'mon';
  today: ISODate;
  selected?: ISODate;
  marks: Record<ISODate, DayMark[]>;
  onSelect: (d: ISODate) => void;
  onMonth: (year: number, month: number) => void;
}

/** 月のカレンダー。日ごとに印（参戦・支出・誕生日）を出す */
export function Calendar({ year, month, weekStart, today, selected, marks, onSelect, onMonth }: Props) {
  const weeks = monthMatrix(year, month, weekStart);
  const order = weekStart === 'mon' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const move = (d: number) => {
    const m = month + d;
    if (m < 1) onMonth(year - 1, 12);
    else if (m > 12) onMonth(year + 1, 1);
    else onMonth(year, m);
  };
  return (
    <div className={s.cal}>
      <div className={s.head}>
        <button type="button" className={s.nav} onClick={() => move(-1)} aria-label="前の月">
          <Icon name="back" size={20} />
        </button>
        <p className={s.title} aria-live="polite">
          <span className="num">{year}</span>年<span className={`num ${s.month}`}>{month}</span>月
        </p>
        <button type="button" className={s.nav} onClick={() => move(1)} aria-label="次の月">
          <Icon name="chevron" size={20} />
        </button>
      </div>
      <table className={s.grid}>
        <thead>
          <tr>
            {order.map((w) => (
              <th key={w} scope="col" data-sun={w === 0 ? '' : undefined} data-sat={w === 6 ? '' : undefined}>
                {WEEKDAYS[w]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((d, j) => {
                if (!d) return <td key={j} />;
                const ms = marks[d] ?? [];
                const day = Number(d.slice(8));
                const label = `${month}月${day}日${ms.length ? `（${describe(ms)}）` : ''}`;
                return (
                  <td key={j}>
                    <button
                      type="button"
                      className={s.day}
                      aria-pressed={selected === d}
                      aria-current={today === d ? 'date' : undefined}
                      aria-label={label}
                      onClick={() => onSelect(d)}
                    >
                      <span className={`${s.n} num`}>{day}</span>
                      <span className={s.marks} aria-hidden>
                        {ms.slice(0, 3).map((m, k) => (
                          <span key={k} className={s.mark} data-kind={m.kind} style={m.color ? { background: m.color } : undefined} />
                        ))}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className={s.legend} aria-label="印の見方">
        <li>
          <span className={s.mark} data-kind="record" /> 参戦
        </li>
        <li>
          <span className={s.mark} data-kind="expense" /> 支出
        </li>
        <li>
          <span className={s.mark} data-kind="birthday" style={{ background: 'var(--c-text-3)' }} /> 推しの誕生日（メンバーカラー）
        </li>
      </ul>
    </div>
  );
}

function describe(ms: DayMark[]): string {
  const k = new Set(ms.map((m) => m.kind));
  return [k.has('record') && '参戦あり', k.has('expense') && '支出あり', k.has('birthday') && '誕生日'].filter(Boolean).join('・');
}
