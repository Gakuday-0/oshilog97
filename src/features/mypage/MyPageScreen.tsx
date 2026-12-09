import { Link } from 'react-router';
import { Badge, GroupMark, HeaderButton, List, ListRow, Monogram, Screen, Section, Stat, StatGrid } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useQuery } from '../../data/RepositoryProvider';
import { todayISO } from '../../domain/date';
import { yearRange } from '../../domain/aggregate';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { oshiLevelLabel } from '../shared/OshiControl';
import { otakuHistory, themeSummary } from './shared';
import s from './mypage.module.css';

const LEVEL_ORDER = { main: 0, oshi: 1, interested: 2 } as const;

export function MyPageScreen() {
  const { settings } = useSettings();
  const dir = useDirectoryIndex();
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const { data } = useQuery(
    async (r) => {
      const [from, to] = yearRange(year);
      const [profile, oshi, records, chekis, account, membership] = await Promise.all([
        r.user.getProfile(),
        r.oshi.list(),
        r.activity.listRecords({ from, to }),
        r.cheki.list(),
        r.user.getAccount(),
        r.user.getMembership(),
      ]);
      return { profile, oshi, records, chekis, account, membership };
    },
    [year],
  );

  const oshi = [...(data?.oshi ?? [])].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const profile = data?.profile;
  const history = otakuHistory(profile?.otakuSince, today);
  const notifyOn = Object.entries(settings.notifications).filter(([k, v]) => k !== 'reminderTime' && v === true).length;

  return (
    <Screen title="マイページ" label="MY PAGE" root actions={<HeaderButton icon="gear" label="各種設定" to="/mypage/settings" />}>
      {profile && (
        <div className={s.profile}>
          <Monogram name={profile.nickname || '？'} color={profile.avatarColor} size="lg" />
          <div className={s.profileText}>
            <p className={s.nickname}>{profile.nickname || '名前なし'}</p>
            {profile.handle && <p className={s.handle}>@{profile.handle}</p>}
            {history && <p className={s.history}>推し活歴 {history}</p>}
            <Link to="/mypage/profile" className={s.profileLink}>
              プロフィールを見る・直す
            </Link>
          </div>
        </div>
      )}

      <div className={s.stats}>
        <StatGrid>
          <Stat label="推し登録" value={oshi.length} unit="件" />
          <Stat label={`${year}年の参戦`} value={data?.records.length ?? 0} unit="回" accent />
          <Stat label="アルバム" value={data?.chekis.length ?? 0} unit="枚" />
        </StatGrid>
      </div>

      <Section title="推し" label="OSHI" more={{ to: '/mypage/oshi', text: '推し一覧' }}>
        {oshi.length === 0 ? (
          <p className={s.lead}>
            まだ登録していません。<Link to="/directory" className={s.profileLink}>名鑑から探す</Link>
          </p>
        ) : (
          <List label="推し">
            {oshi.slice(0, 3).map((o) => {
              if (o.targetType === 'member') {
                const m = dir.member(o.targetId);
                if (!m) return null;
                return (
                  <ListRow
                    key={o.id}
                    leading={<Monogram name={m.name} color={m.color.hex} size="sm" />}
                    title={m.name}
                    meta={dir.group(m.groupId)?.name}
                    trailing={<Badge tone={o.level === 'main' ? 'accent' : 'muted'}>{oshiLevelLabel(o.level)}</Badge>}
                    to={`/directory/members/${m.id}`}
                  />
                );
              }
              const g = dir.group(o.targetId);
              if (!g) return null;
              return (
                <ListRow
                  key={o.id}
                  leading={<GroupMark name={g.name} size="sm" />}
                  title={g.name}
                  meta="グループ"
                  trailing={<Badge tone={o.level === 'main' ? 'accent' : 'muted'}>{oshiLevelLabel(o.level)}</Badge>}
                  to={`/directory/groups/${g.id}`}
                />
              );
            })}
          </List>
        )}
      </Section>

      <Section title="設定" label="SETTINGS">
        <List label="設定">
          <ListRow title="プロフィール" to="/mypage/profile" />
          <ListRow title="推し一覧" trailing={<span className="num">{oshi.length}件</span>} to="/mypage/oshi" />
          <ListRow title="テーマ" trailing={themeSummary(settings.theme)} to="/mypage/theme" />
          <ListRow title="通知" trailing={notifyOn ? `${notifyOn}件オン` : 'すべてオフ'} to="/mypage/notifications" />
          <ListRow title="アカウント" trailing={data?.account.status === 'guest' ? 'ゲスト' : ''} to="/mypage/account" />
          <ListRow title="会員情報" trailing={data?.membership.plan === 'premium' ? 'プレミアム' : '無料会員'} to="/mypage/membership" />
          <ListRow title="各種設定" to="/mypage/settings" />
          <ListRow title="このアプリについて" to="/mypage/about" />
        </List>
      </Section>
    </Screen>
  );
}
