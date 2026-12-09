import { Link, useParams } from 'react-router';
import { Badge, KeyValueList, List, ListRow, Loading, Monogram, GroupMark, NotFound, OfficialLinks, Screen, Section, Swatch, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { prefectureName } from '../../domain/area';
import { formatDateDot } from '../../domain/date';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useOpenLink } from '../../app/LinkOpener';
import { OshiControl } from '../shared/OshiControl';
import { groupStatusLabel } from './labels';
import s from './Directory.module.css';

export function GroupDetailScreen() {
  const { groupId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const { data, loading } = useQuery(
    async (r) => {
      const group = await r.directory.getGroup(groupId);
      if (!group) return undefined;
      const [members, news, records] = await Promise.all([
        r.directory.listMembers({ groupId, includeGraduated: true }),
        r.content.listNews({ groupIds: [groupId], limit: 3 }),
        r.activity.listRecords(),
      ]);
      return { group, members, news, records: records.filter((x) => x.groupIds.includes(groupId)) };
    },
    [groupId],
  );
  if (loading && !data) return <Screen title="グループ" back><Loading /></Screen>;
  if (!data) return <Screen title="グループ" back><NotFound what="グループ" /></Screen>;
  const { group: g, members, news, records } = data;
  const active = members.filter((m) => m.status === 'active');
  const graduated = members.filter((m) => m.status === 'graduated');
  const agency = dir.agency(g.agencyId);

  return (
    <Screen title={g.name} back>
      <div className={s.hero}>
        <div className={s.heroTop}>
          <GroupMark name={g.name} size="lg" />
          <div className={s.heroText}>
            <p className={s.overline}>グループ・{prefectureName(g.prefectureId)}</p>
            <h2 className={s.name}><Phrase>{g.name}</Phrase></h2>
            <p className={s.kana}>{g.kana}</p>
          </div>
        </div>
        {/* メンバーカラーを並べた帯（グループの色の構成） */}
        <div className={s.colors} role="img" aria-label={`メンバーカラー：${active.map((m) => m.color.name).join('、')}`}>
          {active.map((m) => (
            <span key={m.id} style={{ background: m.color.hex }} />
          ))}
        </div>
        <div className={s.actions}>
          <OshiControl targetType="group" targetId={g.id} name={g.name} />
        </div>
        <p className={s.desc}>{g.description}</p>
        <div className={s.tags}>
          {g.genres.map((x) => (
            <Badge key={x} tone="muted">
              {x}
            </Badge>
          ))}
        </div>
      </div>

      <Section title="基本情報" label="PROFILE">
        <KeyValueList
          items={[
            { k: '結成', v: <span className="num">{formatDateDot(g.formedOn, false)}</span> },
            { k: '活動地域', v: prefectureName(g.prefectureId) },
            { k: '事務所', v: agency ? <Link to={`/directory/agencies/${agency.id}`} className={s.link}>{agency.name}</Link> : '所属なし（セルフプロデュース）' },
            { k: '状況', v: groupStatusLabel(g.status) },
            { k: '人数', v: <><span className="num">{active.length}</span>人</> },
          ]}
        />
      </Section>

      <Section title="メンバー" label="MEMBERS">
        <List label="メンバー">
          {active.map((m) => (
            <ListRow
              key={m.id}
              to={`/directory/members/${m.id}`}
              leading={<Monogram name={m.name} color={m.color.hex} />}
              title={m.name}
              meta={
                <>
                  <Swatch color={m.color.hex} /> {m.color.name}
                  {m.birthday && <span className="num">・{m.birthday.month}/{m.birthday.day}生まれ</span>}
                </>
              }
            />
          ))}
        </List>
        {graduated.length > 0 && (
          <>
            <p className={s.small}>卒業したメンバー</p>
            <List label="卒業したメンバー">
              {graduated.map((m) => (
                <ListRow key={m.id} to={`/directory/members/${m.id}`} leading={<Monogram name={m.name} color={m.color.hex} size="sm" />} title={m.name} meta="卒業" />
              ))}
            </List>
          </>
        )}
      </Section>

      <Section title="公式リンク" label="OFFICIAL">
        <OfficialLinks links={g.links} onOpen={(l) => openLink(l, g.name)} />
      </Section>

      {news.length > 0 && (
        <Section title="ニュース" label="NEWS">
          <List label="このグループのニュース">
            {news.map((n) => (
              <ListRow key={n.id} to={`/news/${n.id}`} overline={formatDateDot(n.publishedAt.slice(0, 10), false)} title={n.title} wrap />
            ))}
          </List>
        </Section>
      )}

      <Section title="あなたの記録" label="MY LOG" more={{ to: '/activity', text: '推し活へ' }}>
        {records.length === 0 ? (
          <p className={s.small}>まだこのグループの参戦記録はありません。</p>
        ) : (
          <KeyValueList
            items={[
              { k: '参戦', v: <><span className="num">{records.length}</span>回</> },
              { k: '最後に行った日', v: <Link to={`/activity/records/${records[0]!.id}`} className={s.link}><span className="num">{formatDateDot(records[0]!.date)}</span></Link> },
              { k: 'はじめて', v: <span className="num">{formatDateDot(records[records.length - 1]!.date)}</span> },
            ]}
          />
        )}
      </Section>
    </Screen>
  );
}
