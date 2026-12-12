import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Button, ButtonRow, Notice, Sheet, linkLabel } from '../components';
import type { OfficialLink } from '../domain/types';
import { openExternal } from '../lib/platform';

const Ctx = createContext<(l: OfficialLink, owner?: string) => void>(() => {});

/**
 * 公式リンクを開く前の確認。アプリの外に出ることを知らせる。
 * 仮データのリンクはすべて example.com。
 */
export function LinkOpenerProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<{ link: OfficialLink; owner?: string } | null>(null);
  const open = useCallback((link: OfficialLink, owner?: string) => setTarget({ link, owner }), []);
  const close = useCallback(() => setTarget(null), []);
  return (
    <Ctx.Provider value={open}>
      {children}
      <Sheet open={!!target} title="外部のサイトを開きます" onClose={close}>
        {target && (
          <>
            <p style={{ fontWeight: 700 }}>
              {target.owner ? `${target.owner}の` : ''}
              {linkLabel(target.link)}
            </p>
            <p style={{ fontSize: 'var(--fs-meta)', color: 'var(--c-text-2)', overflowWrap: 'anywhere', margin: '4px 0 0' }}>{target.link.url}</p>
            {/^https?:\/\/([^/]+\.)?example\.com(\/|$)/.test(target.link.url) ? (
              <Notice title="見本のリンクです" kind="info">
                いまは見本のデータのため、公式のページではなく見本のページが開きます。
              </Notice>
            ) : null}
            <p style={{ fontSize: 'var(--fs-meta)', color: 'var(--c-text-2)', margin: '8px 0 0' }}>端末のブラウザーで開きます。</p>
            <ButtonRow>
              <Button variant="secondary" onClick={close}>
                やめる
              </Button>
              <Button
                icon="external"
                onClick={() => {
                  openExternal(target.link.url);
                  close();
                }}
              >
                開く
              </Button>
            </ButtonRow>
          </>
        )}
      </Sheet>
    </Ctx.Provider>
  );
}

export function useOpenLink() {
  return useContext(Ctx);
}
