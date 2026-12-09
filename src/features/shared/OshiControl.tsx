import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Sheet, useToast } from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { OshiEntry, OshiLevel, OshiTargetType } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useSettings } from '../../app/SettingsProvider';
import s from './OshiControl.module.css';
import { userMessage } from '../../data/errors';

/** 推しの段階。最推しは「メンバー1人」と「グループ1組」まで */
export const OSHI_LEVELS: { id: OshiLevel; label: string; desc: string }[] = [
  { id: 'main', label: '最推し', desc: 'いちばんの推し。メンバー1人・グループ1組まで。' },
  { id: 'oshi', label: '推し', desc: '応援しているメンバー・グループ（何人でも）。' },
  { id: 'interested', label: '気になる', desc: 'これから見に行きたい人・グループ。' },
];
export function oshiLevelLabel(l: OshiLevel): string {
  return OSHI_LEVELS.find((x) => x.id === l)?.label ?? l;
}
/** 段階の説明（メンバーとグループで言い方を分ける） */
export function oshiLevelDesc(l: OshiLevel, targetType: OshiTargetType): string {
  if (l === 'main')
    return targetType === 'member'
      ? 'いちばんの推しメンバー。メンバーは1人だけ。メンバーカラーはテーマの「推しカラー」に使われます。'
      : 'いちばんの推しグループ。グループは1組だけ。';
  return OSHI_LEVELS.find((x) => x.id === l)?.desc ?? '';
}
const TYPE_WORD: Record<OshiTargetType, string> = { member: 'メンバー', group: 'グループ' };

/**
 * 最推しを替えたときに変わること（同じ種類のいまの最推し・テーマの色）。
 * 名鑑の詳細と推し一覧の両方で使えるように分けてある。
 */
export function useMainOshiImpact(targetType: OshiTargetType, targetId: string) {
  const dir = useDirectoryIndex();
  const { settings } = useSettings();
  const { data: list } = useQuery((r) => r.oshi.list(), [], ['oshi']);
  const current = list?.find((o) => o.level === 'main' && o.targetType === targetType && o.targetId !== targetId);
  const nameOf = (o: OshiEntry | undefined) => (!o ? undefined : o.targetType === 'member' ? dir.member(o.targetId)?.name : dir.group(o.targetId)?.name);
  // テーマの「推しカラー」は最推しメンバーの色に合わせる（グループは関係ない）
  const themeFollows = settings.theme.accent === 'oshi' && targetType === 'member';
  return {
    /** いまの最推し（同じ種類・この人以外）。いなければ undefined */
    current,
    currentName: nameOf(current) ?? (current ? `いまの最推しの${TYPE_WORD[targetType]}` : undefined),
    /** テーマが「推しカラー」で、色が変わりうるか */
    themeFollows,
    currentColor: current && targetType === 'member' ? dir.member(current.targetId)?.color.name : undefined,
    newColor: targetType === 'member' ? dir.member(targetId)?.color.name : undefined,
  };
}

/** 推し登録のボタン（名鑑の詳細画面で使う） */
export function OshiControl({ targetType, targetId, name }: { targetType: OshiTargetType; targetId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { data: entry } = useQuery((r) => r.oshi.find(targetType, targetId), [targetType, targetId], ['oshi']);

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
      <Sheet open={open} title={`${name}を登録`} onClose={close}>
        <OshiSheetBody targetType={targetType} targetId={targetId} name={name} entry={entry} onDone={close} />
      </Sheet>
    </>
  );
}

/** 下から出る画面の中身（開いているときだけ作る） */
function OshiSheetBody({ targetType, targetId, name, entry, onDone }: { targetType: OshiTargetType; targetId: string; name: string; entry: OshiEntry | undefined; onDone: () => void }) {
  const toast = useToast();
  const impact = useMainOshiImpact(targetType, targetId);
  const upsert = useMutation((r, level: OshiLevel) => r.oshi.upsert(targetType, targetId, level), ['oshi']);
  const remove = useMutation((r, id: string) => r.oshi.remove(id), ['oshi']);
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const isMain = entry?.level === 'main';
  const apply = async (level: OshiLevel) => {
    try {
      await upsert.run(level);
    } catch (e) {
      toast(userMessage(e, '登録できませんでした。もう一度お試しください'));
      return;
    }
    onDone();
    toast(
      level === 'main' && impact.current
        ? `${name}を「最推し」にしました。${impact.currentName}は「推し」になりました`
        : `${name}を「${oshiLevelLabel(level)}」に登録しました`,
    );
  };
  const choose = (level: OshiLevel) => {
    // 同じ種類の最推しがほかにいるときは、何が変わるかを見せてから
    if (level === 'main' && !isMain && impact.current) setConfirming(true);
    else void apply(level);
  };

  const themeChange =
    impact.themeFollows && impact.newColor && impact.currentColor !== impact.newColor
      ? impact.currentColor
        ? `テーマの「推しカラー」が${impact.currentColor}から${impact.newColor}に変わります。`
        : `テーマの「推しカラー」が${impact.newColor}になります。`
      : undefined;

  if (confirming) {
    return (
      <div className={s.confirm}>
        <h3 className={s.confirmTitle} tabIndex={-1} ref={confirmRef}>
          最推しを替えますか
        </h3>
        <p className={s.confirmNote}>
          最推しは{TYPE_WORD[targetType]}
          {targetType === 'member' ? '1人' : '1組'}だけです。
        </p>
        <ul className={s.changes}>
          <li>
            <span className={s.changeWho}>{name}</span>
            <span className={s.changeTo}>→ 最推し</span>
          </li>
          <li>
            <span className={s.changeWho}>いまの最推し「{impact.currentName}」</span>
            <span className={s.changeTo}>→ 推し</span>
          </li>
        </ul>
        {themeChange && <p className={s.confirmNote}>{themeChange}</p>}
        <div className={s.buttons}>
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
      <ul className={s.options} role="radiogroup" aria-label="推しの段階">
        {OSHI_LEVELS.map((l) => (
          <li key={l.id}>
            <button type="button" role="radio" aria-checked={entry?.level === l.id} className={s.option} onClick={() => choose(l.id)} disabled={upsert.pending}>
              <span className={s.optLabel}>{l.label}</span>
              <span className={s.optDesc}>{oshiLevelDesc(l.id, targetType)}</span>
              {l.id === 'main' && !isMain && impact.current && <span className={s.optDesc}>いまの最推しは「{impact.currentName}」です。</span>}
              {l.id === 'main' && !isMain && !impact.current && themeChange && <span className={s.optDesc}>{themeChange}</span>}
            </button>
          </li>
        ))}
      </ul>
      {isMain && impact.themeFollows && <p className={s.confirmNote}>最推しから外すと、テーマの「推しカラー」は標準の色に戻ります。</p>}
      {entry && (
        <div className={s.buttons}>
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
              toast(`${name}の登録を外しました`);
            }}
          >
            登録を外す
          </Button>
        </div>
      )}
    </>
  );
}
