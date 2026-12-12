import { useEffect, useState } from 'react';
import { REGIONS } from '../../domain/area';
import { Button, ButtonRow, ChipGroup, Field, List, ListRow, Notice, Screen, Section, Select, Sheet, useToast } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useRegion } from '../../app/region';
import { useMutation, useRepos } from '../../data/RepositoryProvider';
import { todayISO } from '../../domain/date';
import { saveText } from '../../lib/platform';
import { StorageNotice } from './StorageNotice';
import { clearAllDrafts } from '../../hooks/useDraft';
import { clearDraft as clearChekiDraft } from '../cheki/draftStore';
import { APP_STAGE, APP_VERSION } from './shared';
import { userMessage } from '../../data/errors';
import { clearChekiImageCache } from '../../hooks/useChekiImage';
import s from './mypage.module.css';

type Confirm = 'sample' | 'empty' | null;

/** 記録を入れ替える書き込みのあとに読み直す札 */
const USER_DATA_TAGS = ['oshi', 'cheki', 'activity', 'profile', 'account'] as const;

export function SettingsScreen() {
  const { settings, update } = useSettings();
  const { prefectures, allLabel } = useRegion();
  const repos = useRepos();
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [exporting, setExporting] = useState(false);
  const [space, setSpace] = useState('');
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then(({ usage, quota }) => {
        if (usage != null && quota)
          setSpace(
            '使用量の目安 ' +
              Math.ceil(usage / 1048576) +
              ' MB ／ ' +
              Math.floor(quota / 1048576) +
              ' MB' +
              (usage > quota * 0.85 ? '　空き容量が少なくなっています' : ''),
          );
      })
      .catch(() => {});
  }, []);
  async function restore(file?: File) {
    if (!file || !window.confirm('この端末の記録と画像、設定をファイルの内容に入れ替えます。入力途中の内容も消えます。よろしいですか？')) return;
    try {
      await repos.user.restore(await file.text());
      clearAllDrafts();
      await clearChekiDraft();
      location.reload();
    } catch {
      toast('復元できませんでした。ファイルと空き容量を確認してください');
    }
  }
  const reset = useMutation((r, mode: 'sample' | 'empty') => r.user.reset(mode), USER_DATA_TAGS);

  // 書き出しは読むだけなので、ほかの画面を読み直さない（useMutation を使わない）
  const onExport = async () => {
    setExporting(true);
    try {
      const json = await repos.user.exportAll();
      await saveText(json, `oshilog97-${todayISO()}.json`);
      toast('画像付きで書き出しました');
    } catch {
      toast('書き出せませんでした。もう一度お試しください');
    } finally {
      setExporting(false);
    }
  };

  const onReset = async () => {
    if (!confirm) return;
    let result: { imagesCleared: boolean };
    try {
      result = await reset.run(confirm);
    } catch (e) {
      toast(userMessage(e, '消せませんでした。もう一度お試しください'));
      return;
    }
    // 入力途中の内容（チェキの追加の途中の画像も）も消す
    clearAllDrafts();
    await clearChekiDraft();
    clearChekiImageCache();
    const done = confirm === 'sample' ? '見本の記録に戻しました' : '記録をすべて消しました';
    // 画像を消せなかったときは、成功したように見せない（次に開いたとき、もう一度片付ける）
    toast(result.imagesCleared ? done : `${done}。ただし、チェキの画像の一部を消せませんでした（次に開いたとき、もう一度消します）`);
    setConfirm(null);
  };

  return (
    <Screen title="各種設定" back>
      <StorageNotice />

      {/* テーマと文字の大きさは「テーマ」の画面にまとめた（マイページから開く） */}
      <Section title="表示" major label="DISPLAY">
        <Field label="カレンダーの週のはじまり">
          <ChipGroup<'sun' | 'mon'>
            label="週のはじまり"
            wrap
            value={settings.weekStart}
            options={[
              { value: 'sun', label: '日曜日' },
              { value: 'mon', label: '月曜日' },
            ]}
            onChange={(v) => update({ weekStart: v })}
          />
        </Field>
        <Select
          label="表示する地方"
          value={settings.regionId}
          options={REGIONS.map((r) => ({ value: r.id, label: r.name }))}
          onValue={(regionId) => update({ regionId, defaultPrefectureId: 'all' })}
        />
        <Select
          label="名鑑で最初に出す地域"
          value={settings.defaultPrefectureId}
          options={[{ value: 'all', label: allLabel }, ...prefectures.map((p) => ({ value: p.id, label: p.name }))]}
          onValue={(v) => update({ defaultPrefectureId: v })}
        />
      </Section>

      <Section title="記録のデータ" major label="DATA" note="端末の記録を管理します。">
        <Notice kind="info" title="画像を含むバックアップ">
          {space}　ファイルは暗号化されません。第三者に渡さないでください。
        </Notice>
        <label style={{ display: 'grid', gap: 8, paddingBlock: 12 }}>
          バックアップから復元
          <input
            style={{ width: '100%', minHeight: 44 }}
            type="file"
            accept=".json"
            onChange={(e) => {
              void restore(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <List label="記録のデータ">
          <ListRow
            title={exporting ? '書き出しています…' : '画像付きで書き出す'}
            meta="推し登録・参戦記録・支出・チェキの情報・プロフィールを1つのファイルに"
            onClick={exporting ? undefined : onExport}
          />
          <ListRow title="見本の記録に戻す" meta="いまの記録を消して、最初の見本の記録を入れ直します" onClick={() => setConfirm('sample')} />
          <ListRow title="記録をすべて消す" meta="見た目の設定は残ります" onClick={() => setConfirm('empty')} />
        </List>
      </Section>

      <Section title="その他">
        <List label="その他">
          <ListRow title="利用規約・プライバシー・お問い合わせ" to="/mypage/about" />
          <ListRow title="バージョン" trailing={<span className="num">{`${APP_VERSION}（${APP_STAGE}）`}</span>} />
        </List>
      </Section>

      <Sheet open={!!confirm} title={confirm === 'sample' ? '見本の記録に戻しますか' : '記録をすべて消しますか'} onClose={() => setConfirm(null)}>
        <p className={s.lead}>
          {confirm === 'sample'
            ? 'いまの推し登録・参戦記録・支出・チェキ（画像も）・プロフィール・入力の途中の内容を消して、最初の見本の記録に入れ替えます。'
            : '推し登録・参戦記録・支出・チェキ（画像も）・プロフィール・入力の途中の内容をすべて消します。テーマなどの見た目の設定は残ります。'}
        </p>
        <p className={s.lead}>
          <strong>元に戻せません。</strong>必要なら先にバックアップを保存してください。
        </p>
        <ButtonRow>
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            やめる
          </Button>
          <Button variant="danger" onClick={onReset} disabled={reset.pending}>
            {confirm === 'sample' ? '見本に戻す' : 'すべて消す'}
          </Button>
        </ButtonRow>
      </Sheet>
    </Screen>
  );
}
