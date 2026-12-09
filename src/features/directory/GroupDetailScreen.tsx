import { Link, useParams } from 'react-router';
import { Badge, KeyValueList, List, ListRow, Monogram, GroupMark, OfficialLinks, Screen, Section, Swatch, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { prefectureName } from '../../domain/area';
import { formatDateDot } from '../../domain/date';
import { affiliationEnd, currentAffiliations, isCurrentMemberOf } from '../../domain/member';
import type { AttendanceRecord, Group, Member, NewsItem } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useOpenLink } from '../../app/LinkOpener';
import { OshiControl } from '../shared/OshiControl';
import { DetailGate, ym, type Detail } from './DetailGate';
import { endReasonLabel, groupStatusLabel, roleLabel } from './labels';
import s from './Directory.module.css';

interface GroupDetail {
  group: Group;
  /** いまのメンバーと、卒業・移籍したメンバー */
  members: Member[];
  news: NewsItem[];
  records: AttendanceRecord[];
}

export function GroupDetailScreen() {
  const { groupId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const state = useQuery<Detail<GroupDetail>>(
    async (r) => {
      const group = await r.directory.getGroup(groupId);
      if (!group) return { id: groupId, value: null };
      const [members, news, records] = await Promise.all([
        r.directory.listMembers({ groupId, includeGraduated: true }),
        r.content.listNews({ groupIds: [groupId], limit: 3 }),
        r.activity.listRecords(),
      ]);
      // 事務所と、移籍した人のいまのグループだけをまとめて引く
      const otherGroupIds = [...new Set(members.map((m) => m.groupId).filter((id) => id !== groupId))];
      const batch = await r.directory.getMany({ groupIds: otherGroupIds, agencyIds: group.agencyId ? [group.agencyId] : [] });
      dir.prime({ groups: [group, ...batch.groups], members, agencies: batch.agencies });
      return { id: groupId, value: { group, members, news, records: records.filter((x) => x.groupIds.includes(groupId)) } };
    },
    [groupId],
    ['directory', 'content', 'activity'],
  );

  return (
    <DetailGate id={groupId} title="グループ" what="グループ" state={state}>
      {({ group: g, members, news, records }) => {
        const current = members.filter((m) => isCurrentMemberOf(m, g.id));
        const former = members
          .filter((m) => !isCurrentMemberOf(m, g.id))
          .map((m) => ({ m, end: affiliationEnd(m, g.id) }))
          .sort((a, b) => (b.end?.to ?? '').localeCompare(a.end?.to ?? ''));
        const agency = dir.agency(g.agencyId);
        return (
          <Screen title={g.name} back>
            <div className={s.hero}>
              <div className={s.heroTop}>
                <GroupMark name={g.name} size="lg" />
                <div className={s.heroText}>
                  <p className={s.overline}>グループ・{prefectureName(g.prefectureId)}</p>
                  <h2 className={s.name}>
                    <Phrase>{g.name}</Phrase>
                  </h2>
                  <p className={s.kana}>{g.kana}</p>
                </div>
              </div>
              {/* メンバーカラーを並べた帯（いまのメンバーの色の構成） */}
              <div className={s.colors} role="img" aria-label={`メンバーカラー：${current.map((m) => m.color.name).join('、')}`}>
                {current.map((m) => (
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

            <Section title="基本情報">
              <KeyValueList
                items={[
                  { k: '結成', v: <span className="num">{formatDateDot(g.formedOn, false)}</span> },
                  { k: '活動地域', v: [g.prefectureId, ...(g.activityPrefectureIds ?? [])].map(prefectureName).join('・') },
                  {
                    k: '事務所',
                    v: g.agencyId ? (
                      agency ? (
                        <Link to={`/directory/agencies/${agency.id}`} className={s.link}>
                          {agency.name}
                        </Link>
                      ) : (
                        '—'
                      )
                    ) : (
                      '所属なし（セルフプロデュース）'
                    ),
                  },
                  { k: '状況', v: groupStatusLabel(g.status) },
                  {
                    k: '人数',
                    v: (
                      <>
                        <span className="num">{current.length}</span>人
                      </>
                    ),
                  },
                ]}
              />
            </Section>

            <Section title="メンバー" label="MEMBERS" major>
              {current.length === 0 ? (
                <p className={s.small}>いま所属しているメンバーはいません。</p>
              ) : (
                <List label="メンバー">
                  {current.map((m) => {
                    const role = roleLabel(currentAffiliations(m).find((a) => a.groupId === g.id)?.role ?? 'member');
                    return (
                      <ListRow
                        key={m.id}
                        to={`/directory/members/${m.id}`}
                        leading={<Monogram name={m.name} color={m.color.hex} />}
                        title={m.name}
                        meta={
                          <>
                            <Swatch color={m.color.hex} /> {m.color.name}
                            {m.birthday && (
                              <span className="num">
                                ・{m.birthday.month}/{m.birthday.day}生まれ
                              </span>
                            )}
                            {role && <> <Badge tone="muted">{role}</Badge></>}
                          </>
                        }
                      />
                    );
                  })}
                </List>
              )}
            </Section>

            {former.length > 0 && (
              <Section title="卒業・移籍したメンバー">
                <List label="卒業・移籍したメンバー">
                  {former.map(({ m, end }) => {
                    const now = m.groupId !== g.id && isCurrentMemberOf(m, m.groupId) ? dir.group(m.groupId) : undefined;
                    return (
                      <ListRow
                        key={m.id}
                        to={`/directory/members/${m.id}`}
                        leading={<Monogram name={m.name} color={m.color.hex} size="sm" />}
                        title={m.name}
                        meta={
                          <>
                            {endReasonLabel(end?.endReason)}
                            {end?.to && <span className="num">・{ym(end.to)}</span>}
                            {now && `（いまは${now.name}）`}
                          </>
                        }
                      />
                    );
                  })}
                </List>
              </Section>
            )}

            <Section title="公式リンク">
              <OfficialLinks links={g.links} onOpen={(l) => openLink(l, g.name)} />
            </Section>

            {news.length > 0 && (
              <Section title="ニュース">
                <List label="このグループのニュース">
                  {news.map((n) => (
                    <ListRow key={n.id} to={`/news/${n.id}`} overline={formatDateDot(n.publishedAt.slice(0, 10), false)} title={n.title} wrap />
                  ))}
                </List>
              </Section>
            )}

            <Section title="あなたの記録" label="MY LOG" major more={{ to: '/activity', text: '参戦記録一覧' }}>
              {records.length === 0 ? (
                <p className={s.small}>まだこのグループの参戦記録はありません。</p>
              ) : (
                <KeyValueList
                  items={[
                    {
                      k: '参戦',
                      v: (
                        <>
                          <span className="num">{records.length}</span>回
                        </>
                      ),
                    },
                    {
                      k: '最後に行った日',
                      v: (
                        <Link to={`/activity/records/${records[0]!.id}`} className={s.link}>
                          <span className="num">{formatDateDot(records[0]!.date)}</span>
                        </Link>
                      ),
                    },
                    { k: 'はじめて', v: <span className="num">{formatDateDot(records[records.length - 1]!.date)}</span> },
                  ]}
                />
              )}
            </Section>
          </Screen>
        );
      }}
    </DetailGate>
  );
}
