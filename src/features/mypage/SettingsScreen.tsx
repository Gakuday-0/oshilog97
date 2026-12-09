import { useState } from 'react';
import { Badge, Button, ButtonRow, ChipGroup, Field, List, ListRow, Notice, Screen, Section, Select, Sheet, useToast } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useRegion } from '../../app/region';
import { useMutation, useRepos } from '../../data/RepositoryProvider';
import { todayISO } from '../../domain/date';
import { downloadDataUrl } from '../../lib/platform';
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
  const reset = useMutation((r, mode: 'sample' | 'empty') => r.user.reset(mode), USER_DATA_TAGS);

  // 書き出しは読むだけなので、ほかの画面を読み直さない（useMutation を使わない）
  const onExport = async () => {
    setExporting(true);
    try {
      const json = await repos.user.exportAll();
      downloadDataUrl(`data:application/json;charset=utf-8,${encodeURIComponent(json)}`, `oshilog97-${todayISO()}.json`);
      toast('書き出しました（チェキの画像は入っていません）');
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
          label="名鑑で最初に出す地域"
          value={settings.defaultPrefectureId}
          options={[{ value: 'all', label: allLabel }, ...prefectures.map((p) => ({ value: p.id, label: p.name }))]}
          onValue={(v) => update({ defaultPrefectureId: v })}
        />
      </Section>

      <Section title="記録のデータ" major label="DATA" note="記録はこの端末の中だけに保存されています。">
        <Notice title="書き出したファイルから元に戻すことは、まだできません">バックアップの代わりにはなりません。チェキの画像も入りません。</Notice>
        <List label="記録のデータ">
          <ListRow
            title={exporting ? '書き出しています…' : 'データの書き出し（現在は復元不可）'}
            meta="推し登録・参戦記録・支出・チェキの情報・プロフィールを1つのファイルに"
            onClick={exporting ? undefined : onExport}
          />
          <ListRow title="見本の記録に戻す" meta="いまの記録を消して、最初の見本の記録を入れ直します" onClick={() => setConfirm('sample')} />
          <ListRow title="記録をすべて消す" meta="見た目の設定は残ります" onClick={() => setConfirm('empty')} />
        </List>
      </Section>

      <Section title="その他">
        <List label="その他">
          <li className={s.disabledLink}>
            <span>利用規約</span>
            <Badge tone="muted">準備中</Badge>
          </li>
          <li className={s.disabledLink}>
            <span>プライバシーポリシー</span>
            <Badge tone="muted">準備中</Badge>
          </li>
          <li className={s.disabledLink}>
            <span>お問い合わせ</span>
            <Badge tone="muted">準備中</Badge>
          </li>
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
          <strong>元に戻せません。</strong>書き出したファイルからも、いまは戻せません。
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
