/**
 * 推し活の入力で使う「探して選ぶ」画面（グループ・会場）。
 * 名鑑の全件は並べない。はじめは推し・最近選んだもの・住んでいる地方のものを出し、ほかは名前で探す。
 */
import { useState, type ReactNode } from 'react';
import { Button, ErrorState, Icon, SearchField, Sheet } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { useRegion } from '../../app/region';
import { prefectureName } from '../../domain/area';
import type { Group, ID, Venue } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import s from './activity.module.css';

/** 会場の「名鑑にない会場（名前を入れる）」 */
export const OTHER_VENUE = '__other__';

interface PickItem {
  id: string;
  label: string;
  sub?: string;
}
interface PickSection {
  title: string;
  items: PickItem[];
  note?: string;
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** 探す欄と、見出しごとの選択肢。multi のときは何度でも選べ、「決定」で閉じる */
function PickerSheet({
  open,
  title,
  onClose,
  q,
  onQ,
  placeholder,
  searchLabel,
  top,
  sections,
  loading,
  error,
  onRetry,
  isSelected,
  onPick,
  multi,
}: {
  open: boolean;
  title: string;
  /** 毎回同じ関数を渡す（変わると探す欄から入力の位置が外れる） */
  onClose: () => void;
  q: string;
  onQ: (q: string) => void;
  placeholder: string;
  searchLabel: string;
  top?: ReactNode;
  sections: PickSection[];
  loading: boolean;
  error?: Error;
  onRetry: () => void;
  isSelected: (id: string) => boolean;
  onPick: (id: string) => void;
  multi?: boolean;
}) {
  // 同じものを2つの見出しに出さない
  const seen = new Set<string>();
  const shown = sections.map((sec) => {
    const items = sec.items.filter((it) => !seen.has(it.id));
    items.forEach((it) => seen.add(it.id));
    return { ...sec, items };
  });
  const nothing = shown.every((sec) => sec.items.length === 0);
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <SearchField value={q} onChange={onQ} placeholder={placeholder} label={searchLabel} />
      <div role={multi ? 'group' : 'radiogroup'} aria-label={title} className={s.pickBody}>
        {top}
        {shown.map((sec) =>
          sec.items.length ? (
            <div key={sec.title}>
              <p className={s.pickHead}>{sec.title}</p>
              {sec.items.map((it) => (
                <PickRow key={it.id} label={it.label} sub={it.sub} selected={isSelected(it.id)} multi={multi} onClick={() => onPick(it.id)} />
              ))}
              {sec.note && <p className={s.pickNote}>{sec.note}</p>}
            </div>
          ) : null,
        )}
        {error ? (
          <ErrorState what="候補" error={error} onRetry={onRetry} />
        ) : loading && nothing ? (
          <p className={s.pickNote} role="status">
            読み込み中…
          </p>
        ) : q.trim() && nothing ? (
          <p className={s.empty}>「{q.trim()}」に当たるものはありません。名前の一部やひらがなでも探せます。</p>
        ) : null}
      </div>
      <div className={s.sheetDone}>
        <Button block onClick={onClose}>
          {multi ? '決定' : '閉じる'}
        </Button>
      </div>
    </Sheet>
  );
}

function PickRow({ label, sub, selected, multi, onClick }: { label: string; sub?: string; selected: boolean; multi?: boolean; onClick: () => void }) {
  return (
    <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected} className={s.pickItem} onClick={onClick}>
      <span className={s.pickCheck} data-round={multi ? undefined : ''} aria-hidden>
        {selected && <Icon name="check" size={16} />}
      </span>
      <span className={s.pickText}>
        {label}
        {sub && <small>{sub}</small>}
      </span>
    </button>
  );
}

const STATUS: Record<Group['status'], string> = { active: '', hiatus: '・活動休止中', disbanded: '・解散' };
const groupItem = (g: Group): PickItem => ({ id: g.id, label: g.name, sub: `${prefectureName(g.prefectureId)}${STATUS[g.status]}` });
const venueItem = (v: Venue): PickItem => ({ id: v.id, label: v.name, sub: `${prefectureName(v.prefectureId)}・${v.city}` });

/**
 * グループを探して選ぶ。はじめは「推しのグループ」「最近選んだグループ」「地方のグループ」を出す。
 * multi=false のときは1組だけ（選ぶと閉じる）。
 */
