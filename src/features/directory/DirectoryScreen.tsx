import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Badge, Button, ChipGroup, EmptyState, ErrorState, GroupMark, Icon, List, ListHeading, ListRow, Monogram, QueryView, Screen, SearchField, Segmented, Sheet, Swatch } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import type { DirectoryBatch, DirectoryKind, DirectoryQuery, Repositories } from '../../data/repositories';
import { REGIONS, prefectureName } from '../../domain/area';
import { KANA_ROWS, kanaRow } from '../../domain/format';
import { currentAffiliations } from '../../domain/member';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useSettings } from '../../app/SettingsProvider';
import { useRegion } from '../../app/region';
import type { Agency, Group, Member, Venue } from '../../domain/types';
import { loadKindFilter, loadShown, rowLabel, saveKindFilter, saveShown } from './filters';
import { groupStatusLabel } from './labels';
import s from './Directory.module.css';

type Tab = DirectoryKind;
const TABS: { value: Tab; label: string }[] = [
  { value: 'groups', label: 'グループ' },
  { value: 'members', label: 'メンバー' },
  { value: 'agencies', label: '事務所' },
  { value: 'venues', label: 'ライブハウス' },
];
const PLACEHOLDER: Record<Tab, string> = {
  groups: 'グループ名・ジャンルで探す',
  members: '名前・グループ・メンバーカラーで探す',
  agencies: '事務所名で探す',
  venues: '会場名・市区町村で探す',
};
/** 1回に読む件数（全国に広げても一度に全部を読まない） */
const PAGE = 30;

type Item = Group | Member | Agency | Venue;
interface DirData {
  /** どの条件で読んだものか（条件が変わったら前の結果を使わない） */
  key: string;
  tab: Tab;
  items: Item[];
  total: number;
  /** グループごとのいまのメンバー数（見えているグループの分だけ） */
  memberCounts: Record<string, number>;
}

function listOf(r: Repositories, tab: Tab, query: DirectoryQuery): Promise<Item[]> {
  switch (tab) {
    case 'members':
      return r.directory.listMembers(query);
    case 'agencies':
      return r.directory.listAgencies(query);
    case 'venues':
      return r.directory.listVenues(query);
    default:
      return r.directory.listGroups(query);
  }
}
function batchOf(tab: Tab, items: Item[]): Partial<DirectoryBatch> {
  switch (tab) {
    case 'members':
      return { members: items as Member[] };
    case 'agencies':
      return { agencies: items as Agency[] };
    case 'venues':
      return { venues: items as Venue[] };
    default:
      return { groups: items as Group[] };
  }
}

/**
 * 名鑑：グループ・メンバー・事務所・ライブハウスの一覧と検索。
 * 状態は URL（?tab=…&q=…&pref=…&row=…）に持つので、詳細から戻っても続きから。
 * 一覧は 30件ずつ読み、「もっと見る」で続きを読む。
 */
