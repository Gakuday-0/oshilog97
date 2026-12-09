import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { resolveTheme, type ResolvedTheme, type ThemeSetting } from './themes';

const ThemeContext = createContext<ResolvedTheme | null>(null);

interface Props {
  setting: ThemeSetting;
  /** 「推しカラー」を選んだときに使う、最推しのメンバーカラー名 */
  oshiColorName?: string;
  textSize: 'standard' | 'large';
  children: ReactNode;
}

/** テーマの値を :root の CSS 変数に書き込む。画面側は var(--c-*) だけを使う。 */
export function ThemeProvider({ setting, oshiColorName, textSize, children }: Props) {
  const theme = useMemo(() => resolveTheme(setting, oshiColorName), [setting, oshiColorName]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
    root.dataset.base = theme.base;
    root.dataset.textSize = textSize;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.vars['--c-bg'] ?? '#ffffff');
  }, [theme, textSize]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ResolvedTheme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('ThemeProvider がありません');
  return t;
}
