import {lazy} from 'react';
/**
 * 画面の一覧（ここが唯一の正本）。
 * - router.tsx はこの表から作る
 * - tests/e2e と docs/画面一覧 もこの表の path / sample を使う
 */
import type { ComponentType } from 'react';
import type { TabId } from './tabs';
export { TABS, tabOfPath, type TabId } from './tabs';
import { HomeScreen } from '../features/home/HomeScreen';
const NewsListScreen=lazy(()=>import('../features/home/NewsListScreen').then(m=>({default:m.NewsListScreen})))
const NewsDetailScreen=lazy(()=>import('../features/home/NewsDetailScreen').then(m=>({default:m.NewsDetailScreen})))
const FeatureListScreen=lazy(()=>import('../features/home/FeatureListScreen').then(m=>({default:m.FeatureListScreen})))
const FeatureDetailScreen=lazy(()=>import('../features/home/FeatureDetailScreen').then(m=>({default:m.FeatureDetailScreen})))
const BirthdayListScreen=lazy(()=>import('../features/home/BirthdayListScreen').then(m=>({default:m.BirthdayListScreen})))
const DirectoryScreen=lazy(()=>import('../features/directory/DirectoryScreen').then(m=>({default:m.DirectoryScreen})))
const GroupDetailScreen=lazy(()=>import('../features/directory/GroupDetailScreen').then(m=>({default:m.GroupDetailScreen})))
const MemberDetailScreen=lazy(()=>import('../features/directory/MemberDetailScreen').then(m=>({default:m.MemberDetailScreen})))
const AgencyDetailScreen=lazy(()=>import('../features/directory/AgencyDetailScreen').then(m=>({default:m.AgencyDetailScreen})))
const VenueDetailScreen=lazy(()=>import('../features/directory/VenueDetailScreen').then(m=>({default:m.VenueDetailScreen})))
const ChekiAlbumScreen=lazy(()=>import('../features/cheki/ChekiAlbumScreen').then(m=>({default:m.ChekiAlbumScreen})))
const ChekiAddScreen=lazy(()=>import('../features/cheki/ChekiAddScreen').then(m=>({default:m.ChekiAddScreen})))
const ChekiEditScreen=lazy(()=>import('../features/cheki/ChekiEditScreen').then(m=>({default:m.ChekiEditScreen})))
const ChekiInfoFormScreen=lazy(()=>import('../features/cheki/ChekiInfoFormScreen').then(m=>({default:m.ChekiInfoFormScreen})))
const ChekiDetailScreen=lazy(()=>import('../features/cheki/ChekiDetailScreen').then(m=>({default:m.ChekiDetailScreen})))
const ChekiShareScreen=lazy(()=>import('../features/cheki/ChekiShareScreen').then(m=>({default:m.ChekiShareScreen})))
const ActivityScreen=lazy(()=>import('../features/activity/ActivityScreen').then(m=>({default:m.ActivityScreen})))
const RecordDetailScreen=lazy(()=>import('../features/activity/RecordDetailScreen').then(m=>({default:m.RecordDetailScreen})))
const RecordFormScreen=lazy(()=>import('../features/activity/RecordFormScreen').then(m=>({default:m.RecordFormScreen})))
const ExpenseListScreen=lazy(()=>import('../features/activity/ExpenseListScreen').then(m=>({default:m.ExpenseListScreen})))
const ExpenseFormScreen=lazy(()=>import('../features/activity/ExpenseFormScreen').then(m=>({default:m.ExpenseFormScreen})))
const MyPageScreen=lazy(()=>import('../features/mypage/MyPageScreen').then(m=>({default:m.MyPageScreen})))
const ProfileEditScreen=lazy(()=>import('../features/mypage/ProfileScreen').then(m=>({default:m.ProfileEditScreen})))
const ProfileScreen=lazy(()=>import('../features/mypage/ProfileScreen').then(m=>({default:m.ProfileScreen})))
const OshiListScreen=lazy(()=>import('../features/mypage/OshiListScreen').then(m=>({default:m.OshiListScreen})))
const ThemeScreen=lazy(()=>import('../features/mypage/ThemeScreen').then(m=>({default:m.ThemeScreen})))
const NotificationsScreen=lazy(()=>import('../features/mypage/NotificationsScreen').then(m=>({default:m.NotificationsScreen})))
const AccountScreen=lazy(()=>import('../features/mypage/AccountScreen').then(m=>({default:m.AccountScreen})))
const MembershipScreen=lazy(()=>import('../features/mypage/MembershipScreen').then(m=>({default:m.MembershipScreen})))
const SettingsScreen=lazy(()=>import('../features/mypage/SettingsScreen').then(m=>({default:m.SettingsScreen})))
const AboutScreen=lazy(()=>import('../features/mypage/AboutScreen').then(m=>({default:m.AboutScreen})))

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
  { path: '/cheki/:chekiId/edit', title: 'チェキの情報を編集', tab: 'cheki', Component: ChekiInfoFormScreen, hideTabBar: true, sample: '/cheki/c01/edit' },
  { path: '/cheki/:chekiId/share', title: '共有', tab: 'cheki', Component: ChekiShareScreen, hideTabBar: true, sample: '/cheki/c01/share' },
  // 推し活
  { path: '/activity', title: '推し活', tab: 'activity', Component: ActivityScreen },
  { path: '/activity/records/new', title: '参戦を記録', tab: 'activity', Component: RecordFormScreen, hideTabBar: true },
  { path: '/activity/records/:recordId', title: '参戦記録', tab: 'activity', Component: RecordDetailScreen, sample: '/activity/records/r22' },
  { path: '/activity/records/:recordId/edit', title: '参戦記録を編集', tab: 'activity', Component: RecordFormScreen, hideTabBar: true, sample: '/activity/records/r22/edit' },
  { path: '/activity/expenses', title: '支出管理', tab: 'activity', Component: ExpenseListScreen },
  { path: '/activity/expenses/new', title: '支出を記録', tab: 'activity', Component: ExpenseFormScreen, hideTabBar: true },
  { path: '/activity/expenses/:expenseId/edit', title: '支出を編集', tab: 'activity', Component: ExpenseFormScreen, hideTabBar: true, sample: '/activity/expenses/e07/edit' },
  // マイページ
  { path: '/mypage', title: 'マイページ', tab: 'mypage', Component: MyPageScreen },
  { path: '/mypage/profile', title: 'プロフィール', tab: 'mypage', Component: ProfileScreen },
  { path: '/mypage/profile/edit', title: 'プロフィールを編集', tab: 'mypage', Component: ProfileEditScreen, hideTabBar: true },
  { path: '/mypage/oshi', title: '推し一覧', tab: 'mypage', Component: OshiListScreen },
  { path: '/mypage/theme', title: 'テーマ', tab: 'mypage', Component: ThemeScreen },
  { path: '/mypage/notifications', title: '通知', tab: 'mypage', Component: NotificationsScreen },
  { path: '/mypage/account', title: 'アカウント', tab: 'mypage', Component: AccountScreen },
  { path: '/mypage/membership', title: '会員情報', tab: 'mypage', Component: MembershipScreen },
  { path: '/mypage/settings', title: '各種設定', tab: 'mypage', Component: SettingsScreen },
  { path: '/mypage/about', title: 'このアプリについて', tab: 'mypage', Component: AboutScreen },
];
