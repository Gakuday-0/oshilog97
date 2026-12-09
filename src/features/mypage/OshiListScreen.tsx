import { useState } from 'react';
import { Badge, Button, EmptyState, GroupMark, LinkButton, List, ListRow, Monogram, Screen, Section, Sheet, useToast } from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import type { OshiEntry, OshiLevel } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { OSHI_LEVELS, oshiLevelLabel } from '../shared/OshiControl';
import s from './mypage.module.css';

interface Resolved {
  entry: OshiEntry;
  name: string;
  sub: string;
  color?: string;
  to: string;
}

export function OshiListScreen() {
  const dir = useDirectoryIndex();
  const toast = useToast();
  const { data: list } = useQuery((r) => r.oshi.list(), []);
  const upsert = useMutation((r, e: OshiEntry, level: OshiLevel) => r.oshi.upsert(e.targetType, e.targetId, level));
  const remove = useMutation((r, id: string) => r.oshi.remove(id));
  const [selected, setSelected] = useState<Resolved | null>(null);

  const resolve = (e: OshiEntry): Resolved | null => {
    if (e.targetType === 'member') {
      const m = dir.member(e.targetId);
      if (!m) return null;
      const g = dir.group(m.groupId);
      return { entry: e, name: m.name, sub: `${g?.name ?? ''}${m.status === 'graduated' ? '（卒業）' : ''}`, color: m.color.hex, to: `/directory/members/${m.id}` };
    }
    const g = dir.group(e.targetId);
    if (!g) return null;
    return { entry: e, name: g.name, sub: 'グループ', to: `/directory/groups/${g.id}` };
  };

  const rows = (list ?? []).map(resolve).filter((x): x is Resolved => !!x);

  return (
    <Screen title="推し一覧" back>
      {list && rows.length === 0 ? (
        <EmptyState
          icon="star"
          title="推しはまだ登録されていません"
          body="名鑑のメンバーやグループの画面から「推しに登録」できます。"
          action={<LinkButton to="/directory">名鑑を開く</LinkButton>}
        />
      ) : (
        OSHI_LEVELS.map((level) => {
          const items = rows.filter((r) => r.entry.level === level.id);
          return (
            <Section
              key={level.id}
              title={level.label}
              note={level.id === 'main' ? '最推しのメンバーカラーは、テーマの「推しカラー」に使われます。' : undefined}
            >
              {items.length === 0 ? (
                <p className={s.small}>登録はありません。</p>
              ) : (
                <List label={level.label}>
                  {items.map((r) => (
                    <ListRow
                      key={r.entry.id}
                      leading={r.color ? <Monogram name={r.name} color={r.color} size="md" /> : <GroupMark name={r.name} size="md" />}
                      title={r.name}
                      overline={r.sub}
                      meta={r.entry.since ? `${formatDateDot(r.entry.since, false)}から` : undefined}
                      onClick={() => setSelected(r)}
                    />
                  ))}
                </List>
              )}
            </Section>
          );
        })
      )}

      <Sheet open={!!selected} title="推しの登録" onClose={() => setSelected(null)}>
        {selected && (
          <>
            <div className={s.sheetName}>
              {selected.color ? <Monogram name={selected.name} color={selected.color} size="sm" /> : <GroupMark name={selected.name} size="sm" />}
              <span>
                {selected.name}
                <span className={s.sheetSub}>
                  {selected.sub}・いまは<Badge tone="muted">{oshiLevelLabel(selected.entry.level)}</Badge>
                </span>
              </span>
            </div>
            <div className={s.optionList} role="radiogroup" aria-label="段階を変える">
              {OSHI_LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={selected.entry.level === l.id}
                  className={s.option}
                  disabled={upsert.pending}
                  onClick={async () => {
                    await upsert.run(selected.entry, l.id);
                    toast(`${selected.name}を「${l.label}」にしました`);
                    setSelected(null);
                  }}
                >
                  <span className={s.optionMark} aria-hidden />
                  {l.label}にする
                </button>
              ))}
            </div>
            <div className={s.stack}>
              <LinkButton to={selected.to} variant="secondary" block>
                名鑑で見る
              </LinkButton>
              <Button
                variant="danger"
                block
                disabled={remove.pending}
                onClick={async () => {
                  await remove.run(selected.entry.id);
                  toast(`${selected.name}の登録を外しました`);
                  setSelected(null);
                }}
              >
                登録を外す
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
