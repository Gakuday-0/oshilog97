import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '../data/RepositoryProvider';
import { ThemeProvider } from '../design/ThemeProvider';
import { DEFAULT_THEME, type AccentId, type ThemeSetting } from '../design/themes';
import type { AppSettings } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/defaults';
import { userMessage } from '../data/errors';
import { ErrorState, useToast } from '../components';

interface Ctx {
  settings: AppSettings;
  update: (patch: Partial<AppSettings>) => Promise<void>;
  /** 設定を保存できなかったときの文（SettingsSaveError が知らせる） */
  saveError: { message: string; at: number } | undefined;
}
const SettingsContext = createContext<Ctx | null>(null);

/** 設定を読み込み、テーマを当てる。最推しのメンバーカラーも「推しカラー」のテーマのために読む */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useQuery((r) => r.user.getSettings(), [], ['settings']);
  const { data: mainColor } = useQuery(async (r) => {
    const list = await r.oshi.list();
    const main = list.find((o) => o.level === 'main' && o.targetType === 'member');
    if (!main) return undefined;
    return (await r.directory.getMember(main.targetId))?.color.name;
  }, [], ['oshi']);
  const save = useMutation((r, s: AppSettings) => r.user.saveSettings(s), ['settings']);
  const settings = data ?? DEFAULT_SETTINGS;
  useEffect(()=>{document.documentElement.toggleAttribute('data-editorial',!!settings.editorial)},[settings.editorial]);
  const [saveError, setSaveError] = useState<Ctx['saveError']>(undefined);
  // 保存できなくても例外を外に投げない（設定の切り替えは await されないことが多いので）。知らせは SettingsSaveError が出す
  const update = useCallback(
    async (patch: Partial<AppSettings>) => {
      try {
        await save.run({ ...settings, ...patch });
      } catch (e) {
        setSaveError({ message: userMessage(e, '設定を保存できませんでした。もう一度お試しください'), at: Date.now() });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings],
  );
  const theme: ThemeSetting = useMemo(
    () => ({ base: settings.theme.base ?? DEFAULT_THEME.base, accent: (settings.theme.accent as AccentId) ?? DEFAULT_THEME.accent }),
    [settings.theme.base, settings.theme.accent],
  );
  const value = useMemo(() => ({ settings, update, saveError }), [settings, update, saveError]);
  return (
    <SettingsContext.Provider value={value}>
      <ThemeProvider setting={theme} oshiColorName={mainColor} textSize={settings.textSize}>
        {data ? (
          children
        ) : error ? (
          // 設定を読めないと、どの画面も出せない。真っ白にせず、理由と「もう一度」を出す
          <main className="boot-error">
            <ErrorState what="アプリの設定" error={error} onRetry={reload} />
          </main>
        ) : null}
      </ThemeProvider>
    </SettingsContext.Provider>
  );
}

/** 設定を保存できなかったことを知らせる（ToastProvider の中に置く） */
export function SettingsSaveError() {
  const { saveError } = useSettings();
  const toast = useToast();
  useEffect(() => {
    if (saveError) toast(saveError.message);
  }, [saveError, toast]);
  return null;
}

export function useSettings(): Ctx {
  const c = useContext(SettingsContext);
  if (!c) throw new Error('SettingsProvider がありません');
  return c;
}
