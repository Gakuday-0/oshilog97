import { KeyValueList, List, ListRow, Screen, Section } from '../../components';
import { useRegion } from '../../app/region';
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
  const { region, prefectures } = useRegion();
  return (
    <Screen title="このアプリについて" back>
      <div className={s.appTitle}>
        <p className={s.appName}>
          推しLOG<small>97</small>
        </p>
        <p className={s.lead}>{region.name}の地下アイドルの名鑑と、推し活の記録のアプリです。</p>
      </div>

      <Section title="基本情報" major label="ABOUT">
        <KeyValueList
          items={[
            { k: 'バージョン', v: <span className="num">{`${APP_VERSION}（${APP_STAGE}）`}</span> },
            { k: '使っている端末', v: platform === 'web' ? 'ブラウザー' : platform === 'ios' ? 'iPhone' : platform === 'android' ? 'Android' : platform },
            { k: '運営', v: 'GAKU 97 IDOL PRODUCER WORKS' },
            { k: '対象の地域', v: `${region.name}（${prefectures.map((p) => p.name).join('・')}）` },
          ]}
        />
      </Section>

      <Section title="掲載している情報について">
        <ul className={s.bullets}>
          <li>初期データは架空の見本です。</li>
          <li>写真の代わりに、メンバーカラーと頭文字の印を使っています。</li>
          <li>初期データの公式リンクは見本のため、実際のサイトにはつながりません。</li>
          <li>ほかのサイトの情報を自動で集めることはしていません。</li>
        </ul>
      </Section>

      <Section title="利用規約（試作版）">
        <p className={s.lead}>個人の記録にお使いください。無断転載や嫌がらせは禁止します。写真は撮影・保存・共有が許可された範囲で扱い、写っている人のプライバシーを守ってください。掲載情報は変わることがあります。来場前に会場の公式案内をご確認ください。</p>
        <p className={s.lead}>購入の条件と金額はストアの確認画面に表示されます。定期購入はストアの設定で解約できます。アカウントを削除しても解約されません。</p>
      </Section>
      <Section title="プライバシーポリシー（試作版）">
        <p className={s.lead}>プロフィール・推し・写真・支出・参戦記録は端末に保存します。下書きは最長7日間です。ログインには認証サービスを使い、クラウドに保存すると画像を含む記録を Supabase に送ります。購入管理には RevenueCat、配信には端末の通知サービスを使います。地図検索時は会場住所を Google に送ります。</p>
        <p className={s.lead}>端末の記録は各種設定、クラウドの記録はアカウント削除で消せます。書き出したファイルは別に削除してください。</p>
      </Section>
      <Section title="お問い合わせ">
        {import.meta.env.VITE_CONTACT_EMAIL ? <a href={'mailto:'+import.meta.env.VITE_CONTACT_EMAIL}>運営にメールする</a> : <p>試作版の配布元にお知らせください。</p>}
      </Section>
      <Section title="使っているソフトウェア">
        <List label="使っているソフトウェア">
          {LICENSES.map((l) => (
            <ListRow key={l.name} title={l.name} meta={l.license} wrap />
          ))}
        </List>
      </Section>
    </Screen>
  );
}
