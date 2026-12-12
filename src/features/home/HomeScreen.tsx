import { Link } from 'react-router';
import { Badge, GroupMark, Icon, LinkButton, List, ListRow, Monogram, Phrase, QueryView, Screen, Section, Swatch } from '../../components';
import { useRegion } from '../../app/region';
import { useQuery } from '../../data/RepositoryProvider';
import { upcomingBirthdays, recordTotalYen } from '../../domain/aggregate';
import { daysBetween, formatDateDot, formatMonthDay, parseISO, todayISO, weekdayOf } from '../../domain/date';
import { yen } from '../../domain/format';
import type { NewsItem } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { coverArt } from '../../lib/placeholderArt';
import { useTheme } from '../../design/ThemeProvider';
import { oshiLevelLabel } from '../shared/OshiControl';
import { loadOshiTargets } from '../mypage/shared';
import { buildOshiViews, type OshiView } from './oshiStatus';
import s from './Home.module.css';

/** ホームに出すニュースの数（大きく1本＋見出し2本） */
const NEWS_ON_HOME = 3;

/**
 * ホーム。並び：題字 → あなたの推し → 記録の操作 → ニュース → 誕生日・特集・最近の推し活。
 * 推しがまだいないときは、ニュースを先に出し、推しの登録を短く案内する。
 */
