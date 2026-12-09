import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLocation, useMatches, useNavigate, useNavigationType } from 'react-router';
import { TABS, tabOfPath, type TabId } from './tabs';

/**
 * タブごとの画面の積み重ね（スタック）。
 * ブラウザーの履歴はタブをまたいで1本につながるので、画面の「戻る」はこれを見て、
 * いまのタブの1つ前の画面（なければ来た画面・タブの最初の画面）へ戻す。
 * 別のタブに移って戻ってきたあとでも、「戻る」で別のタブに飛ばない。
 * - ほかのタブの画面から開いた画面は、そのタブのスタックの上に積む（前からあった画面は消さない）。
 *   その画面の「戻る」は来た場所（ほかのタブ）へ戻り、積んだ画面はスタックから外す。
 * - 端末の戻るボタン（Android）はブラウザーの「戻る」と同じ（POP）。タブをまたいで戻ったときも、積んだ画面を外す。
 */
interface Entry {
  path: string;
  /** ほかのタブから来た画面なら、来た場所 */
  origin?: string;
  /** 入力の画面（下のタブを隠す画面）。終わったら戻る先に残さない */
  input?: boolean;
}
interface Ctx {
  back: (fallback?: string) => void;
  /** タブの切り替え（下のタブから）。スタックは変えない */
  markTabSwitch: () => void;
  /** いまのタブの最後の画面（タブに戻ったときに出す） */
  lastOf: (tab: TabId) => string | undefined;
}
const TabNavContext = createContext<Ctx | null>(null);

const rootOf = (tab: TabId) => TABS.find((t) => t.id === tab)?.path ?? '/';
/** ルーターが作った履歴の位置。ルーターの外で作られた履歴（URL の # を直接変えたなど）は undefined */
const historyIdx = () => {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : undefined;
};

export function TabNavProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const matches = useMatches();
  const isInput = matches.some((m) => (m.handle as { hideTabBar?: boolean } | undefined)?.hideTabBar);
  const here = location.pathname + location.search;
  const stacks = useRef<Partial<Record<TabId, Entry[]>>>({});
  /** ブラウザーの履歴の位置 → その場所（navigate(-1) で行ける先を知るため） */
  const byIdx = useRef(new Map<number, string>());
  const prev = useRef<string | undefined>(undefined);
  const tabSwitch = useRef(false);

  useEffect(() => {
    const tab = tabOfPath(location.pathname);
    const stack = (stacks.current[tab] ??= []);
    const from = prev.current;
    const fromTab = from ? tabOfPath(from.split('?')[0]!) : undefined;
    const at = stack.findIndex((e) => e.path === here);
    if (tabSwitch.current) {
      // 下のタブで切り替えた：スタックはそのまま（初めてなら最初の画面）
      if (at < 0) stack.push({ path: here, input: isInput });
    } else if (navType === 'POP') {
      // 戻る・進む（端末の戻るボタン）：その画面までスタックを戻す
      if (at >= 0) stack.splice(at + 1);
      else stack.push({ path: here, input: isInput });
    } else if (navType === 'REPLACE') {
      if (stack.length) stack[stack.length - 1] = { ...stack[stack.length - 1]!, path: here, input: isInput };
      else stack.push({ path: here, input: isInput });
      // 入力の流れ（チェキの追加：選ぶ → 編集 → 情報）を終えて詳細に置きかわったら、
      // 下に残った流れの画面を外す（「戻る」で画像のない編集の画面に戻らない）
      if (!isInput) {
        let i = stack.length - 1;
        while (i > 0 && stack[i - 1]!.input) stack.splice(--i, 1);
      }
    } else if (from && fromTab !== tab) {
      // ほかのタブの画面から開いた（ホーム → メンバーなど）：前からあった画面は残し、上に積んで来た場所を覚える
      if (at >= 0) stack.splice(at, 1);
      if (!stack.length) stack.push({ path: rootOf(tab) });
      if (stack[stack.length - 1]!.path === here) stack.pop();
      stack.push({ path: here, origin: from, input: isInput });
    } else if (at >= 0) {
      stack.splice(at + 1);
    } else {
      stack.push({ path: here, input: isInput });
    }
    // ほかのタブから開いた画面から、来た場所へ戻った（画面の「戻る」・端末の戻るボタン）：
    // その画面を元のタブのスタックから外す（入力途中の確認で止められたときは、ここに来ないので外さない）
    if (!tabSwitch.current && navType !== 'PUSH' && from && fromTab && fromTab !== tab) {
      const fs = stacks.current[fromTab];
      const top = fs?.[fs.length - 1];
      if (top && top.path === from && top.origin === here) fs!.pop();
    }
    tabSwitch.current = false;
    // ルーターが作った履歴だけを覚える（ほかの履歴へ navigate(-1) で戻ると、入力途中の確認で止められない）
    const idx = historyIdx();
    if (idx !== undefined) byIdx.current.set(idx, here);
    prev.current = here;
  }, [here, location.pathname, navType, isInput]);

  const back = useCallback(
    (fallback?: string) => {
      const tab = tabOfPath(location.pathname);
      const stack = stacks.current[tab] ?? [];
      const at = stack.findIndex((e) => e.path === here);
      const me = at >= 0 ? stack[at] : undefined;
      // ほかのタブから来た画面なら来た場所へ（積んだ画面は外す）。そうでなければ1つ前の画面
      const parent = me?.origin ?? (at > 0 ? stack[at - 1]!.path : undefined);
      const target = parent ?? fallback ?? rootOf(tab);
      const idx = historyIdx();
      if (idx !== undefined && idx > 0 && byIdx.current.get(idx - 1) === target) navigate(-1);
      else navigate(target, { replace: true });
    },
    [here, location.pathname, navigate],
  );
  const markTabSwitch = useCallback(() => {
    tabSwitch.current = true;
  }, []);
  const lastOf = useCallback((tab: TabId) => {
    const s = stacks.current[tab];
    return s?.length ? s[s.length - 1]!.path : undefined;
  }, []);
  const value = useMemo(() => ({ back, markTabSwitch, lastOf }), [back, markTabSwitch, lastOf]);
  return <TabNavContext.Provider value={value}>{children}</TabNavContext.Provider>;
}

/** 画面の「戻る」。AppShell の外（エラーの画面など）では null */
export function useTabNav(): Ctx | null {
  return useContext(TabNavContext);
}
