import {cloud} from '../../data/supabase/client';
import {premium} from '../../lib/billing';
import { Link } from 'react-router';
import { Badge, GroupMark, HeaderButton, Icon, List, ListRow, Monogram, QueryView, Screen, Section, Stat, StatGrid } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useQuery } from '../../data/RepositoryProvider';
import { todayISO } from '../../domain/date';
import { yearRange } from '../../domain/aggregate';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { oshiLevelLabel } from '../shared/OshiControl';
import { StorageNotice } from './StorageNotice';
import { loadOshiTargets, otakuHistory, themeSummary } from './shared';
import s from './mypage.module.css';

export function MyPageScreen() {
  const { settings } = useSettings();
  const dir = useDirectoryIndex();
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const main = useQuery(
    async (r) => {
      const [from, to] = yearRange(year);
      const [profile, targets, records, chekis] = await Promise.all([
        r.user.getProfile(),
        loadOshiTargets(r, dir.prime),
        r.activity.listRecords({ from, to }),
        r.cheki.list(),
      ]);
      return { profile, targets, recordCount: records.length, chekiCount: chekis.length };
    },
    [year],
    ['profile', 'oshi', 'activity', 'cheki'],
  );
  const { data: plan } = useQuery(
    async () => {
      return {signed:!!(await cloud?.auth.getSession())?.data.session,paid:await premium().catch(()=>false)};
    },
    [],
    ['account'],
  );

  // 通知はまだ届かない。選んだ数は「希望」として見せる
  const notifyWish = Object.entries(settings.notifications).filter(([k, v]) => k !== 'reminderTime' && v === true).length;

  return (
    <Screen title="マイページ" label="MY PAGE" root actions={<HeaderButton icon="gear" label="各種設定" to="/mypage/settings" />}>
      <StorageNotice />

      <QueryView state={main} what="マイページ">
        {({ profile, targets, recordCount, chekiCount }) => {
          const history = otakuHistory(profile.otakuSince, today);
          const oshi = targets.oshi;
          return (
            <>
              {/* プロフィールの入口（押すとプロフィールの画面へ） */}
              <Link to="/mypage/profile" className={s.profileEntry}>
                <Monogram name={profile.nickname || '？'} color={profile.avatarColor} size="lg" />
                <span className={s.profileText}>
                  <span className={s.nameLine}>
                    <span className={s.nickname}>{profile.nickname || '名前なし'}</span>
                    {profile.isSample && <Badge tone="muted">見本</Badge>}
                  </span>
                  {profile.handle && <span className={`${s.handle} ${s.block}`}>@{profile.handle}</span>}
                  {history && <span className={`${s.history} ${s.block}`}>推し活歴 {history}</span>}
                  {profile.isSample ? (
                    <span className={`${s.sampleNote} ${s.block}`}>見本のプロフィールです。編集すると自分のプロフィールになります。</span>
                  ) : (
                    <span className={s.entryHint}>プロフィールを見る</span>
                  )}
                </span>
                <span className={s.chev} aria-hidden>
                  <Icon name="chevron" size={18} />
                </span>
              </Link>

              <div className={s.stats}>
                <StatGrid>
                  <Stat label="推し登録" value={oshi.length} unit="件" />
                  <Stat label={`${year}年の参戦`} value={recordCount} unit="回" accent />
                  <Stat label="アルバム" value={chekiCount} unit="枚" />
                </StatGrid>
              </div>

              {/* 推しの入口（推し一覧へ） */}
              <Section title="推し" major label="OSHI" more={{ to: '/mypage/oshi', text: '推し一覧' }}>
                {oshi.length === 0 ? (
                  <p className={s.lead}>
                    まだ登録していません。
                    <Link to="/directory" className={s.profileLink}>
                      名鑑で推しを探す
                    </Link>
                  </p>
                ) : (
                  <List label="推し">
                    {oshi.slice(0, 3).map((o) => {
                      const badge = <Badge tone={o.level === 'main' ? 'accent' : 'muted'}>{oshiLevelLabel(o.level)}</Badge>;
                      if (o.targetType === 'member') {
                        const m = targets.members.get(o.targetId);
                        if (!m) return null;
                        return (
                          <ListRow
                            key={o.id}
                            leading={<Monogram name={m.name} color={m.color.hex} size="sm" />}
                            title={m.name}
                            meta={targets.groups.get(m.groupId)?.name}
                            trailing={badge}
                            to={`/directory/members/${m.id}`}
                          />
                        );
                      }
                      const g = targets.groups.get(o.targetId);
                      if (!g) return null;
                      return <ListRow key={o.id} leading={<GroupMark name={g.name} size="sm" />} title={g.name} meta="グループ" trailing={badge} to={`/directory/groups/${g.id}`} />;
                    })}
                  </List>
                )}
                {oshi.length > 3 && <p className={s.small}>ほか{oshi.length - 3}件は推し一覧にあります。</p>}
              </Section>
            </>
          );
        }}
      </QueryView>

      {/* プロフィール・推し一覧は上の欄から開く。ここには重ねて置かない */}
      <Section title="設定" major label="SETTINGS">
        <List label="設定">
          <ListRow title="テーマ" meta="色・文字の大きさ" trailing={themeSummary(settings.theme)} to="/mypage/theme" />
          <ListRow title="通知" trailing={notifyWish ? `設定${notifyWish}件` : 'オフ'} to="/mypage/notifications" />
          <ListRow title="アカウント" trailing={plan ? (plan.signed?'ログイン中':'ゲスト') : ''} to="/mypage/account" />
          <ListRow title="会員情報" trailing={plan ? (plan.paid ? 'プレミアム' : '無料会員') : ''} to="/mypage/membership" />
          <ListRow title="各種設定" meta="記録のデータ・カレンダー・名鑑の地域" to="/mypage/settings" />
          <ListRow title="このアプリについて" to="/mypage/about" />
        </List>
      </Section>
    </Screen>
  );
}
