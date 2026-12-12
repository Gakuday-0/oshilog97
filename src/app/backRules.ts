import { TABS, tabOfPath, type TabId } from './tabs';

/**
 * Android の端末の戻るボタンで、何をするか（決まりだけ。動かすのは AndroidBack）。
 * 1. シート（確認・選ぶ画面）が開いていれば、いちばん上を閉じる（入力途中の確認もシート：閉じると入力を続ける）
 * 2. タブの最初の画面でなければ、画面の「戻る」と同じ（ほかのタブから来た画面は来た場所へ。入力途中なら確認が出る）
 * 3. ホーム以外のタブの最初の画面なら、ホームへ（アプリを終わらせない）
 * 4. ホームの最初の画面なら、アプリを閉じずに裏へ（Android のふつうの動き）
 * キーボードは、開いていれば Android が先に閉じる（このボタンの知らせは来ない）。
 */
export type AndroidBackAction = 'close-sheet' | 'back' | 'home' | 'minimize';
export function androidBackAction(s: { sheetOpen: boolean; pathname: string }): AndroidBackAction {
  if (s.sheetOpen) return 'close-sheet';
  const tab: TabId = tabOfPath(s.pathname);
  const root = TABS.find((t) => t.id === tab)?.path ?? '/';
  if (s.pathname !== root) return 'back';
  return tab === 'home' ? 'minimize' : 'home';
}
