import { useCallback, useRef } from 'react';
import { useBlocker } from 'react-router';
import { Sheet } from './Sheet';
import { Button, ButtonRow } from './Button';

/**
 * 入力の途中で画面を離れるときの確認。変更があるときだけ出す。
 * 保存のあとの移動は allowLeave() を呼んでから navigate する（確認を出さない）。
 */
export function useLeaveGuard(dirty: boolean, opts: { onDiscard?: () => void } = {}) {
  const skip = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !skip.current && currentLocation.pathname !== nextLocation.pathname);
  const allowLeave = useCallback(() => {
    skip.current = true;
  }, []);
  const element = (
    <Sheet open={blocker.state === 'blocked'} title="入力した内容を捨てますか？" onClose={() => blocker.reset?.()}>
      <p style={{ marginBottom: 'var(--sp-4)', color: 'var(--c-text-2)', fontSize: 'var(--fs-sm)' }}>まだ保存していません。捨てると元に戻せません。</p>
      <ButtonRow stack>
        <Button variant="primary" block onClick={() => blocker.reset?.()}>
          入力を続ける
        </Button>
        <Button
          variant="danger"
          block
          onClick={() => {
            opts.onDiscard?.();
            blocker.proceed?.();
          }}
        >
          捨てて移動する
        </Button>
      </ButtonRow>
    </Sheet>
  );
  return { element, allowLeave };
}
