/** 下のタブ（画面の読み込みを含まない。TabNav・Screen から使う） */
export type TabId = 'home' | 'directory' | 'cheki' | 'activity' | 'mypage';

export const TABS: { id: TabId; label: string; path: string; icon: 'home' | 'book' | 'cheki' | 'log' | 'user' }[] = [
  { id: 'home', label: 'ホーム', path: '/', icon: 'home' },
  { id: 'directory', label: '名鑑', path: '/directory', icon: 'book' },
  { id: 'cheki', label: 'チェキ', path: '/cheki', icon: 'cheki' },
  { id: 'activity', label: '推し活', path: '/activity', icon: 'log' },
  { id: 'mypage', label: 'マイページ', path: '/mypage', icon: 'user' },
];

export function tabOfPath(pathname: string): TabId {
  const seg = pathname.split('/')[1] ?? '';
  if (seg === 'directory') return 'directory';
  if (seg === 'cheki') return 'cheki';
  if (seg === 'activity') return 'activity';
  if (seg === 'mypage') return 'mypage';
  return 'home';
}
