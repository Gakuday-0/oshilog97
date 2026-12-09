import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from './Icon';
import { useTabNav } from '../app/TabNav';
import s from './Screen.module.css';

interface Props {
  /** 画面の題（日本語） */
  title: string;
  /** 題の上に出す英字の小見出し（タブの最初の画面だけ） */
  label?: string;
  /** 戻るボタン。true ならこのタブの1つ前の画面へ。文字列は、1つ前が無いときの戻り先 */
  back?: boolean | string;
  /** 右上の操作（アイコンのボタンなど） */
  actions?: ReactNode;
  /** 題の下に固定で出すもの（検索欄・切り替えなど） */
  toolbar?: ReactNode;
  /** タブの最初の画面か（大きな題にする） */
  root?: boolean;
  /** 題の代わりに出す見出し（ホームの題字など） */
  masthead?: ReactNode;
  /** 下のタブがない画面（入力の流れ）では下の余白を小さくする */
  noTabBar?: boolean;
  children: ReactNode;
}

/** すべての画面の外枠。上の見出し（Safe Area 込み）と本文の余白を受け持つ */
export function Screen({ title, label, back, actions, toolbar, root, masthead, noTabBar, children }: Props) {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    document.title = root ? '推しLOG97' : `${title}｜推しLOG97`;
  }, [title, root]);

  const tabNav = useTabNav();
  const onBack = () => {
    // タブごとの積み重ねで戻る（別のタブに飛ばない）。文字列の back は、積み重ねが無いときの戻り先
    if (tabNav) tabNav.back(typeof back === 'string' ? back : undefined);
    else if (typeof back === 'string') navigate(back);
    else navigate('/');
  };

  return (
    <div className={s.screen} data-no-tabbar={noTabBar ? '' : undefined}>
      {root && <div className={s.safeTop} aria-hidden />}
      <header className={s.header} data-scrolled={scrolled && !root ? '' : undefined} data-root={root ? '' : undefined}>
        {root ? (
          <div className={s.rootBar}>
            <div className={s.rootTitle}>
              {masthead ?? (
                <>
                  {label && <span className={s.label}>{label}</span>}
                  <h1 className={s.h1}>{title}</h1>
                </>
              )}
            </div>
            {actions && <div className={s.actions}>{actions}</div>}
          </div>
        ) : (
          <div className={s.bar}>
            {back ? (
              <button type="button" className={s.iconBtn} onClick={onBack} aria-label="戻る">
                <Icon name="back" />
              </button>
            ) : (
              <span className={s.spacer} />
            )}
            <h1 className={s.barTitle}>{title}</h1>
            <div className={s.actions}>{actions ?? <span className={s.spacer} />}</div>
          </div>
        )}
        {toolbar && !root && <div className={s.toolbar}>{toolbar}</div>}
      </header>
      {/* タブの最初の画面：大きな題は流し、切り替え・検索だけを上に残す */}
      {toolbar && root && (
        <div className={s.stickyToolbar} data-scrolled={scrolled ? '' : undefined}>
          {toolbar}
        </div>
      )}
      <main className={s.main}>{children}</main>
    </div>
  );
}

/** 見出しの右上に置くアイコンのボタン */
export function HeaderButton({ icon, label, onClick, to }: { icon: Parameters<typeof Icon>[0]['name']; label: string; onClick?: () => void; to?: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" className={s.iconBtn} aria-label={label} onClick={onClick ?? (() => to && navigate(to))}>
      <Icon name={icon} />
    </button>
  );
}
