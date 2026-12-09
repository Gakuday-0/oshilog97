import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Badge, ChipGroup, EmptyState, GroupMark, List, ListHeading, ListRow, Loading, Monogram, Screen, SearchField, Segmented, Swatch } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { PREFECTURES, REGIONS, prefectureName } from '../../domain/area';
import { kanaRow } from '../../domain/format';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useSettings } from '../../app/SettingsProvider';
import type { Agency, Group, Member, Venue } from '../../domain/types';
import { groupStatusLabel } from './labels';
import s from './Directory.module.css';

type Tab = 'groups' | 'members' | 'agencies' | 'venues';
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
type DirData =
  | { tab: 'groups'; items: Group[] }
  | { tab: 'members'; items: Member[] }
  | { tab: 'agencies'; items: Agency[] }
  | { tab: 'venues'; items: Venue[] };

const ROW_ORDER = ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ', 'A–Z', '他'];

/** 名鑑：グループ・メンバー・事務所・ライブハウスの一覧と検索（状態は URL に持つので、詳細から戻っても続きから） */
export function DirectoryScreen() {
  const { settings } = useSettings();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'groups';
  const q = params.get('q') ?? '';
  const pref = params.get('pref') ?? settings.defaultPrefectureId ?? 'all';
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const dir = useDirectoryIndex();
  const query = { q, prefectureId: pref };
  const { data, loading } = useQuery<DirData>(
    async (r) => {
      switch (tab) {
        case 'members':
          return { tab, items: await r.directory.listMembers(query) };
        case 'agencies':
          return { tab, items: await r.directory.listAgencies(query) };
        case 'venues':
          return { tab, items: await r.directory.listVenues(query) };
        default:
          return { tab: 'groups', items: await r.directory.listGroups(query) };
      }
    },
    [tab, q, pref],
  );

  const prefOptions = [
    { value: 'all', label: '東海すべて' },
    ...PREFECTURES.map((p) => ({ value: p.id, label: p.name })),
    ...REGIONS.filter((r) => !r.available).slice(0, 1).map(() => ({ value: 'soon', label: 'ほかの地方（準備中）', disabled: true })),
  ];

  const groupsByRow = useMemo(() => {
    const items: { kana: string; id: string }[] = data && data.tab === tab ? data.items : [];
    const map = new Map<string, typeof items>();
    for (const it of items) {
      const row = kanaRow(it.kana);
      map.set(row, [...(map.get(row) ?? []), it]);
    }
    return ROW_ORDER.filter((r) => map.has(r)).map((r) => ({ row: r, ids: new Set(map.get(r)!.map((x) => x.id)) }));
  }, [data, tab]);

  const jump = (row: string) => document.getElementById(`idx-${row}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const count = data?.tab === tab ? data.items.length : undefined;

  return (
    <Screen
      title="名鑑"
      label="DIRECTORY"
      root
      toolbar={
        <div className={s.toolbar}>
          <Segmented label="名鑑の種類" options={TABS} value={tab} onChange={(v) => set({ tab: v })} />
          <SearchField label="名鑑を検索" value={q} placeholder={PLACEHOLDER[tab]} onChange={(v) => set({ q: v })} />
        </div>
      }
    >
      <div className={s.pad}>
        <div className={s.region}>
          <ChipGroup label="地域" options={prefOptions} value={pref} onChange={(v) => set({ pref: v === 'all' ? '' : v })} />
        </div>
        <div className={s.meta}>
          <p>
            {count !== undefined && (
              <>
                <span className="num">{count}</span>件
              </>
            )}
            {pref !== 'all' && <span>（{prefectureName(pref)}）</span>}
          </p>
          {groupsByRow.length > 1 && (
            <nav className={s.index} aria-label="五十音の索引">
              {groupsByRow.map((g) => (
                <button key={g.row} type="button" onClick={() => jump(g.row)} aria-label={`${g.row}行へ`}>
                  {g.row === 'A–Z' ? 'A' : g.row}
                </button>
              ))}
            </nav>
          )}
        </div>

        {loading && !data ? (
          <Loading />
        ) : count === 0 ? (
          <EmptyState icon="search" title="見つかりませんでした" body="ことばを短くするか、地域を「東海すべて」にしてください。" />
        ) : (
          <List label={TABS.find((t) => t.value === tab)?.label}>
            {data?.tab === tab &&
              groupsByRow.map(({ row, ids }) => [
                <ListHeading key={`h-${row}`} id={`idx-${row}`}>
                  {row === 'A–Z' || row === '他' ? row : `${row}行`}
                </ListHeading>,
                ...renderRows(data, ids, dir),
              ])}
          </List>
        )}
        <p className={s.footnote}>掲載は東海4県（愛知・岐阜・三重・静岡）。全国への拡大は準備中です。データはすべて仮のものです。</p>
      </div>
    </Screen>
  );
}

function renderRows(data: DirData, ids: Set<string>, dir: ReturnType<typeof useDirectoryIndex>) {
  switch (data.tab) {
    case 'groups':
      return data.items.filter((x) => ids.has(x.id)).map((g) => {
        const n = dir.members.filter((m) => m.groupId === g.id && m.status === 'active').length;
        return (
          <ListRow
            key={g.id}
            to={`/directory/groups/${g.id}`}
            leading={<GroupMark name={g.name} />}
            title={g.name}
            meta={
              <>
                {prefectureName(g.prefectureId)}・{g.formedOn.slice(0, 4)}年結成・<span className="num">{n}</span>人 {g.status !== 'active' && <Badge tone="muted">{groupStatusLabel(g.status)}</Badge>}
              </>
            }
          />
        );
      });
    case 'members':
      return data.items.filter((x) => ids.has(x.id)).map((m) => (
        <ListRow
          key={m.id}
          to={`/directory/members/${m.id}`}
          leading={<Monogram name={m.name} color={m.color.hex} />}
          overline={dir.group(m.groupId)?.name}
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
      ));
    case 'agencies':
      return data.items.filter((x) => ids.has(x.id)).map((a) => {
        const n = dir.groups.filter((g) => g.agencyId === a.id).length;
        return <ListRow key={a.id} to={`/directory/agencies/${a.id}`} title={a.name} meta={`${prefectureName(a.prefectureId)}・所属 ${n}組`} />;
      });
    case 'venues':
      return data.items.filter((x) => ids.has(x.id)).map((v) => (
        <ListRow key={v.id} to={`/directory/venues/${v.id}`} title={v.name} meta={`${v.city}・${v.capacity ? `収容 約${v.capacity}人` : '収容人数 不明'}`} />
      ));
  }
}
