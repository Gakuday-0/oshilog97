import { Link } from 'react-router';
import { Badge, List, ListRow, Monogram, Screen, Section, Swatch, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { upcomingBirthdays, recordTotalYen } from '../../domain/aggregate';
import { daysBetween, daysUntilBirthday, formatDateDot, formatMonthDay, parseISO, todayISO, weekdayOf } from '../../domain/date';
import { yen } from '../../domain/format';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { coverArt } from '../../lib/placeholderArt';
import { useTheme } from '../../design/ThemeProvider';
import { oshiLevelLabel } from '../shared/OshiControl';
import s from './Home.module.css';

/** ホーム：ニュース・誕生日・特集・推し情報・最近の推し活記録 */
export function HomeScreen() {
  const today = todayISO();
  const dir = useDirectoryIndex();
  const theme = useTheme();
  const { data } = useQuery(
    async (r) => {
      const [news, features, oshi, records] = await Promise.all([
        r.content.listNews({ limit: 5 }),
        r.content.listFeatures(),
        r.oshi.list(),
        r.activity.listRecords(),
      ]);
      const oshiMemberIds = oshi.filter((o) => o.targetType === 'member').map((o) => o.targetId);
      const oshiGroupIds = oshi.filter((o) => o.targetType === 'group').map((o) => o.targetId);
      const oshiNews = await r.content.listNews({ memberIds: oshiMemberIds, groupIds: oshiGroupIds, limit: 3 });
      return { news, features, oshi, records, oshiNews };
    },
    [],
  );

  const d = parseISO(today);
  const masthead = (
    <div className={s.masthead}>
      <p className={s.edition}>
        <span>東海版</span>
        <span className="num">
          {d.getFullYear()}年{d.getMonth() + 1}月{d.getDate()}日（{weekdayOf(today)}）
        </span>
      </p>
      <h1 className={s.logo}>
        推しLOG<span className={s.logoNum}>97</span>
      </h1>
    </div>
  );

  const birthdays = upcomingBirthdays(dir.members, today, 31).slice(0, 6);
  const oshiMembers = (data?.oshi ?? [])
    .filter((o) => o.targetType === 'member')
    .sort((a, b) => order(a.level) - order(b.level))
    .map((o) => ({ entry: o, member: dir.member(o.targetId) }))
    .filter((x) => x.member);
  const recent = (data?.records ?? []).slice(0, 3);
  const [lead, ...restNews] = data?.news ?? [];
  const lastRecord = data?.records[0];

  return (
    <Screen title="ホーム" root masthead={masthead}>
      {/* ニュース：1本目だけ大きく、あとは見出しの一覧 */}
      <Section title="ニュース" label="NEWS" more={{ to: '/news' }} id="news">
        {lead && (
          <Link to={`/news/${lead.id}`} className={s.lead}>
            <span className={s.kicker}>
              {lead.category}
              <span className="num">{formatDateDot(lead.publishedAt.slice(0, 10), false)}</span>
            </span>
            <span className={s.leadTitle}><Phrase>{lead.title}</Phrase></span>
            <span className={s.leadText}>{lead.lead}</span>
          </Link>
        )}
        <List label="ほかのニュース">
          {restNews.map((n) => (
            <ListRow key={n.id} to={`/news/${n.id}`} overline={`${n.category}・${formatDateDot(n.publishedAt.slice(0, 10), false)}`} title={n.title} wrap />
          ))}
        </List>
      </Section>

      {/* 推し情報：登録した推しの近況 */}
      <Section title="推し情報" label="MY OSHI" more={{ to: '/mypage/oshi', text: '推し一覧' }} id="oshi">
        {oshiMembers.length === 0 ? (
          <p className={s.emptyLine}>
            まだ推しが登録されていません。<Link to="/directory">名鑑から登録</Link>
          </p>
        ) : (
          <List label="推しのメンバー">
            {oshiMembers.map(({ entry, member }) => {
              const m = member!;
              const g = dir.group(m.groupId);
              const until = m.birthday ? daysUntilBirthday(today, m.birthday.month, m.birthday.day) : undefined;
              const lastSeen = (data?.records ?? []).find((r) => r.memberIds.includes(m.id) || r.groupIds.includes(m.groupId));
              return (
                <ListRow
                  key={entry.id}
                  to={`/directory/members/${m.id}`}
                  leading={<Monogram name={m.name} color={m.color.hex} />}
                  overline={
                    <>
                      {entry.level === 'main' ? <Badge tone="accent">{oshiLevelLabel(entry.level)}</Badge> : <Badge tone="muted">{oshiLevelLabel(entry.level)}</Badge>} {g?.name}
                    </>
                  }
                  title={m.name}
                  meta={[
                    until === 0 ? '今日が誕生日' : until !== undefined && until <= 31 ? `誕生日まであと${until}日` : undefined,
                    lastSeen ? `最後に会った日 ${formatDateDot(lastSeen.date, false)}（${daysBetween(lastSeen.date, today)}日前）` : '記録なし',
                  ]
                    .filter(Boolean)
                    .join('　')}
                />
              );
            })}
          </List>
        )}
        {data && data.oshiNews.length > 0 && (
          <div className={s.oshiNews}>
            <p className={s.subhead}>推しのニュース</p>
            <List label="推しのニュース">
              {data.oshiNews.map((n) => (
                <ListRow key={n.id} to={`/news/${n.id}`} overline={formatDateDot(n.publishedAt.slice(0, 10), false)} title={n.title} wrap />
              ))}
            </List>
          </div>
        )}
      </Section>

      {/* 誕生日：これから31日以内 */}
      <Section title="誕生日" label="BIRTHDAY" more={{ to: '/birthdays' }} id="birthday" note="これから1か月の誕生日（名鑑に載っているメンバー）">
        <ol className={s.bdays}>
          {birthdays.map(({ member: m, inDays }) => (
            <li key={m.id}>
              <Link to={`/directory/members/${m.id}`} className={s.bday} aria-label={`${m.name}、${formatMonthDay(m.birthday!.month, m.birthday!.day)}、${inDays === 0 ? '今日' : `あと${inDays}日`}`}>
                <span className={s.bdayDate}>
                  <span className="num">
                    {m.birthday!.month}/{m.birthday!.day}
                  </span>
                  <span className={s.bdayIn} data-today={inDays === 0 ? '' : undefined}>
                    {inDays === 0 ? '今日' : `あと${inDays}日`}
                  </span>
                </span>
                <span className={s.bdayName}>
                  <Swatch color={m.color.hex} /> {m.name}
                </span>
                <span className={s.bdayGroup}>{dir.group(m.groupId)?.name}</span>
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      {/* 特集：横に流す */}
      <Section title="特集" label="FEATURE" more={{ to: '/features' }} id="feature" flush>
        <ul className={s.features}>
          {(data?.features ?? []).map((f) => (
            <li key={f.id}>
              <Link to={`/features/${f.id}`} className={s.feature}>
                <img src={coverArt(f.id, theme.accent.fill[theme.base], theme.base === 'dark')} alt="" className={s.cover} />
                <span className={s.kicker}>{f.kicker}</span>
                <span className={s.featureTitle}><Phrase>{f.title}</Phrase></span>
                <span className={s.featureSub}>{f.subtitle}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* 最近の推し活記録 */}
      <Section title="最近の推し活" label="RECENT LOG" more={{ to: '/activity' }} id="recent">
        {recent.length === 0 ? (
          <p className={s.emptyLine}>
            まだ記録がありません。<Link to="/activity/records/new">参戦を記録する</Link>
          </p>
        ) : (
          <>
            {lastRecord && (
              <p className={s.since}>
                前回の参戦から <strong className="num">{daysBetween(lastRecord.date, today)}</strong> 日
              </p>
            )}
            <List label="最近の参戦記録">
              {recent.map((r) => (
                <ListRow
                  key={r.id}
                  to={`/activity/records/${r.id}`}
                  leading={<DateBlock date={r.date} />}
                  title={r.title}
                  meta={[r.venueId ? dir.venue(r.venueId)?.name : r.venueName, `チェキ ${r.chekiCount}枚`].filter(Boolean).join('・')}
                  trailing={<span className="num">{yen(recordTotalYen(r))}</span>}
                />
              ))}
            </List>
          </>
        )}
      </Section>

      <p className={s.colophon}>掲載しているグループ・人物・会場・ニュースはすべて仮のデータです。</p>
    </Screen>
  );
}

function order(l: string) {
  return l === 'main' ? 0 : l === 'oshi' ? 1 : 2;
}

/** 日付の小さな見出し（一覧の左端） */
export function DateBlock({ date }: { date: string }) {
  return (
    <span className={s.dateBlock} aria-hidden>
      <span className={`${s.dbMonth} num`}>{Number(date.slice(5, 7))}月</span>
      <span className={`${s.dbDay} num`}>{Number(date.slice(8, 10))}</span>
      <span className={s.dbWd}>{weekdayOf(date)}</span>
    </span>
  );
}
