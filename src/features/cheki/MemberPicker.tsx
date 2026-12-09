import { useMemo, useState } from 'react';
import { Button, Field, Icon, SearchField, Sheet, Swatch } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { normalizeForSearch } from '../../domain/format';
import type { Member } from '../../domain/types';
import type { DirectoryIndex } from '../../hooks/useDirectoryIndex';
import s from './cheki.module.css';

/** 写っているメンバーを選ぶ（推しを上に、ほかはグループごと） */
export function MemberPicker({ idx, value, onChange }: { idx: DirectoryIndex; value: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const { data: oshi } = useQuery((r) => r.oshi.list(), []);
  const oshiIds = useMemo(() => (oshi ?? []).filter((o) => o.targetType === 'member').map((o) => o.targetId), [oshi]);

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const nq = normalizeForSearch(q);
  const hit = (m: Member) => !nq || [m.name, m.kana, idx.group(m.groupId)?.name ?? ''].some((f) => normalizeForSearch(f).includes(nq));

  const sections = useMemo(() => {
    const out: { title: string; members: Member[] }[] = [];
    const mine = oshiIds.map((id) => idx.member(id)).filter((m): m is Member => !!m);
    if (mine.length) out.push({ title: '推し', members: mine });
    for (const g of idx.groups) {
      const ms = idx.members.filter((m) => m.groupId === g.id);
      if (ms.length) out.push({ title: g.name, members: ms });
    }
    return out;
  }, [idx, oshiIds]);

  return (
    <Field label="写っているメンバー" hint="あとで直せます。複数選べます。">
      {value.length > 0 && (
        <ul className={s.picked}>
          {value.map((id) => {
            const m = idx.member(id);
            return (
              <li key={id} className={s.pickedRow}>
                {m && <Swatch color={m.color.hex} size={12} />}
                <span className={s.pickedName}>
                  {m?.name ?? '（名鑑にないメンバー）'}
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
      <Button variant="secondary" size="sm" icon="plus" onClick={() => setOpen(true)}>
        {value.length ? 'メンバーを選び直す' : 'メンバーを選ぶ'}
      </Button>
      <Sheet open={open} title="写っているメンバー" onClose={() => setOpen(false)}>
        <SearchField value={q} onChange={setQ} placeholder="名前・グループ名で探す" label="メンバーを探す" />
        <div className={s.pickList}>
          {sections.map((sec) => {
            const ms = sec.members.filter(hit);
            if (!ms.length) return null;
            return (
              <div key={sec.title} role="group" aria-label={sec.title}>
                <p className={s.pickGroup}>{sec.title}</p>
                {ms.map((m) => (
                  <button key={`${sec.title}-${m.id}`} type="button" role="checkbox" aria-checked={value.includes(m.id)} className={s.pickItem} onClick={() => toggle(m.id)}>
                    <span className={s.check} aria-hidden>
                      {value.includes(m.id) && <Icon name="check" size={16} />}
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
                ))}
              </div>
            );
          })}
        </div>
        <div className={s.sheetDone}>
          <Button block onClick={() => setOpen(false)}>
            {value.length ? `${value.length}人を選んで閉じる` : '閉じる'}
          </Button>
        </div>
      </Sheet>
    </Field>
  );
}
