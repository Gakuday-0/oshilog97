import { useEffect, useRef } from 'react';
import { Outlet, ScrollRestoration, useLocation, useMatches, useNavigate } from 'react-router';
import { Icon } from '../components';
import { TABS, tabOfPath, type TabId } from './routes';
import s from './AppShell.module.css';

interface Handle {
  hideTabBar?: boolean;
}

/** 画面の外枠：本文＋下のタブ。タブごとに最後に見ていた画面を覚えておき、戻ったときに続きから出す */
export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const matches = useMatches();
  const hideTabBar = matches.some((m) => (m.handle as Handle | undefined)?.hideTabBar);
  const current = tabOfPath(location.pathname);
  const last = useRef<Partial<Record<TabId, string>>>({});

  useEffect(() => {
    last.current[current] = location.pathname + location.search;
  }, [current, location.pathname, location.search]);

  const onTab = (id: TabId, root: string) => {
    if (id === current) {
      // いま開いているタブをもう一度押したら、そのタブの最初の画面へ
      if (location.pathname !== root) navigate(root);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate(last.current[id] ?? root);
  };

  return (
    <>
      <Outlet />
      <ScrollRestoration />
      {!hideTabBar && (
        <nav className={s.tabbar} aria-label="メインメニュー">
          <ul className={s.tabs}>
            {TABS.map((t) => (
              <li key={t.id}>
                <a
                  href={`#${t.path}`}
                  className={s.tab}
                  aria-current={t.id === current ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    onTab(t.id, t.path);
                  }}
                >
                  <Icon name={t.icon} size={24} />
                  <span className={s.label}>{t.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