export function HomeScreen() {
  const today = todayISO();
  const dir = useDirectoryIndex();
  const theme = useTheme();
  const { region, editionLabel } = useRegion();

  const content = useQuery(
    async (r) => {
      // その地方のニュース・特集だけ（グループに関係しないお知らせはどの地方にも出る）
      const [news, features] = await Promise.all([r.content.listNews({ limit: NEWS_ON_HOME + 3, regionId: region.id }), r.content.listFeatures({ regionId: region.id })]);
      return { news, features };
    },
    [region.id],
    ['content'],
  );
  const oshiQ = useQuery(
    async (r) => {
      const targets = await loadOshiTargets(r, dir.prime);
      const memberIds = targets.oshi.filter((o) => o.targetType === 'member').map((o) => o.targetId);
      const groupIds = targets.oshi.filter((o) => o.targetType === 'group').map((o) => o.targetId);
      const news = memberIds.length || groupIds.length ? await r.content.listNews({ memberIds, groupIds, limit: 1 }) : [];
      return { targets, news };
    },
    [],
    ['oshi', 'content', 'directory'],
  );
  const logQ = useQuery(
    async (r) => {
      const [records, chekis] = await Promise.all([r.activity.listRecords(), r.cheki.list()]);
      return { records, chekis };
    },
    [],
    ['activity', 'cheki'],
  );
  // 誕生日：この地方の名鑑から、これから1か月の人
  const bdQ = useQuery(
    async (r) => {
      const members = await r.directory.listMembers({ regionId: region.id, birthdayWithin: { from: today, days: 31 } });
      const list = upcomingBirthdays(members, today, 31);
      dir.prime({ members: list.slice(0, 5).map((x) => x.member) });
      return list;
    },
    [region.id, today],
    ['directory'],
  );

  const d = parseISO(today);
  const masthead = (
    <div className={s.masthead}>
      <p className={s.edition}>
        <span>{editionLabel}</span>
        <span className="num">
          {d.getFullYear()}年{d.getMonth() + 1}月{d.getDate()}日（{weekdayOf(today)}）
        </span>
      </p>
      <h1 className={s.logo}>
        推しLOG<span className={s.logoNum}>97</span>
      </h1>
    </div>
  );

  // 推しの登録が無いと分かったら、ニュースを先にする（読み込み中・失敗のときは推しの欄を上に置いたまま）
  const noOshi = oshiQ.data !== undefined && oshiQ.data.targets.oshi.length === 0;
  const oshiNews = noOshi ? [] : (oshiQ.data?.news ?? []);
  // 同じ記事を2か所に出さない（推しの欄に出した記事は、ニュースの欄から外す）
  const shownIds = new Set(oshiNews.map((n) => n.id));
  // 誕生日の欄の印（最推し・推し・気になる）
  const oshiLevelOf = new Map((oshiQ.data?.targets.oshi ?? []).filter((o) => o.targetType === 'member').map((o) => [o.targetId, o.level]));

  // 記録をつける入口（推しがいれば最推しの1件目のすぐ下に置き、ほかの推しが多くても押し出されないように）
  const quickActions = (
    <div className={`${s.quick} ${noOshi ? '' : s.quickIn}`} role="group" aria-label="記録をつける">
      <LinkButton to="/activity/records/new" variant="secondary" icon="plus" block>
        参戦記録
      </LinkButton>
      <LinkButton to="/cheki/new" variant="secondary" icon="plus" block>
        チェキ
      </LinkButton>
    </div>
  );

  const oshiSection = (
    <Section title="あなたの推し" major label="MY OSHI" more={{ to: '/mypage/oshi', text: '推し一覧' }} id="oshi">
      <QueryView state={oshiQ} what="推し">
        {({ targets }) => {
          const { featured, others } = buildOshiViews(targets, logQ.data, bdQ.data ?? [], today);
          if (featured.length === 0) return <p className={s.emptyLine}>登録した推しが名鑑に見つかりません。推し一覧で確かめてください。</p>;
          return (
            <>
              {/* 記録をつける入口は、最推しの1件目のすぐ下（最推しがメンバーとグループの2件あっても下がらない） */}
              {featured.slice(0, 1).map((v) => (
                <OshiPick key={v.entryId} v={v} />
              ))}
              {quickActions}
              {featured.slice(1).map((v) => (
                <OshiPick key={v.entryId} v={v} />
              ))}
              {(others.length > 0 || oshiNews.length > 0) && (
                <List label="そのほかの推しと、推しのニュース">
                  {others.map((v) => (
                    <ListRow
                      key={v.entryId}
                      to={v.to}
                      leading={v.color ? <Monogram name={v.name} color={v.color} size="sm" /> : <GroupMark name={v.name} size="sm" />}
                      overline={`${oshiLevelLabel(v.level)}・${v.sub}`}
                      title={v.name}
                      meta={v.brief || undefined}
                    />
                  ))}
                  {oshiNews.map((n) => (
                    <ListRow key={n.id} to={`/news/${n.id}`} overline={`推しのニュース・${formatDateDot(n.publishedAt.slice(0, 10), false)}`} title={n.title} wrap />
                  ))}
                </List>
              )}
            </>
          );
        }}
      </QueryView>
    </Section>
  );

  const noOshiPrompt = (
    <Section title="あなたの推し" id="oshi">
      <p className={s.prompt}>
        <Phrase>推しを登録すると、誕生日や最後に会った日がここに出ます。</Phrase>
      </p>
      <LinkButton to="/directory" variant="secondary" icon="search" block>
        名鑑で推しを探す
      </LinkButton>
    </Section>
  );

  const newsSection = (
    <Section title="ニュース" major label="NEWS" more={{ to: '/news', text: 'ニュース一覧' }} id="news">
      <QueryView state={content} what="ニュース">
        {({ news }) => <NewsDigest news={news.filter((n) => !shownIds.has(n.id)).slice(0, NEWS_ON_HOME)} />}
      </QueryView>
    </Section>
  );

  return (
    <Screen title="ホーム" root masthead={masthead}>
      {noOshi ? (
        <>
          {newsSection}
          {noOshiPrompt}
          {quickActions}
        </>
      ) : (
        <>
          {oshiSection}
          {newsSection}
        </>
      )}

      {/* 誕生日：これから31日以内 */}
      <Section title="誕生日" more={{ to: '/birthdays', text: '誕生日の一覧' }} id="birthday" note={`これから1か月の誕生日（${region.name}の名鑑に載っているメンバー）`}>
        <QueryView
          state={bdQ}
          what="誕生日"
          isEmpty={(list) => list.length === 0}
          empty={<p className={s.emptyLine}>これから1か月の誕生日はありません。</p>}
        >
          {(list) => (
            <ol className={s.bdays}>
              {list.slice(0, 5).map(({ member: m, inDays }) => (
                <li key={m.id}>
                  <Link
                    to={`/directory/members/${m.id}`}
                    className={s.bday}
                    aria-label={`${m.name}、${formatMonthDay(m.birthday!.month, m.birthday!.day)}、${inDays === 0 ? '今日' : `あと${inDays}日`}${oshiLevelOf.has(m.id) ? `、${oshiLevelLabel(oshiLevelOf.get(m.id)!)}` : ''}`}
                  >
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
                      {oshiLevelOf.has(m.id) && <Badge tone="muted">{oshiLevelLabel(oshiLevelOf.get(m.id)!)}</Badge>}
                    </span>
                    <span className={s.bdayGroup}>{dir.group(m.groupId)?.name}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </QueryView>
      </Section>

      {/* 特集：横に流す */}
      <Section title="特集" more={{ to: '/features', text: '特集一覧' }} id="feature" flush>
        <QueryView state={content} what="特集" isEmpty={(c) => c.features.length === 0} empty={<p className={`${s.emptyLine} ${s.padX}`}>特集はまだありません。</p>}>
          {({ features }) => (
            <ul className={s.features}>
              {features.map((f) => (
                <li key={f.id}>
                  <Link to={`/features/${f.id}`} className={s.feature}>
                    <img src={coverArt(f.id, theme.accent.fill[theme.base], theme.base === 'dark')} alt="" className={s.cover} />
                    <span className={s.kicker}>{f.kicker}</span>
                    <span className={s.featureTitle}>
                      <Phrase>{f.title}</Phrase>
                    </span>
                    <span className={s.featureSub}>{f.subtitle}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </QueryView>
      </Section>

      {/* 最近の推し活記録 */}
      <Section title="最近の推し活" more={{ to: '/activity?view=records', text: '参戦記録一覧' }} id="recent">
        <QueryView
          state={logQ}
          what="参戦記録"
          isEmpty={(l) => l.records.length === 0}
          empty={<p className={s.emptyLine}>まだ参戦の記録がありません。上の「参戦記録」から記録できます。</p>}
        >
          {({ records }) => {
            const past = records.filter((r) => r.date <= today);
            const last = past[0];
            return (
              <>
                {last && (
                  <p className={s.since}>
                    前回の参戦から <strong className="num">{daysBetween(last.date, today)}</strong> 日
                  </p>
                )}
                <List label="最近の参戦記録">
                  {records.slice(0, 3).map((r) => (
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
            );
          }}
        </QueryView>
      </Section>

      <p className={s.colophon}>{import.meta.env.VITE_SUPABASE_URL?'掲載内容の変更はアカウントの掲載申請からご連絡ください。':'掲載しているグループ・人物・会場・ニュースはすべて仮のデータです。'}</p>
    </Screen>
  );
}

/** 最推しの近況（名前と、誕生日・最後に会った日など2つの数字） */
function OshiPick({ v }: { v: OshiView }) {
  return (
    <Link to={v.to} className={s.pick}>
      <span className={s.pickHead}>
        {v.color ? <Monogram name={v.name} color={v.color} size="md" /> : <GroupMark name={v.name} size="md" />}
        <span className={s.pickText}>
          <span className={s.pickOver}>
            <Badge tone={v.level === 'main' ? 'accent' : 'muted'}>{oshiLevelLabel(v.level)}</Badge>
            <span className={s.pickSub}>{v.sub}</span>
          </span>
          <span className={s.pickName}>{v.name}</span>
        </span>
        <span className={s.pickChev} aria-hidden>
          <Icon name="chevron" size={18} />
        </span>
      </span>
      {v.facts.length > 0 && (
        <dl className={s.facts}>
          {v.facts.map((f) => (
            <div key={f.label} className={s.fact}>
              <dt>{f.label}</dt>
              <dd>
                <span className={s.factValue} data-today={f.today ? '' : undefined}>
                  {f.value}
                </span>
                {f.sub && <span className={`${s.factSub} num`}>{f.sub}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Link>
  );
}

/** ニュース：1本目だけ大きく、あとは見出しの一覧 */
function NewsDigest({ news }: { news: NewsItem[] }) {
  if (news.length === 0) return <p className={s.emptyLine}>ニュースはまだありません。</p>;
  const [lead, ...rest] = news;
  return (
    <>
      <Link to={`/news/${lead!.id}`} className={s.lead}>
        <span className={s.kicker}>
          {lead!.category}
          <span className="num">{formatDateDot(lead!.publishedAt.slice(0, 10), false)}</span>
        </span>
        <span className={s.leadTitle}>
          <Phrase>{lead!.title}</Phrase>
        </span>
        <span className={s.leadText}>{lead!.lead}</span>
      </Link>
      {rest.length > 0 && (
        <List label="ほかのニュース">
          {rest.map((n) => (
            <ListRow key={n.id} to={`/news/${n.id}`} overline={`${n.category}・${formatDateDot(n.publishedAt.slice(0, 10), false)}`} title={n.title} wrap />
          ))}
        </List>
      )}
    </>
  );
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
