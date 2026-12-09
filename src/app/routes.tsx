/**
 * 画面の一覧（ここが唯一の正本）。
 * - router.tsx はこの表から作る
 * - tests/e2e と docs/画面一覧 もこの表の path / sample を使う
 */
import type { ComponentType } from 'react';
import { HomeScreen } from '../features/home/HomeScreen';
import { NewsListScreen } from '../features/home/NewsListScreen';
import { NewsDetailScreen } from '../features/home/NewsDetailScreen';
import { FeatureListScreen } from '../features/home/FeatureListScreen';
import { FeatureDetailScreen } from '../features/home/FeatureDetailScreen';
import { BirthdayListScreen } from '../features/home/BirthdayListScreen';
import { DirectoryScreen } from '../features/directory/DirectoryScreen';
import { GroupDetailScreen } from '../features/directory/GroupDetailScreen';
import { MemberDetailScreen } from '../features/directory/MemberDetailScreen';
import { AgencyDetailScreen } from '../features/directory/AgencyDetailScreen';
import { VenueDetailScreen } from '../features/directory/VenueDetailScreen';
import { ChekiAlbumScreen } from '../features/cheki/ChekiAlbumScreen';
import { ChekiAddScreen } from '../features/cheki/ChekiAddScreen';
import { ChekiEditScreen } from '../features/cheki/ChekiEditScreen';
import { ChekiInfoFormScreen } from '../features/cheki/ChekiInfoFormScreen';
import { ChekiDetailScreen } from '../features/cheki/ChekiDetailScreen';
import { ChekiShareScreen } from '../features/cheki/ChekiShareScreen';
import { ActivityScreen } from '../features/activity/ActivityScreen';
import { RecordDetailScreen } from '../features/activity/RecordDetailScreen';
import { RecordFormScreen } from '../features/activity/RecordFormScreen';
import { ExpenseListScreen } from '../features/activity/ExpenseListScreen';
import { ExpenseFormScreen } from '../features/activity/ExpenseFormScreen';
import { MyPageScreen } from '../features/mypage/MyPageScreen';
import { ProfileScreen } from '../features/mypage/ProfileScreen';
import { OshiListScreen } from '../features/mypage/OshiListScreen';
import { ThemeScreen } from '../features/mypage/ThemeScreen';
import { NotificationsScreen } from '../features/mypage/NotificationsScreen';
import { AccountScreen } from '../features/mypage/AccountScreen';
import { MembershipScreen } from '../features/mypage/MembershipScreen';
import { SettingsScreen } from '../features/mypage/SettingsScreen';
import { AboutScreen } from '../features/mypage/AboutScreen';

export type TabId = 'home' | 'directory' | 'cheki' | 'activity' | 'mypage';

export interface RouteDef {
  path: string;
  title: string;
  tab: TabId;
  Component: ComponentType;
  /** 下のタブを隠す（入力の流れ） */
  hideTabBar?: boolean;
  /** 確認用の具体的な URL（:id を仮データの ID にしたもの） */
  sample?: string;
}

export const TABS: { id: TabId; label: string; path: string; icon: 'home' | 'book' | 'cheki' | 'log' | 'user' }[] = [
  { id: 'home', label: 'ホーム', path: '/', icon: 'home' },
  { id: 'directory', label: '名鑑', path: '/directory', icon: 'book' },
  { id: 'cheki', label: 'チェキ', path: '/cheki', icon: 'cheki' },
  { id: 'activity', label: '推し活', path: '/activity', icon: 'log' },
  { id: 'mypage', label: 'マイページ', path: '/mypage', icon: 'user' },
];

