import { describe, expect, it } from 'vitest';
import { androidBackAction } from '../../src/app/backRules';

describe('Android の端末の戻るボタン', () => {
  it('シートが開いていれば、まず閉じる', () => {
    expect(androidBackAction({ sheetOpen: true, pathname: '/activity/records/new' })).toBe('close-sheet');
  });
  it('タブの最初の画面でなければ、画面の「戻る」と同じ', () => {
    expect(androidBackAction({ sheetOpen: false, pathname: '/directory/members/m101' })).toBe('back');
    expect(androidBackAction({ sheetOpen: false, pathname: '/cheki/new/info' })).toBe('back');
  });
  it('ホーム以外のタブの最初の画面ではアプリを終わらせず、ホームへ', () => {
    expect(androidBackAction({ sheetOpen: false, pathname: '/cheki' })).toBe('home');
    expect(androidBackAction({ sheetOpen: false, pathname: '/mypage' })).toBe('home');
  });
  it('ホームの最初の画面では、アプリを閉じずに裏へ', () => {
    expect(androidBackAction({ sheetOpen: false, pathname: '/' })).toBe('minimize');
  });
});
