import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, ChipGroup, EmptyState, Field, HeaderButton, Icon, LinkButton, QueryView, Screen, Segmented, Select, Sheet, Swatch, type ChipOption } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot, todayISO } from '../../domain/date';
import type { Cheki } from '../../domain/types';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { kindLabel } from './labels';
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

function matches(c: Cheki, f: Filters): boolean {
  if (f.member === NONE ? c.memberIds.length > 0 : f.member && !c.memberIds.includes(f.member)) return false;
  if (f.ym && !c.takenOn.startsWith(f.ym)) return false;
  if (f.tag && !c.tags.includes(f.tag)) return false;
  return true;
}

/**
 * チェキのアルバム。「すべて」（月ごと）と「メンバー別」。
 * 絞り込み（メンバー・撮った月・タグ）は URL の ? に残す：?view=member&member=ID|none&ym=YYYY-MM&tag=タグ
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

  const all = useQuery((r) => r.cheki.list(), [], ['cheki']);
  // 絞り込みは窓口に問い合わせる（件数が増えても画面で全件を読まなくてよいように）
  const hits = useQuery(
    (r) =>
      filtered
        ? r.cheki.list({
            memberId: filters.member && filters.member !== NONE ? filters.member : undefined,
            noMember: filters.member === NONE ? true : undefined,
            month: filters.ym,
            tag: filters.tag,
          })
        : Promise.resolve(undefined),
    [filters.member, filters.ym, filters.tag],
    ['cheki'],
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
        state={all}
        what="チェキ"
        isEmpty={(list) => list.length === 0}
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
        {(list) => (
          <>
            <Summary list={list} />
            {filtered && <FilterBar filters={filters} idx={idx} count={hits.data?.length} onRemove={(k) => patch({ [k]: undefined })} onClear={clearAll} />}
            {filtered && !(view === 'member' && !filters.member) ? (
              <QueryView
                state={hits}
                what="チェキ"
                isEmpty={(l) => l.length === 0}
                empty={<EmptyState title="条件に合うチェキはありません" body="絞り込みの条件を変えるか、外してください。" action={<Button variant="secondary" onClick={clearAll}>条件をすべて外す</Button>} />}
              >
                {(l) => <MonthGrid chekis={l} idx={idx} />}
              </QueryView>
            ) : view === 'member' ? (
              filtered ? (
                <QueryView state={hits} what="チェキ">
                  {(l) => <MemberView chekis={l} idx={idx} params={params} />}
                </QueryView>
              ) : (
                <MemberView chekis={list} idx={idx} params={params} />
              )
            ) : (
              <MonthGrid chekis={list} idx={idx} />
            )}
            <FilterSheet open={sheet} onClose={() => setSheet(false)} list={list} filters={filters} idx={idx} onChange={(p) => patch(p)} onClear={clearAll} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** 枚数のまとめ（1行） */