export function DirectoryScreen() {
  const { settings } = useSettings();
  const { region, prefectures, allLabel } = useRegion();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = TABS.some((t) => t.value === tabParam) ? (tabParam as Tab) : 'groups';
  const q = params.get('q') ?? '';
  const rowParam = params.get('row') ?? '';
  const row = KANA_ROWS.includes(rowParam) ? rowParam : '';
  // 地域：URL の指定（「すべて」も pref=all として残す）→ 設定の初期地域 → すべて
  const validPref = (p: string | null | undefined): p is string => !!p && (p === 'all' || prefectures.some((x) => x.id === p));
  const prefParam = params.get('pref');
  const pref = validPref(prefParam) ? prefParam : validPref(settings.defaultPrefectureId) ? settings.defaultPrefectureId : 'all';

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  // 地方を切り替えたら、前の地方の都道府県の指定は外す（検索語と五十音の行はそのまま）
  useEffect(() => {
    if (prefParam && !validPref(prefParam)) set({ pref: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region.id, prefParam]);

  // 種類ごとに検索語と行を覚える（切り替えると、その種類の前の条件に戻る）
  useEffect(() => {
    saveKindFilter(tab, { q, row });
  }, [tab, q, row]);
  const changeTab = (next: Tab) => {
    if (next === tab) return;
    saveKindFilter(tab, { q, row });
    const f = loadKindFilter(next);
    set({ tab: next, q: f.q, row: f.row });
  };

  const dir = useDirectoryIndex();
  const query: DirectoryQuery = useMemo(() => ({ q, regionId: region.id, prefectureId: pref, kanaRow: row || undefined }), [q, region.id, pref, row]);
  const key = JSON.stringify([tab, query]);

  // 「もっと見る」で広げた件数（条件が変わると最初の 30件に戻る）
  const [shownState, setShownState] = useState(() => ({ key, n: loadShown(key, PAGE) }));
  const shown = shownState.key === key ? shownState.n : PAGE;
  const showMore = () => {
    const n = shown + PAGE;
    setShownState({ key, n });
    saveShown(key, n);
  };

  // 読んだ分は覚えておき、「もっと見る」では続きの分だけを読む。
  // それ以外の読み直し（もう一度読む・名鑑の更新・画面に戻ったとき）は、件数も中身も最初から読み直す
  const acc = useRef<(DirData & { shown: number }) | null>(null);
  const state = useQuery<DirData>(
    async (r) => {
      const prev = acc.current?.key === key && shown > acc.current.shown ? acc.current : undefined;
      const have = prev ? prev.items.slice(0, shown) : [];
      const total = prev ? prev.total : await r.directory.count(tab, query);
      const need = Math.min(shown, total) - have.length;
      const more = need > 0 ? await listOf(r, tab, { ...query, offset: have.length, limit: need }) : [];
      let memberCounts = prev?.memberCounts ?? {};
      if (tab === 'groups' && more.length) {
        memberCounts = { ...memberCounts, ...(await r.directory.memberCounts(more.map((x) => x.id))) };
      }
      if (tab === 'members' && more.length) {
        // 所属グループの名前を出すため、見えているメンバーの所属だけをまとめて引く
        const groupIds = [...new Set((more as Member[]).flatMap((m) => [m.groupId, ...currentAffiliations(m).map((a) => a.groupId)]))];
        const batch = await r.directory.getMany({ groupIds });
        dir.prime({ groups: batch.groups });
      }
      dir.prime(batchOf(tab, more));
      const data: DirData = { key, tab, items: [...have, ...more], total, memberCounts };
      acc.current = { ...data, shown };
      return data;
    },
    [key, shown],
    ['directory'],
    // 前の結果は残す（下で、いまの条件の結果かを key で確かめて出し分ける）
    { keepPrevious: true },
  );
  // 条件が変わって読み直している間は、同じ種類の前の結果を出しておく（ちらつかないように）
  const fresh = state.data?.key === key ? state.data : undefined;
  const data = fresh ?? (state.data?.tab === tab && !state.error ? state.data : undefined);
  const moreFailed = !!fresh && !!state.error;

  const prefOptions = [
    { value: 'all', label: allLabel },
    ...prefectures.map((p) => ({ value: p.id, label: p.name })),
    ...(REGIONS.some((r) => !r.available) ? [{ value: 'soon', label: 'ほかの地方（準備中）', disabled: true }] : []),
  ];

  const sections = useMemo(() => {
    const items = data?.items ?? [];
    if (row) return [{ row, items }];
    const map = new Map<string, Item[]>();
    for (const it of items) {
      const r = kanaRow(it.kana);
      map.set(r, [...(map.get(r) ?? []), it]);
    }
    return KANA_ROWS.filter((r) => map.has(r)).map((r) => ({ row: r, items: map.get(r)! }));
  }, [data, row]);

  const [indexOpen, setIndexOpen] = useState(false);
  const closeIndex = useCallback(() => setIndexOpen(false), []);

  const conditions = [pref !== 'all' ? prefectureName(pref) : '', row ? rowLabel(row) : ''].filter(Boolean);
  const narrowed = !!row || pref !== 'all';
  const emptyBody =
    q && narrowed
      ? 'ことばを短くするか、地域・五十音の条件を外してください。'
      : q
        ? 'ことばを短くするか、別のことばで探してください。'
        : narrowed
          ? '地域・五十音の条件を外すと見つかるかもしれません。'
          : 'まだ掲載がありません。';

  return (
    <Screen
      title="名鑑"
      label="DIRECTORY"
      root
      toolbar={
        <div className={s.toolbar}>
          <Segmented label="名鑑の種類" options={TABS} value={tab} onChange={changeTab} />
          <SearchField label="名鑑を検索" value={q} placeholder={PLACEHOLDER[tab]} onChange={(v) => set({ q: v })} />
        </div>
      }
    >
      <div className={s.pad}>
        <div className={s.region}>
          <ChipGroup label="地域" options={prefOptions} value={pref} onChange={(v) => set({ pref: v })} />
        </div>
        <div className={s.meta}>
          <p aria-live="polite">
            {data && (
              <>
                <span className="num">{data.total}</span>件
              </>
            )}
            {conditions.length > 0 && <span>（{conditions.join('・')}）</span>}
          </p>
          <div className={s.metaActions}>
            {row && (
              <button type="button" className={s.rowChip} onClick={() => set({ row: '' })} aria-label={`${rowLabel(row)}の絞り込みを外す`}>
                {rowLabel(row)}
                <Icon name="close" size={16} />
              </button>
            )}
            <button type="button" className={s.indexBtn} onClick={() => setIndexOpen(true)} aria-haspopup="dialog">
              五十音
            </button>
          </div>
        </div>

        <QueryView
          state={{ data, loading: state.loading, error: state.error, reload: state.reload }}
          what="名鑑"
          isEmpty={(d) => d.total === 0}
          empty={
            <EmptyState
              icon="search"
              title="見つかりませんでした"
              body={emptyBody}
              action={
                q || narrowed ? (
                  <Button variant="secondary" onClick={() => set({ q: '', row: '', pref: 'all' })}>
                    条件を外して探す
                  </Button>
                ) : undefined
              }
            />
          }
        >
          {(d) => (
            <>
              <List label={TABS.find((t) => t.value === tab)?.label}>
                {sections.map(({ row: r, items }) => [
                  <ListHeading key={`h-${r}`}>{rowLabel(r)}</ListHeading>,
                  ...items.map((it) => <DirRow key={it.id} tab={d.tab} item={it} counts={d.memberCounts} dir={dir} />),
                ])}
              </List>
              {moreFailed ? (
                <ErrorState what="続き" error={state.error} onRetry={state.reload} />
              ) : (
                d.items.length < d.total && (
                  <div className={s.moreWrap}>
                    <Button variant="secondary" block onClick={showMore} disabled={state.loading}>
                      もっと見る（あと<span className="num">{d.total - d.items.length}</span>件）
                    </Button>
                  </div>
                )
              )}
            </>
          )}
        </QueryView>
        <p className={s.footnote}>
          掲載は{region.name}（{prefectures.map((p) => p.name).join('・')}）。ほかの地方は準備中です。データはすべて仮のものです。
        </p>
      </div>

      <Sheet open={indexOpen} title="五十音で絞り込む" onClose={closeIndex}>
        <KanaIndex
          tab={tab}
          query={{ q, regionId: region.id, prefectureId: pref }}
          row={row}
          onPick={(r) => {
            set({ row: r });
            setIndexOpen(false);
          }}
        />
      </Sheet>
    </Screen>
  );
}

/** 五十音の索引（行ごとの件数つき。0件の行は押せない）。開いたときだけ件数を読む */
function KanaIndex({ tab, query, row, onPick }: { tab: Tab; query: DirectoryQuery; row: string; onPick: (row: string) => void }) {
  const counts = useQuery(
    (r) => Promise.all(KANA_ROWS.map((k) => r.directory.count(tab, { ...query, kanaRow: k }))),
    [tab, JSON.stringify(query)],
    ['directory'],
  );
  return (
    <div className={s.kana}>
      <button type="button" className={s.kanaAll} aria-pressed={!row} onClick={() => onPick('')}>
        すべての行
      </button>
      <div className={s.kanaGrid} role="radiogroup" aria-label="五十音の行">
        {KANA_ROWS.map((k, i) => {
          const n = counts.data?.[i];
          return (
            <button key={k} type="button" role="radio" aria-checked={row === k} className={s.kanaCell} disabled={n === 0 && row !== k} onClick={() => onPick(k)}>
              <span className={s.kanaLabel}>{k === 'A–Z' ? 'A–Z' : k === '他' ? 'その他' : `${k}行`}</span>
              <span className={s.kanaCount}>
                {n === undefined ? ' ' : (
                  <>
                    <span className="num">{n}</span>件
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {counts.error && <p className={s.small}>件数を読み込めませんでした。行は選べます。</p>}
    </div>
  );
}

function DirRow({ tab, item, counts, dir }: { tab: Tab; item: Item; counts: Record<string, number>; dir: DirectoryIndex }) {
  switch (tab) {
    case 'groups': {
      const g = item as Group;
      const n = counts[g.id];
      return (
        <ListRow
          to={`/directory/groups/${g.id}`}
          leading={<GroupMark name={g.name} />}
          title={g.name}
          meta={
            <>
              {prefectureName(g.prefectureId)}・{g.formedOn.slice(0, 4)}年結成
              {n !== undefined && (
                <>
                  ・<span className="num">{n}</span>人
                </>
              )}{' '}
              {g.status !== 'active' && <Badge tone="muted">{groupStatusLabel(g.status)}</Badge>}
            </>
          }
        />
      );
    }
    case 'members': {
      const m = item as Member;
      const groupNames = currentAffiliations(m)
        .map((a) => dir.group(a.groupId)?.name)
        .filter(Boolean);
      return (
        <ListRow
          to={`/directory/members/${m.id}`}
          leading={<Monogram name={m.name} color={m.color.hex} />}
          overline={groupNames.length ? groupNames.join('・') : dir.group(m.groupId)?.name}
          title={m.name}
          meta={
            <span className={s.memberMeta}>
              <Swatch color={m.color.hex} />
              <span>
                {m.color.name}
                {m.birthday && `・${m.birthday.month}/${m.birthday.day}生まれ`}
              </span>
            </span>
          }
        />
      );
    }
    case 'agencies': {
      const a = item as Agency;
      return <ListRow to={`/directory/agencies/${a.id}`} title={a.name} meta={`${prefectureName(a.prefectureId)}${a.foundedYear ? `・${a.foundedYear}年設立` : ''}`} />;
    }
    case 'venues': {
      const v = item as Venue;
      return <ListRow to={`/directory/venues/${v.id}`} title={v.name} meta={`${v.city}・${v.capacity ? `収容 約${v.capacity}人` : '収容人数 不明'}`} />;
    }
  }
}
