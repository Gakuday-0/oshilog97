import { useState } from 'react';
import { Badge, Button, ButtonRow, ChipGroup, Field, List, ListRow, Notice, Screen, Section, Select, Sheet, useToast } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useMutation } from '../../data/RepositoryProvider';
import { PREFECTURES } from '../../domain/area';
import { todayISO } from '../../domain/date';
import { downloadDataUrl } from '../../lib/platform';
import { APP_STAGE, APP_VERSION, themeSummary } from './shared';
import s from './mypage.module.css';

type Confirm = 'sample' | 'empty' | null;

export function SettingsScreen() {
  const { settings, update } = useSettings();
  const toast = useToast();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const exportAll = useMutation((r) => r.user.exportAll());
  const reset = useMutation((r, mode: 'sample' | 'empty') => r.user.reset(mode));

  const onExport = async () => {
    const json = await exportAll.run();
    downloadDataUrl(`data:application/json;charset=utf-8,${encodeURIComponent(json)}`, `oshilog97-${todayISO()}.json`);
    toast('記録を書き出しました');
  };

  const onReset = async () => {
    if (!confirm) return;
    await reset.run(confirm);
    toast(confirm === 'sample' ? '見本の記録に戻しました' : '記録をすべて消しました');
    setConfirm(null);
  };

  return (
    <Screen title="各種設定" back>
      <Section title="表示" label="DISPLAY">
        <List label="表示">
          <ListRow title="テーマ" trailing={themeSummary(settings.theme)} to="/mypage/theme" />
        </List>
        <Field label="文字の大きさ">
          <ChipGroup<'standard' | 'large'>
            label="文字の大きさ"
            wrap
            value={settings.textSize}
            options={[
              { value: 'standard', label: '標準' },
              { value: 'large', label: '大きめ' },
            ]}
            onChange={(v) => update({ textSize: v })}
          />
        </Field>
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
          options={[{ value: 'all', label: '東海すべて' }, ...PREFECTURES.map((p) => ({ value: p.id, label: p.name }))]}
          onValue={(v) => update({ defaultPrefectureId: v })}
        />
      </Section>

      <Section title="記録のデータ" label="DATA" note="記録はこの端末の中だけに保存されています。">
        <List label="記録のデータ">
          <ListRow title="記録を書き出す（JSON）" meta="推し登録・参戦記録・支出・チェキ・プロフィール" onClick={onExport} />
          <ListRow title="見本の記録に戻す" meta="いまの記録を消して、最初の見本の記録を入れ直します" onClick={() => setConfirm('sample')} />
          <ListRow title="記録をすべて消す" meta="見た目の設定は残ります" onClick={() => setConfirm('empty')} />
        </List>
        <Notice title="読み込み（書き出したファイルから戻す）は未実装です">
          アプリ版で端末にファイルとして保存する機能も未実装です（いまはブラウザーのダウンロードで保存します）。
        </Notice>
      </Section>

      <Section title="その他" label="OTHERS">
        <List label="その他">
          <ListRow title="このアプリについて" to="/mypage/about" />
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
            ? 'いまの推し登録・参戦記録・支出・チェキ・プロフィールを消して、最初の見本の記録に入れ替えます。'
            : '推し登録・参戦記録・支出・チェキ・プロフィールをすべて消します。テーマなどの見た目の設定は残ります。'}
        </p>
        <p className={s.lead}>
          <strong>元に戻せません。</strong>必要なら先に「記録を書き出す」で保存してください。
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
