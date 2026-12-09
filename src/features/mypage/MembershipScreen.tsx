import { Badge, Button, Loading, Notice, Screen, Section } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import s from './mypage.module.css';

const FEATURES: { name: string; free: string; premium: string }[] = [
  { name: '名鑑を見る・推し登録', free: '○', premium: '○' },
  { name: '参戦記録・支出の記録', free: '○', premium: '○' },
  { name: 'チェキのアルバム', free: '○', premium: '○' },
  { name: '月間・年間の集計', free: '○', premium: '○' },
  { name: 'クラウドに保存・機種変更', free: '—', premium: '予定' },
  { name: '集計の書き出し（表計算）', free: '—', premium: '予定' },
];

export function MembershipScreen() {
  const { data: membership } = useQuery((r) => r.user.getMembership(), []);

  return (
    <Screen title="会員情報" back>
      {!membership ? (
        <Loading />
      ) : (
        <>
          <Section title="いまのプラン" label="PLAN">
            <div className={s.planNow}>
              <span className={s.planName}>{membership.plan === 'premium' ? 'プレミアム会員' : '無料会員'}</span>
              <Badge tone="muted">お支払いはありません</Badge>
            </div>
            <p className={s.lead}>いまの機能はすべて無料で使えます。</p>
          </Section>

          <Section title="プランのちがい（案）" label="COMPARE" note="プレミアムの内容と価格はまだ決まっていません。">
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col" style={{ textAlign: 'left', paddingLeft: 0 }}>
                    機能
                  </th>
                  <th scope="col">無料</th>
                  <th scope="col">プレミアム</th>
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((f) => (
                  <tr key={f.name}>
                    <th scope="row">{f.name}</th>
                    <td className={f.free === '○' ? s.yes : s.no}>{f.free}</td>
                    <td className={f.premium === '○' ? s.yes : s.no}>{f.premium}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section title="購入" label="PURCHASE">
            <Notice title="課金の仕組みは未実装です">
              アプリ内課金（App Store・Google Play）にはまだつないでいません。価格は未定で、購入も復元もできません。
            </Notice>
            <div className={s.stack}>
              <Button variant="accent" block disabled>
                プレミアムに登録（準備中）
              </Button>
              <Button variant="secondary" block disabled>
                購入を復元
              </Button>
            </div>
          </Section>
        </>
      )}
    </Screen>
  );
}
