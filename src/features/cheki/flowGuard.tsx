import { useCallback, useEffect, useRef } from 'react';
import { useBlocker, useNavigate } from 'react-router';
import { Button, ButtonRow, Sheet } from '../../components';
import { clearDraft, isFlowDone } from './draftStore';

/** 追加の流れの画面（取り込み・編集・情報）。この中の行き来では確かめない（途中の値は draftStore にある） */
const FLOW = '/cheki/new';

/**
 * 追加の流れの途中で、流れの外へ出るときの確認。
 * 画像を選んだあと（active）だけ出す。流れの中（編集に戻る・取り込みに戻る）は止めない。
 * 「やめる」を選んだら途中の画像と入力を消す。登録のあとの移動は allowLeave() を呼んでから。
 * 入力の確認（components の useLeaveGuard）と同じ見た目にしている。
 */
export function useAddFlowGuard(active: boolean) {
  const skip = useRef(false);
  const blocker = useBlocker(({ nextLocation }) => active && !skip.current && !nextLocation.pathname.startsWith(FLOW));
  const allowLeave = useCallback(() => {
    skip.current = true;
  }, []);
  const element = (
    <Sheet open={blocker.state === 'blocked'} title="チェキの追加をやめますか？" onClose={() => blocker.reset?.()}>
      <p style={{ marginBottom: 'var(--sp-4)', color: 'var(--c-text-2)', fontSize: 'var(--fs-sm)' }}>選んだ画像と入力した内容は保存されていません。やめると元に戻せません。</p>
      <ButtonRow stack>
        <Button variant="primary" block onClick={() => blocker.reset?.()}>
          追加を続ける
        </Button>
        <Button
          variant="danger"
          block
          onClick={() => {
            clearDraft();
            blocker.proceed?.();
          }}
        >
          追加をやめる
        </Button>
      </ButtonRow>
    </Sheet>
  );
  return { element, allowLeave };
}

/**
 * 登録を終えたあとに、履歴に残った追加の流れの画面（編集・情報）へ戻ってきたら、アルバムへ移す。
 * （詳細の「戻る」で、画像のない編集の画面が出ないように）
 */
export function useLeaveFinishedFlow(hasDraft: boolean) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!hasDraft && isFlowDone()) navigate('/cheki', { replace: true });
  }, [hasDraft, navigate]);
}