export const ROUTES: RouteDef[] = [
  // ホーム
  { path: '/', title: 'ホーム', tab: 'home', Component: HomeScreen },
  { path: '/news', title: 'ニュース一覧', tab: 'home', Component: NewsListScreen },
  { path: '/news/:newsId', title: 'ニュース', tab: 'home', Component: NewsDetailScreen, sample: '/news/n1' },
  { path: '/features', title: '特集一覧', tab: 'home', Component: FeatureListScreen },
  { path: '/features/:featureId', title: '特集', tab: 'home', Component: FeatureDetailScreen, sample: '/features/f1' },
  { path: '/birthdays', title: '誕生日', tab: 'home', Component: BirthdayListScreen },
  // 名鑑
  { path: '/directory', title: '名鑑', tab: 'directory', Component: DirectoryScreen },
  { path: '/directory/groups/:groupId', title: 'グループ', tab: 'directory', Component: GroupDetailScreen, sample: '/directory/groups/g1' },
  { path: '/directory/members/:memberId', title: 'メンバー', tab: 'directory', Component: MemberDetailScreen, sample: '/directory/members/m101' },
  { path: '/directory/agencies/:agencyId', title: '事務所', tab: 'directory', Component: AgencyDetailScreen, sample: '/directory/agencies/a1' },
  { path: '/directory/venues/:venueId', title: 'ライブハウス', tab: 'directory', Component: VenueDetailScreen, sample: '/directory/venues/v1' },
  // チェキ
  { path: '/cheki', title: 'チェキ', tab: 'cheki', Component: ChekiAlbumScreen },
  { path: '/cheki/new', title: 'チェキを追加', tab: 'cheki', Component: ChekiAddScreen, hideTabBar: true },
  { path: '/cheki/new/edit', title: '画像の編集', tab: 'cheki', Component: ChekiEditScreen, hideTabBar: true },
  { path: '/cheki/new/info', title: 'チェキの情報', tab: 'cheki', Component: ChekiInfoFormScreen, hideTabBar: true },
  { path: '/cheki/:chekiId', title: 'チェキ', tab: 'cheki', Component: ChekiDetailScreen, sample: '/cheki/c01' },
  { path: '/cheki/:chekiId/edit', title: 'チェキの情報を直す', tab: 'cheki', Component: ChekiInfoFormScreen, hideTabBar: true, sample: '/cheki/c01/edit' },
  { path: '/cheki/:chekiId/share', title: '共有', tab: 'cheki', Component: ChekiShareScreen, hideTabBar: true, sample: '/cheki/c01/share' },
  // 推し活
  { path: '/activity', title: '推し活', tab: 'activity', Component: ActivityScreen },
  { path: '/activity/records/new', title: '参戦を記録', tab: 'activity', Component: RecordFormScreen, hideTabBar: true },
  { path: '/activity/records/:recordId', title: '参戦記録', tab: 'activity', Component: RecordDetailScreen, sample: '/activity/records/r22' },
  { path: '/activity/records/:recordId/edit', title: '参戦記録を直す', tab: 'activity', Component: RecordFormScreen, hideTabBar: true, sample: '/activity/records/r22/edit' },
  { path: '/activity/expenses', title: '支出管理', tab: 'activity', Component: ExpenseListScreen },
  { path: '/activity/expenses/new', title: '支出を記録', tab: 'activity', Component: ExpenseFormScreen, hideTabBar: true },
  { path: '/activity/expenses/:expenseId/edit', title: '支出を直す', tab: 'activity', Component: ExpenseFormScreen, hideTabBar: true, sample: '/activity/expenses/e07/edit' },
  // マイページ
  { path: '/mypage', title: 'マイページ', tab: 'mypage', Component: MyPageScreen },
  { path: '/mypage/profile', title: 'プロフィール', tab: 'mypage', Component: ProfileScreen },
  { path: '/mypage/oshi', title: '推し一覧', tab: 'mypage', Component: OshiListScreen },
  { path: '/mypage/theme', title: 'テーマ', tab: 'mypage', Component: ThemeScreen },
  { path: '/mypage/notifications', title: '通知', tab: 'mypage', Component: NotificationsScreen },
  { path: '/mypage/account', title: 'アカウント', tab: 'mypage', Component: AccountScreen },
  { path: '/mypage/membership', title: '会員情報', tab: 'mypage', Component: MembershipScreen },
  { path: '/mypage/settings', title: '各種設定', tab: 'mypage', Component: SettingsScreen },
  { path: '/mypage/about', title: 'このアプリについて', tab: 'mypage', Component: AboutScreen },
];

export function tabOfPath(pathname: string): TabId {
  const seg = pathname.split('/')[1] ?? '';
  if (seg === 'directory') return 'directory';
  if (seg === 'cheki') return 'cheki';
  if (seg === 'activity') return 'activity';
  if (seg === 'mypage') return 'mypage';
  return 'home';
}