export function GroupPicker({
  open,
  onClose,
  value,
  onChange,
  multi = true,
  title,
}: {
  open: boolean;
  onClose: () => void;
  value: ID[];
  onChange: (ids: ID[]) => void;
  multi?: boolean;
  title: string;
}) {
  const [q, setQ] = useState('');
  const dir = useDirectoryIndex();
  const { region } = useRegion();
  const nq = q.trim();

  const base = useQuery(
    async (r) => {
      if (!open) return undefined;
      const [oshi, records, regional] = await Promise.all([r.oshi.list(), r.activity.listRecords(), r.directory.listGroups({ regionId: region.id, limit: 30 })]);
      const oshiMemberIds = oshi.filter((o) => o.targetType === 'member').map((o) => o.targetId);
      const members = oshiMemberIds.length ? (await r.directory.getMany({ memberIds: oshiMemberIds })).members : [];
      const oshiIds = uniq([...oshi.filter((o) => o.targetType === 'group').map((o) => o.targetId), ...members.map((m) => m.groupId)]);
      const recentIds = uniq(records.flatMap((x) => x.groupIds)).slice(0, 8);
      const batch = await r.directory.getMany({ groupIds: uniq([...oshiIds, ...recentIds]) });
      dir.prime({ groups: [...batch.groups, ...regional], members });
      const byId = new Map([...batch.groups, ...regional].map((g) => [g.id, g]));
      const pick = (ids: ID[]) => ids.map((id) => byId.get(id)).filter((g): g is Group => !!g);
      return { oshi: pick(oshiIds), recent: pick(recentIds), regional };
    },
    [open, region.id],
    ['oshi', 'activity'],
  );
  const found = useQuery(
    async (r) => {
      if (!open || !nq) return undefined;
      const list = await r.directory.listGroups({ q: nq, limit: 40 });
      dir.prime({ groups: list });
      return list;
    },
    [open, nq],
    ['directory'],
    // 打ちかけの間は、前の言葉の結果を出したまま次を探す（ちらつかないように）
    { keepPrevious: (p, n) => p[0] === n[0] },
  );

  const sections: PickSection[] = nq
    ? [{ title: '探した結果', items: (found.data ?? []).map(groupItem), note: (found.data?.length ?? 0) >= 40 ? '多いときは、名前をもう少し入れてください。' : undefined }]
    : [
        { title: '推しのグループ', items: (base.data?.oshi ?? []).map(groupItem) },
        { title: '最近選んだグループ', items: (base.data?.recent ?? []).map(groupItem) },
        { title: `${region.name}のグループ`, items: (base.data?.regional ?? []).map(groupItem), note: 'ほかのグループは、上の欄で名前から探せます。' },
      ];
  const st = nq ? found : base;

  return (
    <PickerSheet
      open={open}
      title={title}
      onClose={onClose}
      q={q}
      onQ={setQ}
      placeholder="グループ名・読みで探す"
      searchLabel="グループを探す"
      top={
        multi ? undefined : (
          <PickRow
            label="選ばない"
            selected={value.length === 0}
            onClick={() => {
              onChange([]);
              onClose();
            }}
          />
        )
      }
      sections={sections}
      loading={st.loading}
      error={st.error}
      onRetry={st.reload}
      isSelected={(id) => value.includes(id)}
      multi={multi}
      onPick={(id) => {
        if (multi) onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
        else {
          onChange([id]);
          onClose();
        }
      }}
    />
  );
}

/**
 * 会場を探して選ぶ（1つ）。value は会場の ID・OTHER_VENUE（名鑑にない会場）・''（選ばない）。
 * はじめは「最近行った会場」「地方の会場」を出す。
 */
export function VenuePicker({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: string; onPick: (v: string) => void }) {
  const [q, setQ] = useState('');
  const dir = useDirectoryIndex();
  const { region } = useRegion();
  const nq = q.trim();

  const base = useQuery(
    async (r) => {
      if (!open) return undefined;
      const [records, regional] = await Promise.all([r.activity.listRecords(), r.directory.listVenues({ regionId: region.id, limit: 30 })]);
      const recentIds = uniq(records.map((x) => x.venueId).filter((id): id is ID => !!id)).slice(0, 8);
      const batch = recentIds.length ? await r.directory.getMany({ venueIds: recentIds }) : { venues: [] as Venue[] };
      dir.prime({ venues: [...batch.venues, ...regional] });
      const byId = new Map(batch.venues.map((v) => [v.id, v]));
      return { recent: recentIds.map((id) => byId.get(id)).filter((v): v is Venue => !!v), regional };
    },
    [open, region.id],
    ['activity'],
  );
  const found = useQuery(
    async (r) => {
      if (!open || !nq) return undefined;
      const list = await r.directory.listVenues({ q: nq, limit: 40 });
      dir.prime({ venues: list });
      return list;
    },
    [open, nq],
    ['directory'],
    // 打ちかけの間は、前の言葉の結果を出したまま次を探す（ちらつかないように）
    { keepPrevious: (p, n) => p[0] === n[0] },
  );

  const sections: PickSection[] = nq
    ? [{ title: '探した結果', items: (found.data ?? []).map(venueItem) }]
    : [
        { title: '最近行った会場', items: (base.data?.recent ?? []).map(venueItem) },
        { title: `${region.name}の会場`, items: (base.data?.regional ?? []).map(venueItem), note: 'ほかの会場は、上の欄で名前から探せます。' },
      ];
  const st = nq ? found : base;
  const choose = (v: string) => {
    onPick(v);
    onClose();
  };

  return (
    <PickerSheet
      open={open}
      title="会場"
      onClose={onClose}
      q={q}
      onQ={setQ}
      placeholder="会場名・市区町村で探す"
      searchLabel="会場を探す"
      top={
        <>
          <PickRow label="選ばない" selected={value === ''} onClick={() => choose('')} />
          <PickRow label="名鑑にない会場（名前を入れる）" selected={value === OTHER_VENUE} onClick={() => choose(OTHER_VENUE)} />
        </>
      }
      sections={sections}
      loading={st.loading}
      error={st.error}
      onRetry={st.reload}
      isSelected={(id) => id === value}
      onPick={choose}
    />
  );
}
