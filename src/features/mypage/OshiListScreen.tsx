import { useEffect, useRef, useState } from 'react';
import { Badge, Button, EmptyState, GroupMark, LinkButton, List, ListRow, Monogram, QueryView, Screen, Section, Sheet, useToast } from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import type { OshiEntry, OshiLevel } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { OSHI_LEVELS, oshiLevelLabel, useMainOshiImpact } from '../shared/OshiControl';
import { loadOshiTargets, type OshiTargets } from './shared';
import s from './mypage.module.css';
import { userMessage } from '../../data/errors';

interface Resolved {
  entry: OshiEntry;
  name: string;
  sub: string;
  color?: string;
  to: string;
}

function resolve(t: OshiTargets, e: OshiEntry): Resolved | null {
  if (e.targetType === 'member') {
    const m = t.members.get(e.targetId);
    if (!m) return null;
    const g = t.groups.get(m.groupId);
    return { entry: e, name: m.name, sub: `${g?.name ?? ''}${m.status === 'graduated' ? '（卒業）' : ''}`, color: m.color.hex, to: `/directory/members/${m.id}` };
  }
  const g = t.groups.get(e.targetId);
  if (!g) return null;
  return { entry: e, name: g.name, sub: 'グループ', to: `/directory/groups/${g.id}` };
}

export function OshiListScreen() {
  const dir = useDirectoryIndex();
  const q = useQuery((r) => loadOshiTargets(r, dir.prime), [], ['oshi']);
  const [selected, setSelected] = useState<Resolved | null>(null);

  return (
    <Screen title="推し一覧" back>
      <QueryView
        state={q}
        what="推し一覧"
        isEmpty={(t) => t.oshi.length === 0}
        empty={
          <EmptyState
            icon="star"
            title="推しはまだ登録されていません"
            body="名鑑のメンバーやグループの画面から「推しに登録」できます。"
            action={<LinkButton to="/directory">名鑑を開く</LinkButton>}
          />
        }
      >
        {(t) => {
          const rows = t.oshi.map((e) => resolve(t, e)).filter((x): x is Resolved => !!x);
          return OSHI_LEVELS.map((level) => {
            const items = rows.filter((r) => r.entry.level === level.id);
            return (
              <Section
                key={level.id}
                title={level.label}
                note={
                  level.id === 'main'
                    ? '最推しは、メンバー1人・グループ1組まで。最推しのメンバーのメンバーカラーは、テーマの「推しカラー」に使われます。'
                    : undefined
                }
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
          });
        }}
      </QueryView>

      <Sheet open={!!selected} title="推しの登録" onClose={() => setSelected(null)}>
        {selected && <LevelSheetBody key={selected.entry.id} selected={selected} onDone={() => setSelected(null)} />}
      </Sheet>
    </Screen>
  );
}

/**
 * 段階を変える・登録を外す（下から出る画面の中身）。
 * 最推しを替えるときは、名鑑と同じ確認（いまの最推しは「推し」になる・推しカラーが変わる）を出す。
 */
function LevelSheetBody({ selected, onDone }: { selected: Resolved; onDone: () => void }) {
  const toast = useToast();
  const { entry } = selected;
  const impact = useMainOshiImpact(entry.targetType, entry.targetId);
  const upsert = useMutation((r, level: OshiLevel) => r.oshi.upsert(entry.targetType, entry.targetId, level), ['oshi']);
  const remove = useMutation((r, id: string) => r.oshi.remove(id), ['oshi']);
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const isMain = entry.level === 'main';
  const typeWord = entry.targetType === 'member' ? 'メンバー' : 'グループ';
  const themeChange =
    impact.themeFollows && impact.newColor && impact.currentColor !== impact.newColor
      ? impact.currentColor
        ? `テーマの「推しカラー」が${impact.currentColor}から${impact.newColor}に変わります。`
        : `テーマの「推しカラー」が${impact.newColor}になります。`
      : undefined;

  const apply = async (level: OshiLevel) => {
    try {
      await upsert.run(level);
    } catch (e) {
      toast(userMessage(e, '変更できませんでした。もう一度お試しください'));
      return;
    }
    onDone();
    toast(
      level === 'main' && !isMain && impact.current
        ? `${selected.name}を「最推し」にしました。${impact.currentName}は「推し」になりました`
        : `${selected.name}を「${oshiLevelLabel(level)}」にしました`,
    );
  };
  const choose = (level: OshiLevel) => {
    // 同じ種類の最推しがほかにいるときは、何が変わるかを見せてから
    if (level === 'main' && !isMain && impact.current) setConfirming(true);
    else void apply(level);
  };

  if (confirming) {
    return (
      <div>
        <h3 className={s.confirmTitle} tabIndex={-1} ref={confirmRef}>
          最推しを替えますか
        </h3>
        <p className={s.small}>
          最推しは{typeWord}
          {entry.targetType === 'member' ? '1人' : '1組'}だけです。
        </p>
        <ul className={s.changes}>
          <li>
            <span className={s.changeWho}>{selected.name}</span>
            <span className={s.changeTo}>→ 最推し</span>
          </li>
          <li>
            <span className={s.changeWho}>いまの最推し「{impact.currentName}」</span>
            <span className={s.changeTo}>→ 推し</span>
          </li>
        </ul>
        {themeChange && <p className={s.small}>{themeChange}</p>}
        <div className={s.stack}>
          <Button variant="primary" block onClick={() => void apply('main')} disabled={upsert.pending}>
            最推しにする
          </Button>
          <Button variant="secondary" block onClick={() => setConfirming(false)}>
            やめる
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={s.sheetName}>
        {selected.color ? <Monogram name={selected.name} color={selected.color} size="sm" /> : <GroupMark name={selected.name} size="sm" />}
        <span>
          {selected.name}
          <span className={s.sheetSub}>
            {selected.sub}・いまは<Badge tone="muted">{oshiLevelLabel(entry.level)}</Badge>
          </span>
        </span>
      </div>
      <div className={s.optionList} role="radiogroup" aria-label="段階を変える">
        {OSHI_LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={entry.level === l.id}
            className={s.option}
            disabled={upsert.pending}
            onClick={() => choose(l.id)}
          >
            <span className={s.optionMark} aria-hidden />
            <span className={s.optionText}>
              {l.label}にする
              {l.id === 'main' && !isMain && impact.current && <span className={s.optionDesc}>いまの最推しは「{impact.currentName}」です。</span>}
              {l.id === 'main' && !isMain && !impact.current && themeChange && <span className={s.optionDesc}>{themeChange}</span>}
            </span>
          </button>
        ))}
      </div>
      <p className={s.small}>最推しは、メンバー1人・グループ1組まで選べます。</p>
      {isMain && impact.themeFollows && <p className={s.small}>最推しから外すと、テーマの「推しカラー」は標準の色に戻ります。</p>}
      <div className={s.stack}>
        <LinkButton to={selected.to} variant="secondary" block>
          名鑑で見る
        </LinkButton>
        <Button
          variant="danger"
          block
          disabled={remove.pending}
          onClick={async () => {
            try {
              await remove.run(entry.id);
            } catch (e) {
              toast(userMessage(e, '登録を外せませんでした。もう一度お試しください'));
              return;
            }
            onDone();
            toast(`${selected.name}の登録を外しました`);
          }}
        >
          登録を外す
        </Button>
      </div>
    </>
  );
}
