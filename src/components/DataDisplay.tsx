import type { ReactNode } from 'react';
import { Icon } from './Icon';
import s from './DataDisplay.module.css';
import type { OfficialLink } from '../domain/types';

/** 大きな数字（集計の主役）。accent はその画面でいちばん大事な数字に1つだけ */
export function Stat({ label, value, unit, accent, sub }: { label: string; value: ReactNode; unit?: string; accent?: boolean; sub?: ReactNode }) {
  return (
    <div className={s.stat} data-accent={accent ? '' : undefined}>
      <dt className={s.statLabel}>{label}</dt>
      <dd className={s.statValue}>
        <span className="num">{value}</span>
        {unit && <span className={s.unit}>{unit}</span>}
      </dd>
      {sub && <dd className={s.statSub}>{sub}</dd>}
    </div>
  );
}
export function StatGrid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <dl className={s.statGrid} data-cols={cols}>
      {children}
    </dl>
  );
}

/** 項目と値の表（詳細画面の基本情報） */
export function KeyValueList({ items }: { items: { k: string; v: ReactNode }[] }) {
  return (
    <dl className={s.kv}>
      {items.map((it) => (
        <div key={it.k} className={s.kvRow}>
          <dt>{it.k}</dt>
          <dd>{it.v}</dd>
        </div>
      ))}
    </dl>
  );
}

const LINK_LABEL: Record<OfficialLink['kind'], string> = {
  website: '公式サイト',
  x: 'X',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  shop: '通販',
  other: 'リンク',
};
export function linkLabel(l: OfficialLink): string {
  return l.label ?? LINK_LABEL[l.kind];
}

/** 公式リンクの一覧。外部のサイトを開く（仮データは example.com） */
export function OfficialLinks({ links, onOpen }: { links: OfficialLink[]; onOpen: (l: OfficialLink) => void }) {
  if (links.length === 0) return <p className={s.none}>公式リンクは登録されていません。</p>;
  return (
    <ul className={s.links}>
      {links.map((l) => (
        <li key={l.url}>
          <button type="button" className={s.link} onClick={() => onOpen(l)}>
            <span className={s.linkName}>{linkLabel(l)}</span>
            <span className={s.linkUrl}>{l.url.replace(/^https?:\/\//, '')}</span>
            <Icon name="external" size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** 月ごとの棒グラフ。表としても読めるよう、隠した表を添える */
export function BarChart({ onSelect,data, highlight, format, label }: { onSelect:(key:string)=>void; data: { key: string; label: string; value: number }[]; highlight?: string; format: (n: number) => string; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure className={s.chart}>
      <div className={s.bars}>
        {data.map((d) => (
          <button type="button" onClick={()=>onSelect(d.key)} aria-label={d.label+'月 '+format(d.value)+'の内訳'} key={d.key} className={s.barCol} data-hl={d.key === highlight ? '' : undefined}>
            <div className={s.barTrack}>
              <div className={s.bar} style={{ height: `${(d.value / max) * 100}%` }} />
            </div>
            <span className={s.barLabel}>{d.label}</span>
          </button>
        ))}
      </div>
      <figcaption className={s.chartCap}>
        最大 <span className="num">{format(max)}</span>
      </figcaption>
      <table className="visually-hidden">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** 割合の横棒（支出の内訳） */
export function ShareBars({ rows, format,onSelect }: { onSelect:(key:string)=>void;rows: { key: string; label: string; value: number; color?: string }[]; format: (n: number) => string }) {
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  return (
    <ul className={s.share}>
      {rows.map((r) => (
        <li key={r.key}><button type="button" style={{minHeight:44,width:"100%"}} onClick={()=>onSelect(r.key)} className={s.shareRow}>
          <span className={s.shareLabel}>{r.label}</span>
          <span className={s.shareTrack} aria-hidden>
            <span className={s.shareBar} style={{ width: `${(r.value / total) * 100}%`, background: r.color }} />
          </span>
          <span className={`${s.shareValue} num`}>{format(r.value)}</span></button>
        </li>
      ))}
    </ul>
  );
}
