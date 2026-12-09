import { useEffect, useMemo, useState } from 'react';
import { Button, Field, Icon, SearchField, Sheet, Swatch } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import type { ID, Member, OshiLevel } from '../../domain/types';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import s from './cheki.module.css';

const PAGE = 30;
const RECENT_MAX = 12;
const LEVEL_ORDER: Record<OshiLevel, number> = { main: 0, oshi: 1, interested: 2 };

/** 入力が止まってから検索する（1文字ごとに名鑑を引かない） */
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * 写っているメンバーを選ぶ。
 * 名鑑の全件は読まない。はじめは「この参戦記録のメンバー」「推し」「最近のチェキ」を出し、
 * ほかのメンバーは名前・グループ名で検索して（名鑑の窓口に問い合わせて）選ぶ。
 */
export function MemberPicker({ value, onChange, suggestedIds = [], suggestedTitle = 'この参戦記録のメンバー' }: { value: ID[]; onChange: (ids: ID[]) => void; suggestedIds?: ID[]; suggestedTitle?: string }) {
  const idx = useDirectoryIndex();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 250);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [dq]);

  const oshi = useQuery((r) => (open ? r.oshi.list() : Promise.resolve(undefined)), [open], ['oshi']);
  const recent = useQuery((r) => (open ? r.cheki.list() : Promise.resolve(undefined)), [open], ['cheki']);
  // 1件多く引いて「もっと見る」があるかを知る
  const found = useQuery((r) => (open && dq ? r.directory.listMembers({ q: dq, includeGraduated: true, limit: limit + 1 }) : Promise.resolve(undefined)), [open, dq, limit], ['directory'], {
    keepPrevious: (p, n) => p[0] === n[0] && p[1] === n[1],
  });
  const prime = idx.prime;
  useEffect(() => {
    if (found.data?.length) prime({ members: found.data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found.data]);

  const sections = useMemo(() => {
    const seen = new Set<ID>();
    const take = (ids: ID[]) => ids.filter((id) => (seen.has(id) ? false : (seen.add(id), true)));
    const out: { title: string; ids: ID[] }[] = [];
    const sug = take(suggestedIds);
    if (sug.length) out.push({ title: suggestedTitle, ids: sug });
    const mine = take(
      (oshi.data ?? [])
        .filter((o) => o.targetType === 'member')
        .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
        .map((o) => o.targetId),
    );
    if (mine.length) out.push({ title: '推し', ids: mine });
    const rec: ID[] = [];
    for (const c of recent.data ?? []) for (const id of c.memberIds) if (!rec.includes(id)) rec.push(id);
    const recIds = take(rec).slice(0, RECENT_MAX);
    if (recIds.length) out.push({ title: '最近のチェキ', ids: recIds });
    return out;
  }, [suggestedIds, suggestedTitle, oshi.data, recent.data]);

  const toggle = (id: ID) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const results = found.data?.slice(0, limit) ?? [];
  const hasMore = (found.data?.length ?? 0) > limit;
  const searching = !!dq;
  const close = () => {
    setOpen(false);
    setQ('');
  };

  return (
    <Field label="写っているメンバー" hint="複数選べます。あとで編集できます。">
      {value.length > 0 && (
        <ul className={s.picked}>
          {value.map((id) => {
            const m = idx.member(id);
            return (
              <li key={id} className={s.pickedRow}>
                {m && <Swatch color={m.color.hex} size={12} />}
                <span className={s.pickedName}>
                  {m?.name ?? (idx.ready ? '（名鑑にないメンバー）' : '読み込み中…')}
                  <small>{idx.group(m?.groupId)?.name}</small>
                </span>
                <button type="button" className={s.iconBtn} aria-label={`${m?.name ?? 'メンバー'}を外す`} onClick={() => toggle(id)}>
                  <Icon name="close" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="secondary" icon="plus" onClick={() => setOpen(true)}>
        {value.length ? 'メンバーを選び直す' : 'メンバーを選ぶ'}
      </Button>
      <Sheet open={open} title="写っているメンバー" onClose={close}>
        <SearchField value={q} onChange={setQ} placeholder="名前・グループ名で探す" label="メンバーを探す" />
        <div className={s.pickList}>
          {searching ? (
            found.error && !found.data ? (
              <p className={s.pickNote} role="alert">
                検索できませんでした。もう一度お試しください。
              </p>
            ) : !found.data ? (
              <p className={s.pickNote} role="status">
                探しています…
              </p>
            ) : results.length === 0 ? (
              <p className={s.pickNote}>「{dq}」に当てはまるメンバーはいません。</p>
            ) : (
              <div role="group" aria-label="検索の結果">
                <p className={s.pickGroup}>検索の結果</p>
                {results.map((m) => (
                  <PickItem key={m.id} m={m} idx={idx} checked={value.includes(m.id)} onToggle={toggle} />
                ))}
                {hasMore && (
                  <div className={s.pickMore}>
                    <Button variant="text" onClick={() => setLimit((n) => n + PAGE)}>
                      もっと見る
                    </Button>
                  </div>
                )}
              </div>
            )
          ) : (
            <>
              {sections.map((sec) => (
                <div key={sec.title} role="group" aria-label={sec.title}>
                  <p className={s.pickGroup}>{sec.title}</p>
                  {sec.ids.map((id) => {
                    const m = idx.member(id);
                    return m ? <PickItem key={id} m={m} idx={idx} checked={value.includes(id)} onToggle={toggle} /> : null;
                  })}
                </div>
              ))}
              <p className={s.pickNote}>{sections.length ? 'ほかのメンバーは、上の欄で名前・グループ名から探せます。' : '名前・グループ名で探してください。'}</p>
            </>
          )}
        </div>
        <div className={s.sheetDone}>
          <Button block onClick={close}>
            {value.length ? `${value.length}人を選んで閉じる` : '閉じる'}
          </Button>
        </div>
      </Sheet>
    </Field>
  );
}

function PickItem({ m, idx, checked, onToggle }: { m: Member; idx: DirectoryIndex; checked: boolean; onToggle: (id: ID) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} className={s.pickItem} onClick={() => onToggle(m.id)}>
      <span className={s.check} aria-hidden>
        {checked && <Icon name="check" size={16} />}
      </span>
      <Swatch color={m.color.hex} size={12} />
      <span className={s.pickedName}>
        {m.name}
        <small>
          {idx.group(m.groupId)?.name}
          {m.status === 'graduated' ? '・卒業' : ''}
        </small>
      </span>
    </button>
  );
}
