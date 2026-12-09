import { Link } from 'react-router';
import { Badge, Button, ButtonRow, KeyValueList, Notice, QueryView, Screen, Section } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import s from './mypage.module.css';

export function AccountScreen() {
  const q = useQuery((r) => r.user.getAccount(), [], ['account']);

  return (
    <Screen title="アカウント" back>
      <QueryView state={q} what="アカウント">
        {(account) => (
          <>
            <Section title="いまの状態" major label="ACCOUNT">
              <KeyValueList
                items={[
                  { k: '状態', v: <Badge tone="solid">ゲスト</Badge> },
                  { k: 'ログイン', v: 'していません' },
                  { k: '記録の保存先', v: 'この端末の中だけ' },
                  { k: '使いはじめた日', v: formatDateDot(account.createdAt.slice(0, 10), false) },
                ]}
              />
              <p className={s.lead}>アプリを消したり端末を替えたりすると、記録は消えます。いまは、ほかの端末に引き継ぐ方法がありません。</p>
            </Section>

            <Section title="ログイン・会員登録">
              <Notice title="ログインは準備中です">いまはボタンを押せません。</Notice>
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

            <Section title="データの引き継ぎ">
              <Notice title="ほかの端末への引き継ぎは準備中です">ログインできるようになったら、引き継げるようにする予定です。</Notice>
            </Section>

            <Section title="アカウントの削除">
              <Notice title="アカウントの削除は準備中です">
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
      </QueryView>
    </Screen>
  );
}