function Summary({ list }: { list: Cheki[] }) {
  const today = todayISO();
  const year = today.slice(0, 4);
  const month = today.slice(0, 7);
  const thisYear = list.filter((c) => c.takenOn.startsWith(year)).length;
  const thisMonth = list.filter((c) => c.takenOn.startsWith(month)).length;
  return (
    <p className={s.summaryLine}>
      <span>
        {COUNT_LABEL.album} <strong className="num">{list.length}</strong>枚
      </span>
      <span className={s.summarySub}>
        {Number(year)}年 <span className="num">{thisYear}</span>枚・今月 <span className="num">{thisMonth}</span>枚
      </span>
    </p>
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
function FilterSheet({ open, onClose, list, filters, idx, onChange, onClear }: { open: boolean; onClose: () => void; list: Cheki[]; filters: Filters; idx: DirectoryIndex; onChange: (p: Partial<Record<keyof Filters, string | undefined>>) => void; onClear: () => void }) {
  const tags = useQuery((r) => (open ? r.cheki.tags() : Promise.resolve(undefined)), [open], ['cheki']);
  const memberOpts = useMemo(() => {
    const count = new Map<string, number>();
    let none = 0;
    for (const c of list) {
      if (!c.memberIds.length) none += 1;
      for (const id of c.memberIds) count.set(id, (count.get(id) ?? 0) + 1);
    }
    const opts: ChipOption<string>[] = [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => ({ value: id, label: `${idx.member(id)?.name ?? '…'}（${n}）`, swatch: idx.member(id)?.color.hex }));
    if (none) opts.push({ value: NONE, label: `メンバー未設定（${none}）` });
    return [{ value: '', label: '指定しない' }, ...opts];
  }, [list, idx]);
  const months = useMemo(() => [...new Set(list.map((c) => c.takenOn.slice(0, 7)))].sort().reverse(), [list]);
  const tagOpts: ChipOption<string>[] = [{ value: '', label: '指定しない' }, ...(tags.data ?? []).map((t) => ({ value: t.tag, label: `#${t.tag}（${t.count}）` }))];
  const count = list.filter((c) => matches(c, filters)).length;

  return (
    <Sheet open={open} title="チェキを絞り込む" onClose={onClose}>
      <Field label="メンバー">
        <ChipGroup label="メンバー" options={memberOpts} value={filters.member ?? ''} onChange={(v) => onChange({ member: v || undefined })} wrap />
      </Field>
      <Select
        label="撮った月"
        placeholder="指定しない"
        options={months.map((m) => ({ value: m, label: ymLabel(m) }))}
        value={filters.ym ?? ''}
        onValue={(v) => onChange({ ym: v || undefined })}
      />
      <Field label="タグ" hint={tags.data && tags.data.length === 0 ? 'タグはまだありません。チェキの情報でつけられます。' : undefined}>
        {tags.data && tags.data.length > 0 ? (
          <ChipGroup label="タグ" options={tagOpts} value={filters.tag ?? ''} onChange={(v) => onChange({ tag: v || undefined })} wrap />
        ) : tags.data ? null : (
          <p className={s.muted}>読み込み中…</p>
        )}
      </Field>
      <div className={s.sheetDone}>
        <Button block onClick={onClose}>
          {`${count}枚を表示`}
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

function captionFor(c: Cheki, idx: DirectoryIndex): string {
  const names = c.memberIds.map((id) => idx.member(id)?.name.split(/\s+/).pop()).filter(Boolean);
  return names.join('・');
}

function Tile({ c, idx }: { c: Cheki; idx: DirectoryIndex }) {
  const names = c.memberIds.map((id) => idx.member(id)?.name).filter(Boolean).join('・') || 'メンバー未設定';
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

/** 月ごとの一覧 */
function MonthGrid({ chekis, idx }: { chekis: Cheki[]; idx: DirectoryIndex }) {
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
            <small className="num">{items.length}枚</small>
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

/** メンバー別（メンバー未設定のチェキもまとめて出す）。見出しから、そのメンバーの全件の一覧へ */
function MemberView({ chekis, idx, params }: { chekis: Cheki[]; idx: DirectoryIndex; params: URLSearchParams }) {
  const groups = useMemo(() => {
    const m = new Map<string, Cheki[]>();
    for (const c of chekis) {
      const ids = c.memberIds.length ? c.memberIds : [NONE];
      for (const id of ids) m.set(id, [...(m.get(id) ?? []), c]);
    }
    // 未設定はいちばん下
    return [...m.entries()].sort((a, b) => (a[0] === NONE ? 1 : b[0] === NONE ? -1 : b[1].length - a[1].length));
  }, [chekis]);
  const hrefOf = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('view', 'member');
    next.set('member', id);
    return `/cheki?${next.toString()}`;
  };
  if (!groups.length) return <EmptyState title="条件に合うチェキはありません" />;
  return (
    <div className={s.memberList}>
      {groups.map(([id, items]) => {
        const m = id === NONE ? undefined : idx.member(id);
        const g = idx.group(m?.groupId);
        const name = id === NONE ? 'メンバー未設定' : (m?.name ?? 'メンバー');
        return (
          <section key={id} aria-label={`${name}のチェキ`} className={s.memberSection}>
            <div className={s.memberHeadWrap}>
              <Link to={hrefOf(id)} className={s.memberHead} aria-label={`${name}のチェキを一覧で見る（${COUNT_LABEL.album} ${items.length}枚）`}>
                {m ? <Swatch color={m.color.hex} size={14} /> : <span className={s.noneMark} aria-hidden />}
                <span className={s.mhText}>
                  <span className={s.mhName}>{name}</span>
                  <span className={s.mhGroup}>{id === NONE ? 'あとで「編集する」からメンバーを選べます' : g?.name}</span>
                </span>
                <span className={`${s.mhCount} num`}>
                  {items.length}
                  <small>枚</small>
                </span>
                <Icon name="chevron" size={18} />
              </Link>
            </div>
            <div className={s.strip}>
              {items.slice(0, STRIP_MAX).map((c) => (
                <Tile key={c.id} c={c} idx={idx} />
              ))}
              {items.length > STRIP_MAX && (
                <Link to={hrefOf(id)} className={s.moreTile}>
                  <span className="num">全{items.length}枚</span>を見る
                  <Icon name="chevron" size={16} />
                </Link>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
