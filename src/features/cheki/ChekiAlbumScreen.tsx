import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, EmptyState, HeaderButton, Icon, LinkButton, Loading, Screen, Segmented, Stat, StatGrid, Swatch } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot, todayISO } from '../../domain/date';
import type { Cheki } from '../../domain/types';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { kindLabel } from './labels';
import { ChekiView } from './parts';
import s from './cheki.module.css';

type View = 'all' | 'member';

/** チェキのアルバム。「すべて」（月ごと）と「メンバー別」 */
export function ChekiAlbumScreen() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'member' ? 'member' : 'all';
  const memberFilter = params.get('member') ?? undefined;
  const idx = useDirectoryIndex();
  const { data: chekis, loading } = useQuery((r) => r.cheki.list(), []);

  const setView = (v: View) => setParams(v === 'all' ? {} : { view: v }, { replace: true });
  const filterMember = (id: string | undefined) => setParams(id ? { member: id } : {}, { replace: false });

  const year = todayISO().slice(0, 4);
  const month = todayISO().slice(0, 7);
  const list = chekis ?? [];
  const thisYear = list.filter((c) => c.takenOn.startsWith(year)).length;
  const thisMonth = list.filter((c) => c.takenOn.startsWith(month)).length;

  return (
    <Screen
      root
      label="CHEKI"
      title="チェキ"
      actions={<HeaderButton icon="plus" label="チェキを追加" to="/cheki/new" />}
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
      {loading && !chekis ? (
        <Loading />
      ) : list.length === 0 ? (
        <EmptyState
          icon="cheki"
          title="まだチェキがありません"
          body="撮ったチェキを写真に撮って、日付やメンバーと一緒に残せます。"
          action={<LinkButton to="/cheki/new" icon="plus">チェキを追加</LinkButton>}
        />
      ) : (
        <>
          <div className={s.summary}>
            <StatGrid>
              <Stat label="登録" value={list.length} unit="枚" accent />
              <Stat label={`${Number(year)}年`} value={thisYear} unit="枚" />
              <Stat label="今月" value={thisMonth} unit="枚" />
            </StatGrid>
          </div>
          <div className={s.addRow}>
            <LinkButton to="/cheki/new" variant="secondary" icon="camera" block>
              撮影・画像の取り込み
            </LinkButton>
          </div>
          {view === 'all' ? <AllView chekis={list} idx={idx} memberFilter={memberFilter} onClear={() => filterMember(undefined)} /> : <MemberView chekis={list} idx={idx} onPick={filterMember} />}
        </>
      )}
    </Screen>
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
        <span className="num">{formatDateDot(c.takenOn, false).slice(5)}・{kindLabel(c.kind)}</span>
      </span>
    </Link>
  );
}

function AllView({ chekis, idx, memberFilter, onClear }: { chekis: Cheki[]; idx: DirectoryIndex; memberFilter?: string; onClear: () => void }) {
  const filtered = memberFilter ? chekis.filter((c) => c.memberIds.includes(memberFilter)) : chekis;
  const months = useMemo(() => {
    const m = new Map<string, Cheki[]>();
    for (const c of filtered) {
      const k = c.takenOn.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return [...m.entries()];
  }, [filtered]);
  const fm = idx.member(memberFilter);
  return (
    <>
      {memberFilter && (
        <div className={s.filterBar}>
          <span>
            {fm && <Swatch color={fm.color.hex} />} <strong>{fm?.name ?? 'メンバー'}</strong> のチェキ（{filtered.length}枚）
          </span>
          <Button variant="text" size="sm" onClick={onClear}>
            絞り込みを外す
          </Button>
        </div>
      )}
      {months.map(([ym, items]) => (
        <section key={ym} aria-label={`${Number(ym.slice(0, 4))}年${Number(ym.slice(5))}月`}>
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

function MemberView({ chekis, idx, onPick }: { chekis: Cheki[]; idx: DirectoryIndex; onPick: (id: string) => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, Cheki[]>();
    for (const c of chekis) {
      const ids = c.memberIds.length ? c.memberIds : ['__none'];
      for (const id of ids) m.set(id, [...(m.get(id) ?? []), c]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [chekis]);
  return (
    <div style={{ marginTop: 'var(--sp-4)' }}>
      {groups.map(([id, items]) => {
        const m = idx.member(id);
        const g = idx.group(m?.groupId);
        return (
          <section key={id} aria-label={`${m?.name ?? 'メンバー未設定'}のチェキ`} style={{ borderTop: '1px solid var(--c-line)' }}>
            <div style={{ padding: '0 var(--gutter)' }}>
              {m ? (
                <button type="button" className={s.memberHead} onClick={() => onPick(id)} aria-label={`${m.name}のチェキを一覧で見る（${items.length}枚）`}>
                  <Swatch color={m.color.hex} size={14} />
                  <span className={s.mhText}>
                    <span className={s.mhName}>{m.name}</span>
                    <span className={s.mhGroup}>{g?.name}</span>
                  </span>
                  <span className={`${s.mhCount} num`}>
                    {items.length}
                    <small>枚</small>
                  </span>
                  <Icon name="chevron" size={18} />
                </button>
              ) : (
                <div className={s.memberHead}>
                  <span className={s.mhText}>
                    <span className={s.mhName}>メンバー未設定</span>
                  </span>
                  <span className={`${s.mhCount} num`}>
                    {items.length}
                    <small>枚</small>
                  </span>
                </div>
              )}
            </div>
            <div className={s.strip}>
              {items.slice(0, 8).map((c) => (
                <Tile key={c.id} c={c} idx={idx} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
