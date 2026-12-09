import { useState } from 'react';
import { Button, useToast } from '../../components';
import { useMutation, useQuery, useRepos } from '../../data/RepositoryProvider';
import { todayISO } from '../../domain/date';
import { downloadDataUrl } from '../../lib/platform';
import s from './mypage.module.css';

/**
 * 保存データを読めなかったときの知らせ（マイページ・各種設定の上に出す）。
 * corrupt：壊れていて読めなかった。元のデータは端末の中に保管してある → 書き出す・閉じる
 * newer：新しい版のアプリのデータ。上書きしないよう、いまは何も保存しない → 書き出すだけ
 */
export function StorageNotice() {
  const repos = useRepos();
  const toast = useToast();
  const { data: status } = useQuery((r) => r.user.getStorageStatus(), [], ['account']);
  const dismiss = useMutation((r) => r.user.dismissStorageIssue(), ['account']);
  const [saving, setSaving] = useState(false);

  if (!status || status.state === 'ok') return null;

  const onDownload = async () => {
    setSaving(true);
    try {
      const raw = await repos.user.exportBackup();
      if (!raw) {
        toast('保管したデータが見つかりませんでした');
        return;
      }
      downloadDataUrl(`data:text/plain;charset=utf-8,${encodeURIComponent(raw)}`, `oshilog97-backup-${todayISO()}.txt`);
      toast('元のデータを書き出しました');
    } catch {
      toast('書き出せませんでした。もう一度お試しください');
    } finally {
      setSaving(false);
    }
  };

  const onClose = async () => {
    await dismiss.run();
    toast('知らせを閉じました（保管したデータは残しています）');
  };

  const corrupt = status.state === 'corrupt';
  return (
    <aside className={s.storage} aria-labelledby="storage-notice-title">
      <p className={s.storageTitle} id="storage-notice-title">
        {corrupt ? '前の記録を読み込めませんでした' : '新しい版のアプリで保存された記録です'}
      </p>
      <p className={s.storageBody}>
        {corrupt
          ? '元のデータは端末の中に保管しています。いまは空の記録から始めています。'
          : 'この版では読めないため、元の記録を上書きしないよう、いまは何も保存しません。アプリを最新の版にしてください。'}
      </p>
      <div className={s.storageActions}>
        <Button variant="secondary" icon="download" onClick={onDownload} disabled={saving}>
          元のデータを書き出す
        </Button>
        {corrupt && (
          <Button variant="text" onClick={onClose} disabled={dismiss.pending}>
            閉じる
          </Button>
        )}
      </div>
    </aside>
  );
}
