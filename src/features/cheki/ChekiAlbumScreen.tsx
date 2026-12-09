import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, ChipGroup, EmptyState, Field, HeaderButton, Icon, LinkButton, QueryView, Screen, Segmented, Select, Sheet, Swatch, type ChipOption } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot, todayISO } from '../../domain/date';
import type { Cheki } from '../../domain/types';
import type { ChekiFacets, ChekiListQuery } from '../../data/repositories';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { kindLabel } from './labels';
import { nameOn } from '../../domain/member';
import { COUNT_LABEL, ChekiView } from './parts';
import s from './cheki.module.css';

type View = 'all' | 'member';
/** メンバー未設定のチェキ（URL の member=none） */
const NONE = 'none';
/** メンバー別の横並びに出す枚数（それより多ければ「全○枚を見る」） */
const STRIP_MAX = 8;

const ymLabel = (ym: string) => `${Number(ym.slice(0, 4))}年${Number(ym.slice(5))}月`;

interface Filters {
  /** メンバーの ID、または 'none'（メンバー未設定） */
  member?: string;
  /** 撮った月 'YYYY-MM' */
  ym?: string;
  tag?: string;
}

/** 窓口に渡す条件 */
function toQuery(f: Filters): ChekiListQuery {
  return {
    memberId: f.member && f.member !== NONE ? f.member : undefined,
    noMember: f.member === NONE ? true : undefined,
    month: f.ym,
    tag: f.tag,
  };
}
/** 一度に読む枚数（「もっと見る」で増やす） */
const PAGE = 60;

/**
 * チェキのアルバム。「すべて」（月ごと）と「メンバー別」。
 * 絞り込み（メンバー・撮った月・タグ）は URL の ? に残す：?view=member&member=ID|none&ym=YYYY-MM&tag=タグ
 * 読み方（枚数が増えても全部を一度に読まない）：
 * - 数字と絞り込みの候補：facets（数だけ）
 * - 画像の一覧：条件に合うものを PAGE 枚ずつ（list の limit）。枚数は count
 * - メンバー別：メンバーごとに先頭の数枚だけ
 */
