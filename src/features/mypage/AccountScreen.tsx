import { useEffect, useState } from 'react';
import { Button, Notice, Screen, Section, useToast } from '../../components';
import { useRepos } from '../../data/RepositoryProvider';
import { cloud, head, upload, download, login, deleteAccount } from '../../data/supabase/client';
import { clearAllDrafts } from '../../hooks/useDraft';
import { clearDraft } from '../cheki/draftStore';
import s from './mypage.module.css';

export function AccountScreen() {
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [details, setDetails] = useState('');
  const [identity, setIdentity] = useState('');
  const [uid, user] = useState(''),
    [busy, setBusy] = useState(false);
  const [remote, setRemote] = useState<Awaited<ReturnType<typeof head>>>();
  const toast = useToast(),
    repos = useRepos();
  useEffect(() => {
    const sub = cloud?.auth.onAuthStateChange((_, session) => {
      user(session?.user.id ?? '');
      setIdentity(session?.user.email ?? '');
    });
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let live = true;
    setRemote(undefined);
    if (uid)
      void head().then(
        (data) => {
          if (live) setRemote(data);
        },
        () => toast('クラウドの情報を取得できませんでした'),
      );
    return () => {
      live = false;
    };
  }, [uid, toast]);
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      toast('処理できませんでした。通信と入力内容を確認し、最新の状態を読み直してください');
    } finally {
      setBusy(false);
    }
  }
  async function sync() {
    if (!confirm('この端末のすべての記録と画像を ' + identity + ' に送信し、クラウドの内容を置き換えますか？')) return;
    await upload(uid, remote?.version, await repos.user.exportAll());
    setRemote(await head());
    toast('クラウドに保存しました');
  }
  async function restore() {
    if (!remote || !confirm('この端末の記録・画像・設定をクラウドの内容に入れ替えます。下書きも消えます。よろしいですか？')) return;
    await repos.user.restore(await download(uid, remote.version));
    clearAllDrafts();
    await clearDraft();
    location.reload();
  }
  return (
    <Screen title="アカウント" back>
      <Section title={uid ? 'ログイン中' : 'ゲスト'} major>
        <p className={s.lead}>
          記録は端末に保存されます。ログインやログアウトだけでは移動・削除されません。共有端末では使用後に各種設定から端末の記録を消してください。
        </p>
        {!cloud ? (
          <Notice title="この版ではクラウドに接続していません">機種変更には各種設定の画像付きバックアップをご利用ください。</Notice>
        ) : !uid ? (
          <fieldset disabled={busy} className={s.stack}>
            <Button onClick={() => run(() => login('apple'))}>Apple でサインイン</Button>
            <Button onClick={() => run(() => login('google'))}>Google でログイン</Button>
            <label>
              メールアドレス
              <input className="entry" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <Button
              disabled={!email}
              onClick={() =>
                run(async () => {
                  const { error } = await cloud!.auth.signInWithOtp({ email });
                  if (error) throw error;
                  toast('登録・ログイン用のコードを送信しました');
                })
              }
            >
              確認コードを送る
            </Button>
            <label>
              メールに届いたコード
              <input className="entry" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <Button
              disabled={!code}
              onClick={() =>
                run(async () => {
                  const { error } = await cloud!.auth.verifyOtp({ email, token: code, type: 'email' });
                  if (error) throw error;
                  setCode('');
                })
              }
            >
              登録・ログイン
            </Button>
          </fieldset>
        ) : (
          <fieldset disabled={busy} className={s.stack}>
            <p style={{ overflowWrap: 'anywhere' }}>{identity}</p>
            <p>クラウドの最終保存　{remote === undefined ? '未確認' : remote ? new Date(remote.saved_at).toLocaleString('ja-JP') : '保存なし'}</p>
            <Button disabled={remote === undefined} onClick={() => run(sync)}>
              端末からクラウドに保存
            </Button>
            <Button disabled={!remote} onClick={() => run(restore)}>
              クラウドから端末に引き継ぐ
            </Button>
            <Button onClick={() => run(async () => setRemote(await head()))}>最新の状態を確認</Button>
            <label>
              名鑑・ニュースの掲載申請
              <textarea
                className="entry"
                rows={5}
                maxLength={5000}
                placeholder="団体名・掲載内容・公式サイト・権利者の許諾範囲"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </label>
            <Button
              disabled={!details.trim()}
              onClick={() =>
                run(async () => {
                  if (!confirm('掲載する権限があり、運営による確認後の公開に同意しますか？')) return;
                  const { error } = await cloud!.from('listing_requests').insert({ details, permission: true });
                  if (error) throw error;
                  setDetails('');
                  toast('掲載申請を送りました');
                })
              }
            >
              掲載を申請
            </Button>
            <Button
              onClick={() =>
                run(async () => {
                  await detachPush();
                  const { error } = await cloud!.auth.signOut({ scope: 'local' });
                  if (error) throw error;
                  location.reload();
                })
              }
            >
              ログアウト
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                run(async () => {
                  if (confirm('アカウントとクラウドの画像・記録を完全に削除します。端末の記録とストアの契約は残ります。削除しますか？')) {
                    await deleteAccount(uid);
                    location.reload();
                  }
                })
              }
            >
              アカウントを削除
            </Button>
          </fieldset>
        )}
      </Section>
    </Screen>
  );
}

import { detachPush } from '../../lib/notifications';
