import type { Repositories } from '../data/repositories';
import type { NotificationSettings, Member } from '../domain/types';
import { cloud } from '../data/supabase/client';
import { isNative, platformName } from './platform';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';

export function reminders(n: NotificationSettings, members: Member[], now = new Date()) {
  const list: LocalNotificationSchema[] = [];
  if (n.recordReminder) {
    const [hour, minute] = n.reminderTime.split(':').map(Number);
    list.push({ id: 1, title: '推しLOG97', body: '今日の推し活を記録しませんか？', schedule: { on: { hour, minute }, repeats: true } });
  }
  const dates: { at: Date; body: string }[] = [];
  if (n.birthday)
    for (const m of members) {
      const b = m.birthday;
      if (!b) continue;
      for (const lead of [0, 7]) {
        for (let year = now.getFullYear(); year <= now.getFullYear() + 4; year++) {
          const at = new Date(year, b.month - 1, b.day, 9);
          if (at.getMonth() !== b.month - 1) continue;
          at.setDate(at.getDate() - lead);
          if (at > now) {
            dates.push({ at, body: (lead ? '1週間後' : '今日') + 'は' + m.name + 'の誕生日です' });
            break;
          }
        }
      }
    }
  dates
    .sort((a, b) => +a.at - +b.at)
    .slice(0, 60)
    .forEach(({ at, body }, i) => list.push({ id: i + 2, title: '推しLOG97', body, schedule: { at } }));
  return list;
}

const tokenKey = 'oshilog97:push-token';
export async function detachPush() {
  const token = localStorage.getItem(tokenKey);
  if (token && cloud) {
    const { error } = await cloud.from('devices').delete().eq('token', token);
    if (error) throw error;
    localStorage.removeItem(tokenKey);
  }
}
export async function applyNotifications(repos: Repositories, n: NotificationSettings) {
  if (!isNative()) return '通知の配信はアプリ版でご利用ください';
  const { LocalNotifications: local } = await import('@capacitor/local-notifications');
  const targets = (await repos.oshi.list()).filter((o) => o.level !== 'interested');
  const { members } = await repos.directory.getMany({ memberIds: targets.filter((t) => t.targetType === 'member').map((t) => t.targetId) });
  const notifications = reminders(n, members);
  if (notifications.length && (await local.requestPermissions()).display !== 'granted') return '端末の設定で通知を許可してください';
  const pending = await local.getPending();
  if (pending.notifications.length) await local.cancel(pending);
  if (notifications.length) await local.schedule({ notifications });
  if (!n.news && !n.feature) {
    await detachPush();
    return '端末の通知を更新しました';
  }
  if (!cloud || import.meta.env.VITE_PUSH_ENABLED !== '1' || !(await cloud.auth.getSession()).data.session)
    return '端末の通知を更新しました。記事の配信には対応版とログインが必要です';
  const { PushNotifications: push } = await import('@capacitor/push-notifications');
  if ((await push.requestPermissions()).receive !== 'granted') return '記事の通知が許可されていません';
  let timer: number | undefined;
  const token = await new Promise<string>((resolve, reject) => {
    timer = window.setTimeout(() => reject(Error()), 15000);
    void Promise.all([push.addListener('registration', (t) => resolve(t.value)), push.addListener('registrationError', reject)])
      .then(() => push.register())
      .catch(reject);
  }).finally(() => {
    clearTimeout(timer);
    return push.removeAllListeners();
  });
  await detachPush();
  const { error } = await cloud
    .from('devices')
    .upsert({ token, platform: platformName(), news: n.news, feature: n.feature, targets: targets.map((t) => t.targetId) });
  if (error) throw error;
  localStorage.setItem(tokenKey, token);
  return '端末と記事の通知を更新しました';
}
