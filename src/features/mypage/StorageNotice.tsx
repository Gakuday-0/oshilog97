import { useState } from 'react';
import { Button, ButtonRow, Sheet, useToast } from '../../components';
import { userMessage } from '../../data/errors';
import { useMutation, useQuery, useRepos } from '../../data/RepositoryProvider';
import { todayISO } from '../../domain/date';
import { downloadDataUrl } from '../../lib/platform';
import s from './mypage.module.css';

/**
 * 保存データを読めなかったときの知らせ（マイページ・各種設定の上に出す）。
 * corrupt：壊れていて読めなかった。元のデータは端末の中に保管してある → 書き出す・閉じる・保管したデータを消す
 * partial：一部の行だけ読めなかった。その行を外して開いた → 同じ
 * newer：新しい版のアプリのデータ。上書きしないよう、いまは何も保存しない → 書き出すだけ
 * 保管しているあいだは、その記録が使っていたチェキの画像を消さない。「保管したデータを消す」で、はじめて片付ける。
 */
export function StorageNotice() {
  const repos = useRepos();
  const toast = useToast();
  const { data: status } = useQuery((r) => r.user.getStorageStatus(), [], ['account']);
  const { data: hasBackups } = useQuery((r) => r.user.hasBackups(), [], ['account']);
  const dismiss = useMutation((r) => r.user.dismissStorageIssue(), ['account']);
  const discard = useMutation((r) => r.user.discardBackups(), ['account', 'cheki']);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const onDiscard = async () => {
    try {
      await discard.run();
      toast('保管していた元のデータを消しました');
      setConfirm(false);
    } catch (e) {
      toast(userMessage(e, '消せませんでした。もう一度お試しください'));
    }
  };
  const discardSheet = (
    <Sheet open={confirm} title="保管した元のデータを消しますか" onClose={() => setConfirm(false)}>
      <p className={s.lead}>読めなかった元のデータと、そのデータだけが使っていたチェキの画像を端末から消します。</p>
      <p className={s.lead}>
        <strong>元に戻せません。</strong>必要なら、先に「元のデータを書き出す」で保存してください。
      </p>
      <ButtonRow>
        <Button variant="secondary" onClick={() => setConfirm(false)}>
          やめる
        </Button>
        <Button variant="danger" onClick={onDiscard} disabled={discard.pending}>
          消す
        </Button>
      </ButtonRow>
    </Sheet>
  );

  if (!status || status.state === 'ok') {
    // 知らせを閉じたあとも、保管したデータが残っていれば消す入口を出す（画像が端末に残り続けないように）
    if (!hasBackups) return null;
    return (
      <aside className={s.storage} aria-labelledby="storage-kept-title">
        <p className={s.storageTitle} id="storage-kept-title">
          読めなかった元のデータを保管しています
        </p>
        <p className={s.storageBody}>そのデータのチェキの画像も残しています。書き出しが済んで、いらなくなったら消せます。</p>
        <div className={s.storageActions}>
          <Button variant="secondary" icon="download" onClick={() => void onDownload()} disabled={saving}>
            元のデータを書き出す
          </Button>
          <Button variant="text" onClick={() => setConfirm(true)}>
            保管したデータを消す
          </Button>
        </div>
        {discardSheet}
      </aside>
    );
  }

  async function onDownload() {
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
  }

  const onClose = async () => {
    await dismiss.run();
    toast('知らせを閉じました（保管したデータは残しています）');
  };

  const kept = status.state === 'corrupt' || status.state === 'partial';
  return (
    <aside className={s.storage} aria-labelledby="storage-notice-title">
      <p className={s.storageTitle} id="storage-notice-title">
        {status.state === 'corrupt'
          ? '前の記録を読み込めませんでした'
          : status.state === 'partial'
            ? `読み込めない記録が${status.dropped ?? 1}件ありました`
            : '新しい版のアプリで保存された記録です'}
      </p>
      <p className={s.storageBody}>
        {status.state === 'corrupt'
          ? '元のデータとチェキの画像は端末の中に保管しています。いまは空の記録から始めています。'
          : status.state === 'partial'
            ? 'その記録だけを外して開きました。元のデータとチェキの画像は端末の中に保管しています。'
            : 'この版では読めないため、元の記録を上書きしないよう、いまは何も保存しません。アプリを最新の版にしてください。'}
      </p>
      <div className={s.storageActions}>
        <Button variant="secondary" icon="download" onClick={() => void onDownload()} disabled={saving}>
          元のデータを書き出す
        </Button>
        {kept && (
          <Button variant="text" onClick={onClose} disabled={dismiss.pending}>
            閉じる
          </Button>
        )}
      </div>
      {kept && (
        <Button variant="text" size="sm" onClick={() => setConfirm(true)}>
          保管したデータを消す
        </Button>
      )}
      {discardSheet}
    </aside>
  );
}
