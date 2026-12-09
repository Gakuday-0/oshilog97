import { Badge, KeyValueList, List, ListRow, Screen, Section } from '../../components';
import { platformName } from '../../lib/platform';
import { APP_STAGE, APP_VERSION } from './shared';
import s from './mypage.module.css';

const LICENSES: { name: string; license: string }[] = [
  { name: 'React / React DOM', license: 'MIT' },
  { name: 'React Router', license: 'MIT' },
  { name: 'Capacitor', license: 'MIT' },
  { name: 'Vite', license: 'MIT' },
  { name: 'Noto Sans JP（@fontsource-variable）', license: 'SIL Open Font License 1.1' },
];

export function AboutScreen() {
  const platform = platformName();
  return (
    <Screen title="このアプリについて" back>
      <div className={s.appTitle}>
        <p className={s.appName}>
          推しLOG<small>97</small>
        </p>
        <p className={s.lead}>名古屋・東海の地下アイドルの名鑑と、推し活の記録のアプリです。</p>
      </div>

      <Section title="基本情報" label="ABOUT">
        <KeyValueList
          items={[
            { k: 'バージョン', v: <span className="num">{`${APP_VERSION}（${APP_STAGE}）`}</span> },
            { k: '動いている環境', v: platform === 'web' ? 'ブラウザー' : platform === 'ios' ? 'iOS' : platform === 'android' ? 'Android' : platform },
            { k: '運営', v: 'GAKU 97 IDOL PRODUCER WORKS' },
            { k: '対象の地域', v: '東海（愛知・岐阜・三重・静岡）。ほかの地域は準備中' },
          ]}
        />
      </Section>

      <Section title="掲載している情報について" label="DATA">
        <ul className={s.bullets}>
          <li>このプロトタイプの名鑑・ニュース・特集は、すべて架空の仮データです。実在のグループ・人物・会社・会場ではありません。</li>
          <li>写真の代わりに、メンバーカラーと頭文字の印を使っています。実在の人物の写真は使っていません。</li>
          <li>公式リンクの行き先は、すべて example.com です。</li>
          <li>ほかのサイトの情報を自動で集める機能（スクレイピング・X の API）は使っていません。</li>
        </ul>
      </Section>

      <Section title="規約など" label="POLICY">
        <List label="規約など">
          <li className={s.disabledLink}>
            <span>利用規約</span>
            <Badge tone="muted">準備中</Badge>
          </li>
          <li className={s.disabledLink}>
            <span>プライバシーポリシー</span>
            <Badge tone="muted">準備中</Badge>
          </li>
        </List>
      </Section>

      <Section title="使っているソフトウェア" label="LICENSES">
        <List label="使っているソフトウェア">
          {LICENSES.map((l) => (
            <ListRow key={l.name} title={l.name} meta={l.license} wrap />
          ))}
        </List>
      </Section>
    </Screen>
  );
}
