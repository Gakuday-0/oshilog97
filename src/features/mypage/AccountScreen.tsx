import { Link } from 'react-router';
import { Badge, Button, ButtonRow, KeyValueList, Loading, Notice, Screen, Section } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import s from './mypage.module.css';

export function AccountScreen() {
  const { data: account } = useQuery((r) => r.user.getAccount(), []);

  return (
    <Screen title="アカウント" back>
      {!account ? (
        <Loading />
      ) : (
        <>
          <Section title="いまの状態" label="ACCOUNT">
            <KeyValueList
              items={[
                { k: '状態', v: <Badge tone="solid">ゲスト</Badge> },
                { k: 'ログイン', v: 'していません' },
                { k: '記録の保存先', v: 'この端末の中だけ' },
                { k: '使いはじめた日', v: formatDateDot(account.createdAt.slice(0, 10), false) },
              ]}
            />
            <p className={s.lead}>アプリを消したり端末を替えたりすると、記録は消えます。残したいときは「各種設定」の「記録を書き出す」を使ってください。</p>
          </Section>

          <Section title="ログイン・会員登録" label="SIGN IN">
            <Notice title="ログインはまだできません">
              Apple・Google・メールアドレスでのログインは、Supabase の認証（Supabase Auth）で作る予定です。ボタンはまだ押せません。
            </Notice>
            <div className={s.stack}>
              <Button variant="primary" block disabled>
                Apple でサインイン
              </Button>
              <Button variant="secondary" block disabled>
                Google でログイン
              </Button>
              <Button variant="secondary" block disabled>
                メールアドレスで登録
              </Button>
            </div>
          </Section>

          <Section title="データの引き継ぎ" label="TRANSFER">
            <Notice title="ほかの端末への引き継ぎは未実装です">ログインの仕組みができたあとに、クラウドに保存して引き継げるようにする予定です。</Notice>
          </Section>

          <Section title="アカウントの削除" label="DELETE">
            <Notice title="アカウントの削除は未実装です">
              ゲストのあいだは、アカウントはありません。この端末の記録は
              <Link to="/mypage/settings" className={s.profileLink}>
                各種設定
              </Link>
              から消せます。
            </Notice>
            <ButtonRow>
              <Button variant="danger" disabled>
                アカウントを削除
              </Button>
            </ButtonRow>
          </Section>
        </>
      )}
    </Screen>
  );
}
