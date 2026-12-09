import { useState } from 'react';
import { Button, Sheet, useToast } from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { OshiLevel, OshiTargetType } from '../../domain/types';
import s from './OshiControl.module.css';

export const OSHI_LEVELS: { id: OshiLevel; label: string; desc: string }[] = [
  { id: 'main', label: '最推し', desc: 'いちばんの推し。1人（1組）だけ。テーマの「推しカラー」にも使われます。' },
  { id: 'oshi', label: '推し', desc: '応援しているメンバー・グループ。' },
  { id: 'interested', label: '気になる', desc: 'これから見に行きたい人。' },
];
export function oshiLevelLabel(l: OshiLevel): string {
  return OSHI_LEVELS.find((x) => x.id === l)?.label ?? l;
}

/** 推し登録のボタン（名鑑の詳細画面で使う） */
export function OshiControl({ targetType, targetId, name }: { targetType: OshiTargetType; targetId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { data: entry } = useQuery((r) => r.oshi.find(targetType, targetId), [targetType, targetId]);
  const upsert = useMutation((r, level: OshiLevel) => r.oshi.upsert(targetType, targetId, level));
  const remove = useMutation((r, id: string) => r.oshi.remove(id));

  const choose = async (level: OshiLevel) => {
    await upsert.run(level);
    setOpen(false);
    toast(`${name}を「${oshiLevelLabel(level)}」に登録しました`);
  };

  return (
    <>
      {entry ? (
        <Button variant="accent" icon="star" block onClick={() => setOpen(true)} aria-label={`${oshiLevelLabel(entry.level)}に登録済み。変更する`}>
          {oshiLevelLabel(entry.level)}に登録済み
        </Button>
      ) : (
        <Button variant="primary" icon="star" block onClick={() => setOpen(true)}>
          推しに登録
        </Button>
      )}
      <Sheet open={open} title={`${name}を登録`} onClose={() => setOpen(false)}>
        <ul className={s.options} role="radiogroup" aria-label="推しの段階">
          {OSHI_LEVELS.map((l) => (
            <li key={l.id}>
              <button type="button" role="radio" aria-checked={entry?.level === l.id} className={s.option} onClick={() => choose(l.id)} disabled={upsert.pending}>
                <span className={s.optLabel}>{l.label}</span>
                <span className={s.optDesc}>{l.desc}</span>
              </button>
            </li>
          ))}
        </ul>
        {entry && (
          <div style={{ marginTop: 'var(--sp-4)' }}>
            <Button
              variant="danger"
              block
              onClick={async () => {
                await remove.run(entry.id);
                setOpen(false);
                toast(`${name}の登録を外しました`);
              }}
            >
              登録を外す
            </Button>
          </div>
        )}
      </Sheet>
    </>
  );
}