export function ChekiAlbumScreen() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'member' ? 'member' : 'all';
  const ymParam = params.get('ym');
  const filters: Filters = {
    member: params.get('member') || undefined,
    ym: ymParam && /^\d{4}-\d{2}$/.test(ymParam) ? ymParam : undefined,
    tag: params.get('tag') || undefined,
  };
  const filtered = !!(filters.member || filters.ym || filters.tag);
  const idx = useDirectoryIndex();
  const [sheet, setSheet] = useState(false);
  const filterKey = `${filters.member ?? ''}|${filters.ym ?? ''}|${filters.tag ?? ''}`;
  const [shown, setShown] = useState({ key: filterKey, n: PAGE });
  const limit = shown.key === filterKey ? shown.n : PAGE;

  const facets = useQuery(async (r) => {
    const f = await r.cheki.facets();
    idx.prime(await r.directory.getMany({ memberIds: f.members.map((m) => m.memberId) }).catch(() => ({})));
    return f;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [], ['cheki']);
  // 月ごと・絞り込みの一覧（メンバー別でメンバーを選んでいないときは使わない）
  const listMode = view === 'all' || !!filters.member;
  const page = useQuery(
    async (r) => {
      if (!listMode) return undefined;
      const q = toQuery(filters);
      const [items, total] = await Promise.all([r.cheki.list({ ...q, limit }), r.cheki.count(q)]);
      return { items, total };
    },
    [listMode, filters.member, filters.ym, filters.tag, limit],
    ['cheki'],
    // 「もっと見る」（件数だけが増えた）ときは、読んだ分を出したまま続きを読む
    { keepPrevious: (p, n) => p.slice(0, 4).every((d, i) => Object.is(d, n[i])) },
  );

  const patch = (p: Partial<Record<'view' | 'member' | 'ym' | 'tag', string | undefined>>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(p)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace });
  };
  // 表示を切り替えたら、メンバーの指定は外す（月・タグは残す）
  const setView = (v: View) => patch({ view: v === 'member' ? 'member' : undefined, member: undefined });
  const clearAll = () => patch({ member: undefined, ym: undefined, tag: undefined });
  const monthTotals = useMemo(() => new Map((facets.data?.months ?? []).map((m) => [m.month, m.count])), [facets.data]);

  return (
    <Screen
      root
      label="CHEKI"
      title="チェキ"
      actions={
        <>
          <HeaderButton icon="filter" label={filtered ? '絞り込み（条件あり）' : '絞り込み'} onClick={() => setSheet(true)} />
          <HeaderButton icon="plus" label="チェキを追加" to="/cheki/new" />
        </>
      }
      toolbar={
        <Segmented
          label="表示の切り替え"
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'すべて' },
            { value: 'member', label: 'メンバー別' },
          ]}
        />
      }
    >
      <QueryView
        state={facets}
        what="チェキ"
        isEmpty={(f) => f.total === 0}
        empty={
          <EmptyState
            icon="cheki"
            title="まだチェキがありません"
            body="撮ったチェキを写真に撮って、日付やメンバーと一緒に残せます。"
            action={
              <LinkButton to="/cheki/new" icon="plus">
                チェキを追加
              </LinkButton>
            }
          />
        }
      >
        {(f) => (
          <>
            <Summary facets={f} />
            {filtered && <FilterBar filters={filters} idx={idx} count={page.data?.total} onRemove={(k) => patch({ [k]: undefined })} onClear={clearAll} />}
            {listMode ? (
              <QueryView
                state={page}
                what="チェキ"
                isEmpty={(p) => !p || p.items.length === 0}
                empty={<EmptyState title="条件に合うチェキはありません" body="絞り込みの条件を変えるか、外してください。" action={<Button variant="secondary" onClick={clearAll}>条件をすべて外す</Button>} />}
              >
                {(p) =>
                  p && (
                    <>
                      <MonthGrid chekis={p.items} idx={idx} monthTotals={filtered ? undefined : monthTotals} />
                      {p.items.length < p.total && (
                        <div className={s.moreWrap}>
                          <Button variant="secondary" block onClick={() => setShown({ key: filterKey, n: limit + PAGE })} disabled={page.loading}>
                            {`もっと見る（あと${p.total - p.items.length}枚）`}
                          </Button>
                        </div>
                      )}
                    </>
                  )
                }
              </QueryView>
            ) : (
              <MemberView facets={f} filters={filters} idx={idx} params={params} />
            )}
            <FilterSheet open={sheet} onClose={() => setSheet(false)} facets={f} filters={filters} idx={idx} onChange={(p) => patch(p)} onClear={clearAll} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** 枚数のまとめ（1行）と、押しやすい追加の入口 */
function Summary({ facets }: { facets: ChekiFacets }) {
  const today = todayISO();
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const thisYear = facets.months.filter((m) => m.month.startsWith(year)).reduce((a, m) => a + m.count, 0);
  const thisMonth = facets.months.find((m) => m.month === month)?.count ?? 0;
  return (
    <div className={s.summaryRow}>
      <p className={s.summaryLine}>
        <span>
          {COUNT_LABEL.album} <strong className="num">{facets.total}</strong>枚
        </span>
        <span className={s.summarySub}>
          {Number(year)}年 <span className="num">{thisYear}</span>枚・今月 <span className="num">{thisMonth}</span>枚
        </span>
      </p>
      <LinkButton to="/cheki/new" variant="secondary" size="sm" icon="plus">
        追加
      </LinkButton>
    </div>
  );
}

function memberLabel(id: string, idx: DirectoryIndex): string {
  return id === NONE ? 'メンバー未設定' : (idx.member(id)?.name ?? 'メンバー');
}

/** いまの絞り込み（1つずつ外せる） */
function FilterBar({ filters, idx, count, onRemove, onClear }: { filters: Filters; idx: DirectoryIndex; count: number | undefined; onRemove: (k: keyof Filters) => void; onClear: () => void }) {
  const items: { k: keyof Filters; label: string }[] = [];
  if (filters.member) items.push({ k: 'member', label: memberLabel(filters.member, idx) });
  if (filters.ym) items.push({ k: 'ym', label: ymLabel(filters.ym) });
  if (filters.tag) items.push({ k: 'tag', label: `#${filters.tag}` });
  return (
    <div className={s.filterBar} role="group" aria-label="いまの絞り込み">
      <ul className={s.filterChips}>
        {items.map((it) => (
          <li key={it.k}>
            <button type="button" className={s.filterChip} onClick={() => onRemove(it.k)} aria-label={`「${it.label}」の絞り込みを外す`}>
              {it.k === 'member' && filters.member !== NONE && idx.member(filters.member) && <Swatch color={idx.member(filters.member)!.color.hex} size={10} />}
              {it.label}
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <div className={s.filterFoot}>
        <span className={s.filterCount}>{count === undefined ? '絞り込み中…' : <><span className="num">{count}</span>枚</>}</span>
        <Button variant="text" onClick={onClear}>
          条件をすべて外す
        </Button>
      </div>
    </div>
  );
}

/** 絞り込みの選択（メンバー・撮った月・タグ）。選ぶとすぐに一覧が変わる */
function FilterSheet({ open, onClose, facets, filters, idx, onChange, onClear }: { open: boolean; onClose: () => void; facets: ChekiFacets; filters: Filters; idx: DirectoryIndex; onChange: (p: Partial<Record<keyof Filters, string | undefined>>) => void; onClear: () => void }) {
  const count = useQuery((r) => (open ? r.cheki.count(toQuery(filters)) : Promise.resolve(undefined)), [open, filters.member, filters.ym, filters.tag], ['cheki']);
  const memberOpts = useMemo(() => {
    const opts: ChipOption<string>[] = facets.members.map((m) => ({ value: m.memberId, label: `${idx.member(m.memberId)?.name ?? '…'}（${m.count}）`, swatch: idx.member(m.memberId)?.color.hex }));
    if (facets.noMember) opts.push({ value: NONE, label: `メンバー未設定（${facets.noMember}）` });
    return [{ value: '', label: '指定しない' }, ...opts];
  }, [facets, idx]);
  const tagOpts: ChipOption<string>[] = [{ value: '', label: '指定しない' }, ...facets.tags.map((t) => ({ value: t.tag, label: `#${t.tag}（${t.count}）` }))];

  return (
    <Sheet open={open} title="チェキを絞り込む" onClose={onClose}>
      <Field label="メンバー">
        <ChipGroup label="メンバー" options={memberOpts} value={filters.member ?? ''} onChange={(v) => onChange({ member: v || undefined })} wrap />
      </Field>
      <Select
        label="撮った月"
        placeholder="指定しない"
        options={facets.months.map((m) => ({ value: m.month, label: `${ymLabel(m.month)}（${m.count}）` }))}
        value={filters.ym ?? ''}
        onValue={(v) => onChange({ ym: v || undefined })}
      />
      <Field label="タグ" hint={facets.tags.length === 0 ? 'タグはまだありません。チェキの情報でつけられます。' : undefined}>
        {facets.tags.length > 0 ? <ChipGroup label="タグ" options={tagOpts} value={filters.tag ?? ''} onChange={(v) => onChange({ tag: v || undefined })} wrap /> : null}
      </Field>
      <div className={s.sheetDone}>
        <Button block onClick={onClose}>
          {count.data === undefined ? '表示する' : `${count.data}枚を表示`}
        </Button>
        {(filters.member || filters.ym || filters.tag) && (
          <Button variant="text" block onClick={onClear}>
            条件をすべて外す
          </Button>
        )}
      </div>
    </Sheet>
  );
}

/** 撮った日の活動名（改名の前なら前の名前） */
function nameThen(c: Cheki, id: string, idx: DirectoryIndex): string | undefined {
  const m = idx.member(id);
  return m ? nameOn(m, c.takenOn) : undefined;
}
function captionFor(c: Cheki, idx: DirectoryIndex): string {
  const names = c.memberIds.map((id) => nameThen(c, id, idx)?.split(/\s+/).pop()).filter(Boolean);
  return names.join('・');
}

function Tile({ c, idx }: { c: Cheki; idx: DirectoryIndex }) {
  const names = c.memberIds.map((id) => nameThen(c, id, idx)).filter(Boolean).join('・') || 'メンバー未設定';
  const label = `${formatDateDot(c.takenOn, false)} ${names} ${kindLabel(c.kind)}`;
  return (
    <Link to={`/cheki/${c.id}`} className={s.tile} aria-label={label}>
      <ChekiView cheki={c} colorOf={idx.colorOf} size="sm" alt="" caption={<span className={s.capName}>{captionFor(c, idx)}</span>} />
      <span className={s.tileMeta} aria-hidden>
        <strong>{names}</strong>
        <span className="num">
          {formatDateDot(c.takenOn, false).slice(5)}・{kindLabel(c.kind)}
        </span>
      </span>
    </Link>
  );
}

/** 月ごとの一覧（monthTotals があれば、見出しの枚数はその月の全部の枚数） */
function MonthGrid({ chekis, idx, monthTotals }: { chekis: Cheki[]; idx: DirectoryIndex; monthTotals?: Map<string, number> }) {
  const months = useMemo(() => {
    const m = new Map<string, Cheki[]>();
    for (const c of chekis) {
      const k = c.takenOn.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return [...m.entries()];
  }, [chekis]);
  return (
    <>
      {months.map(([ym, items]) => (
        <section key={ym} aria-label={ymLabel(ym)}>
          <h2 className={s.monthHead}>
            <span>
              <span className="num">{Number(ym.slice(0, 4))}</span>年<span className="num">{Number(ym.slice(5))}</span>月
            </span>
            <small className="num">{monthTotals?.get(ym) ?? items.length}枚</small>
          </h2>
          <div className={s.grid}>
            {items.map((c) => (
              <Tile key={c.id} c={c} idx={idx} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/**
 * メンバー別（メンバー未設定のチェキもまとめて出す）。見出しから、そのメンバーの全件の一覧へ。
 * メンバーごとに、先頭の数枚と枚数だけを読む（月・タグの絞り込みもそのまま使う）。
 */
function MemberView({ facets, filters, idx, params }: { facets: ChekiFacets; filters: Filters; idx: DirectoryIndex; params: URLSearchParams }) {
  const ids = useMemo(() => [...facets.members.map((m) => m.memberId), ...(facets.noMember ? [NONE] : [])], [facets]);
  const sections = useQuery(
    async (r) => {
      // メンバーごとの先頭の数枚と枚数を1回でまとめて引く（メンバーの数だけ通信しない）
      const { memberId: _m, noMember: _n, ...q } = toQuery({ ...filters, member: undefined });
      const got = await r.cheki.byMember(
        ids.map((id) => (id === NONE ? null : id)),
        { ...q, limit: STRIP_MAX },
      );
      const rows = got.map((x) => ({ id: x.memberId ?? NONE, items: x.items, total: x.total }));
      // 0枚のメンバーは出さない。未設定はいちばん下
      return rows.filter((x) => x.total > 0).sort((a, b) => (a.id === NONE ? 1 : b.id === NONE ? -1 : b.total - a.total));
    },
    [ids.join(','), filters.ym, filters.tag],
    ['cheki'],
  );
  const hrefOf = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('view', 'member');
    next.set('member', id);
    return `/cheki?${next.toString()}`;
  };
  return (
    <QueryView state={sections} what="チェキ" isEmpty={(l) => l.length === 0} empty={<EmptyState title="条件に合うチェキはありません" />}>
      {(groups) => (
        <div className={s.memberList}>
          {groups.map(({ id, items, total }) => {
            const m = id === NONE ? undefined : idx.member(id);
            const g = idx.group(m?.groupId);
            const name = id === NONE ? 'メンバー未設定' : (m?.name ?? 'メンバー');
            return (
              <section key={id} aria-label={`${name}のチェキ`} className={s.memberSection}>
                <div className={s.memberHeadWrap}>
                  <Link to={hrefOf(id)} className={s.memberHead} aria-label={`${name}のチェキを一覧で見る（${COUNT_LABEL.album} ${total}枚）`}>
                    {m ? <Swatch color={m.color.hex} size={14} /> : <span className={s.noneMark} aria-hidden />}
                    <span className={s.mhText}>
                      <span className={s.mhName}>{name}</span>
                      <span className={s.mhGroup}>{id === NONE ? 'あとで「編集する」からメンバーを選べます' : g?.name}</span>
                    </span>
                    <span className={`${s.mhCount} num`}>
                      {total}
                      <small>枚</small>
                    </span>
                    <Icon name="chevron" size={18} />
                  </Link>
                </div>
                <div className={s.strip}>
                  {items.map((c) => (
                    <Tile key={c.id} c={c} idx={idx} />
                  ))}
                  {total > STRIP_MAX && (
                    <Link to={hrefOf(id)} className={s.moreTile}>
                      <span className="num">全{total}枚</span>を見る
                      <Icon name="chevron" size={16} />
                    </Link>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </QueryView>
  );
}
