import { Notice, Screen, Section, Select, ToggleRow } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import type { NotificationSettings } from '../../domain/types';
import s from './mypage.module.css';

const TIMES = ['19:00', '20:00', '21:00', '22:00', '23:00'];

export function NotificationsScreen() {
  const { settings, update } = useSettings();
  const n = settings.notifications;
  const set = <K extends keyof NotificationSettings>(k: K, v: NotificationSettings[K]) => update({ notifications: { ...n, [k]: v } });

  return (
    <Screen title="通知" back>
      <div className={s.pad}>
        <Notice title="通知はまだ届きません">
          ここでは「何を知らせてほしいか」の設定を保存するだけです。プッシュ通知・端末の中の通知（ローカル通知）、通知の許可の確認は未実装です。
        </Notice>
      </div>

      <Section title="推しのこと" label="OSHI">
        <ToggleRow label="推しの誕生日" description="誕生日の当日と1週間前に知らせます" checked={n.birthday} onChange={(v) => set('birthday', v)} />
        <ToggleRow label="推しのニュース" description="登録した推しに関係するニュース" checked={n.news} onChange={(v) => set('news', v)} />
      </Section>

      <Section title="推しLOG97から" label="APP">
        <ToggleRow label="新しい特集" description="編集部の特集が公開されたとき" checked={n.feature} onChange={(v) => set('feature', v)} />
        <ToggleRow label="記録のつけ忘れ" description="参戦した日の夜に、記録をつけるよう知らせます" checked={n.recordReminder} onChange={(v) => set('recordReminder', v)} />
        {n.recordReminder && (
          <Select
            label="知らせる時刻"
            value={n.reminderTime}
            options={TIMES.map((t) => ({ value: t, label: t }))}
            onValue={(v) => set('reminderTime', v)}
          />
        )}
      </Section>
    </Screen>
  );
}
