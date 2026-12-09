import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useMutation, useQuery } from '../data/RepositoryProvider';
import { ThemeProvider } from '../design/ThemeProvider';
import { DEFAULT_THEME, type AccentId, type ThemeSetting } from '../design/themes';
import type { AppSettings } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/defaults';

interface Ctx {
  settings: AppSettings;
  update: (patch: Partial<AppSettings>) => Promise<void>;
}
const SettingsContext = createContext<Ctx | null>(null);

/** 設定を読み込み、テーマを当てる。最推しのメンバーカラーも「推しカラー」のテーマのために読む */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery((r) => r.user.getSettings(), [], ['settings']);
  const { data: mainColor } = useQuery(async (r) => {
    const list = await r.oshi.list();
    const main = list.find((o) => o.level === 'main' && o.targetType === 'member');
    if (!main) return undefined;
    return (await r.directory.getMember(main.targetId))?.color.name;
  }, [], ['oshi']);
  const save = useMutation((r, s: AppSettings) => r.user.saveSettings(s), ['settings']);
  const settings = data ?? DEFAULT_SETTINGS;
  const update = useCallback(
    async (patch: Partial<AppSettings>) => {
      await save.run({ ...settings, ...patch });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings],
  );
  const theme: ThemeSetting = useMemo(
    () => ({ base: settings.theme.base ?? DEFAULT_THEME.base, accent: (settings.theme.accent as AccentId) ?? DEFAULT_THEME.accent }),
    [settings.theme.base, settings.theme.accent],
  );
  const value = useMemo(() => ({ settings, update }), [settings, update]);
  return (
    <SettingsContext.Provider value={value}>
      <ThemeProvider setting={theme} oshiColorName={mainColor} textSize={settings.textSize}>
        {data ? children : null}
      </ThemeProvider>
    </SettingsContext.Provider>
  );
}

export function useSettings(): Ctx {
  const c = useContext(SettingsContext);
  if (!c) throw new Error('SettingsProvider がありません');
  return c;
}
