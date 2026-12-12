import { Badge, Button, Notice, QueryView, Screen, Section } from '../../components';
import { useState } from 'react';
import { canBuy, premium, purchases } from '../../lib/billing';
import { saveText } from '../../lib/platform';
import { monthlySeries } from '../../domain/aggregate';
import { useToast } from '../../components';
import { useQuery, useRepos } from '../../data/RepositoryProvider';
import s from './mypage.module.css';

const FEATURES: { name: string; free: string; premium: string }[] = [
  { name: '名鑑を見る・推し登録', free: '○', premium: '○' },
  { name: '参戦記録・支出の記録', free: '○', premium: '○' },
  { name: 'チェキのアルバム', free: '○', premium: '○' },
  { name: '月間・年間の集計', free: '○', premium: '○' },
  { name: 'ほかの端末への引き継ぎ', free: '○', premium: '○' },
  { name: '集計を表のファイルで書き出す', free: '—', premium: '○' },
];

export function MembershipScreen() {
  const toast = useToast(),
    repos = useRepos();
  const [busy, setBusy] = useState(false);
  const q = useQuery(
    async () => ({ active: await premium(), packages: canBuy ? ((await (await purchases()).getOfferings()).current?.availablePackages ?? []) : [] }),
    [],
    ['account'],
  );
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      q.reload();
    } catch {
      toast('手続きを完了できませんでした');
    } finally {
      setBusy(false);
    }
  }
  async function csv() {
    if (!(await premium())) throw Error();
    const [records, expenses, chekis] = await Promise.all([repos.activity.listRecords(), repos.activity.listExpenses(), repos.cheki.list()]);
    const years = new Set([...records.map((x) => x.date), ...expenses.map((x) => x.date), ...chekis.map((x) => x.takenOn)].map((x) => Number(x.slice(0, 4))));
    const rows = [...years]
      .sort()
      .flatMap((y) => monthlySeries(records, expenses, y, chekis).map((m) => [y, m.month, m.attendanceCount, m.chekiCount, m.totalYen].join(',')));
    await saveText('\uFEFF年,月,参戦回数,撮影枚数,支出円\r\n' + rows.join('\r\n'), 'oshilog97.csv', 'text/csv');
  }

  return (
    <Screen title="会員情報" back>
      <QueryView state={q} what="会員情報">
        {(membership) => (
          <>
            <Section title="いまのプラン" major label="PLAN">
              <div className={s.planNow}>
                <span className={s.planName}>{membership.active ? 'プレミアム会員' : '無料会員'}</span>
                <Badge tone="muted">{membership.active ? '購入済み' : '無料'}</Badge>
              </div>
              <p className={s.lead}>購入・解約は端末のストアで管理します。</p>
            </Section>

            <Section title="プランのちがい">
              <table className={s.table}>
                <thead>
                  <tr>
                    <th scope="col" className={s.thLeft}>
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

            <Section title="購入">
              <div className={s.stack}>
                {membership.active ? (
                  <Button disabled={busy} onClick={() => run(csv)}>
                    月別集計を表で書き出す
                  </Button>
                ) : membership.packages.length ? (
                  membership.packages.map((pkg) => (
                    <Button
                      key={pkg.identifier}
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await (await purchases()).purchasePackage({ aPackage: pkg });
                        })
                      }
                    >
                      {pkg.product.title}　{pkg.product.priceString}・ストアで確認
                    </Button>
                  ))
                ) : (
                  <Notice kind="info" title="この環境では購入できません">
                    販売中の商品がありません。
                  </Notice>
                )}
                {canBuy && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await (await purchases()).restorePurchases();
                        toast((await premium()) ? '購入を復元しました' : '復元できる購入はありません');
                      })
                    }
                  >
                    購入を復元
                  </Button>
                )}
              </div>
            </Section>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
