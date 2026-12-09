import { Screen, Notice } from '../../components';

/** 仮の画面（これから作る） */
export function ActivityScreen() {
  return (
    <Screen title="ActivityScreen" back>
      <div style={{ padding: '0 var(--gutter)' }}>
        <Notice title="この画面はまだ作っていません" />
      </div>
    </Screen>
  );
}
