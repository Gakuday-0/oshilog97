import { useEffect, useMemo } from 'react';
import { cleanupDraftImages } from '../features/cheki/draftStore';
import { createHashRouter, RouterProvider, useRouteError } from 'react-router';
import { RepositoryProvider } from '../data/RepositoryProvider';
import { createMockRepositories } from '../data/mock/mockRepositories';
import type { Repositories } from '../data/repositories';
import { EmptyState, LinkButton, Screen, ToastProvider } from '../components';
import { AppShell } from './AppShell';
import { ROUTES } from './routes';
import { SettingsProvider, SettingsSaveError } from './SettingsProvider';
import { LinkOpenerProvider } from './LinkOpener';

function RouteError() {
  const err = useRouteError();
  return (
    <Screen title="エラー" back>
      <EmptyState
        title="画面を表示できませんでした"
        body={err instanceof Error ? err.message : '予期しないエラーです。'}
        action={<LinkButton to="/">ホームへ</LinkButton>}
      />
    </Screen>
  );
}
function NotFoundScreen() {
  return (
    <Screen title="見つかりません" back>
      <EmptyState title="この画面はありません" action={<LinkButton to="/">ホームへ</LinkButton>} />
    </Screen>
  );
}

export function createAppRouter() {
  return createHashRouter([
    {
      element: <AppShell />,
      errorElement: <RouteError />,
      children: [
        ...ROUTES.map((r) => ({ path: r.path, element: <r.Component />, handle: { tab: r.tab, hideTabBar: r.hideTabBar } })),
        { path: '*', element: <NotFoundScreen /> },
      ],
    },
  ]);
}

/**
 * アプリの組み立て。データの実装（いまは仮データ）をここで選ぶ。
 * Supabase に移すときは repos を createSupabaseRepositories() に替えるだけ。
 */
export function App({ repos }: { repos?: Repositories }) {
  const r = useMemo(() => repos ?? createMockRepositories(), [repos]);
  const router = useMemo(() => createAppRouter(), []);
  // 開いたときに、期限の切れた・やめた「チェキの追加の途中」の画像を片付ける（端末に残り続けないように）
  useEffect(() => {
    void cleanupDraftImages();
  }, []);
  return (
    <RepositoryProvider repos={r}>
      <SettingsProvider>
        <ToastProvider>
          <SettingsSaveError />
          <LinkOpenerProvider>
            <RouterProvider router={router} />
          </LinkOpenerProvider>
        </ToastProvider>
      </SettingsProvider>
    </RepositoryProvider>
  );
}
