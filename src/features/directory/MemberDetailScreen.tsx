import { Fragment } from 'react';
import { Link, useParams } from 'react-router';
import { Badge, ChekiFrame, KeyValueList, List, ListRow, Monogram, OfficialLinks, Screen, Section, Swatch, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { daysUntilBirthday, formatDateDot, formatMonthDay, todayISO } from '../../domain/date';
import { currentAffiliations, memberGroupIds } from '../../domain/member';
import type { AttendanceRecord, Cheki, ID, Member } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useChekiImage } from '../../hooks/useChekiImage';
import { useOpenLink } from '../../app/LinkOpener';
import { OshiControl } from '../shared/OshiControl';
import { DetailGate, ym, type Detail } from './DetailGate';
import { endReasonLabel, roleLabel } from './labels';
import { memberChekiCounts } from '../../domain/aggregate';
import s from './Directory.module.css';

interface MemberDetail {
  member: Member;
  chekis: Cheki[];
  /** このメンバーを推した参戦記録 */
  records: AttendanceRecord[];
  /** 参戦記録に書いた、このメンバーとのチェキの枚数 */
  chekiFromRecords: number;
  /** いまの所属ごとの、ほかのメンバー */
  mates: { groupId: ID; members: Member[] }[];
}

export function MemberDetailScreen() {
  const { memberId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const today = todayISO();
  const state = useQuery<Detail<MemberDetail>>(
    async (r) => {
      const member = await r.directory.getMember(memberId);
      if (!member) return { id: memberId, value: null };
      const currentIds = [...new Set(currentAffiliations(member).map((a) => a.groupId))];
      const [chekis, allRecords, batch, mateLists] = await Promise.all([
        r.cheki.list({ memberId }),
        r.activity.listRecords(),
        // 所属したことのあるグループだけを引く（名鑑の全件は読まない）
        r.directory.getMany({ groupIds: memberGroupIds(member) }),
        // 同じグループのメンバーは、いまの所属で
        Promise.all(currentIds.map((groupId) => r.directory.listMembers({ groupId }))),
      ]);
      const agencyIds = [...new Set(batch.groups.filter((g) => currentIds.includes(g.id)).flatMap((g) => (g.agencyId ? [g.agencyId] : [])))];
      const agencies = agencyIds.length ? (await r.directory.getMany({ agencyIds })).agencies : [];
      dir.prime({ groups: batch.groups, members: [member, ...mateLists.flat()], agencies });
      return {
        id: memberId,
        value: {
          member,
          chekis,
          records: allRecords.filter((x) => x.memberIds.includes(memberId)),
          chekiFromRecords: allRecords.reduce((a, x) => a + (memberChekiCounts(x).get(memberId) ?? 0), 0),
          mates: currentIds.map((groupId, i) => ({ groupId, members: (mateLists[i] ?? []).filter((x) => x.id !== memberId) })),
        },
      };
    },
    [memberId],
    ['directory', 'cheki', 'activity'],
  );

  return (
    <DetailGate id={memberId} title="メンバー" what="メンバー" state={state}>
      {({ member: m, chekis, records, chekiFromRecords, mates }) => {
        const current = currentAffiliations(m);
        const lastGroup = current.length === 0 ? dir.group(m.groupId) : undefined;
        const mainGroup = dir.group(current.find((a) => a.groupId === m.groupId)?.groupId ?? current[0]?.groupId);
        const agency = dir.agency(mainGroup?.agencyId);
        const until = m.birthday ? daysUntilBirthday(today, m.birthday.month, m.birthday.day) : undefined;
        // 所属の履歴：いまの所属を先に、あとは新しい順
        const history = [...m.affiliations].sort((a, b) => Number(!!a.to) - Number(!!b.to) || (b.to ?? b.from ?? '').localeCompare(a.to ?? a.from ?? ''));
        const groupLink = (id: ID, suffix?: string) => {
          const g = dir.group(id);
          return g ? (
            <Link to={`/directory/groups/${g.id}`} className={s.link}>
              {g.name}
              {suffix}
            </Link>
          ) : (
            '—'
          );
        };
        return (
          <Screen title={m.name} back>
            <div className={s.hero}>
              <div className={s.heroTop}>
                <Monogram name={m.name} color={m.color.hex} size="xl" label={`${m.name}（メンバーカラー ${m.color.name}）`} />
                <div className={s.heroText}>
                  <p className={s.overline}>
                    {current.length > 0
                      ? current.map((a, i) => {
                          const g = dir.group(a.groupId);
                          return (
                            <Fragment key={a.groupId}>
                              {i > 0 && '・'}
                              {g ? <Link to={`/directory/groups/${g.id}`}>{g.name}</Link> : null}
                            </Fragment>
                          );
                        })
                      : lastGroup
                        ? <>元<Link to={`/directory/groups/${lastGroup.id}`}>{lastGroup.name}</Link></>
                        : '所属なし'}
                  </p>
                  <h2 className={s.name}>
                    <Phrase>{m.name}</Phrase>
                  </h2>
                  <p className={s.kana}>{m.kana}</p>
                </div>
              </div>
              <p className={s.colorBar}>
                <span className={s.colorChip} style={{ background: m.color.hex }} aria-hidden />
                メンバーカラー <strong>{m.color.name}</strong>
                {m.status === 'graduated' && <Badge tone="solid">卒業</Badge>}
              </p>
              <div className={s.actions}>
                <OshiControl targetType="member" targetId={m.id} name={m.name} />
              </div>
              <p className={s.desc}>{m.profile}</p>
            </div>

            <Section title="プロフィール" label="PROFILE" major>
              <KeyValueList
                items={[
                  {
                    k: '誕生日',
                    v: m.birthday ? (
                      <>
                        {formatMonthDay(m.birthday.month, m.birthday.day)}
                        {until !== undefined && m.status === 'active' && <span className={s.kana}>　{until === 0 ? '今日' : `あと${until}日`}</span>}
                      </>
                    ) : (
                      '非公開'
                    ),
                  },
                  { k: '出身', v: m.hometown ?? '非公開' },
                  {
                    k: '所属',
                    v:
                      current.length > 0 ? (
                        current.map((a, i) => {
                          const role = roleLabel(a.role);
                          return (
                            <Fragment key={a.groupId}>
                              {i > 0 && '・'}
                              {groupLink(a.groupId, role ? `（${role}）` : undefined)}
                            </Fragment>
                          );
                        })
                      ) : (
                        'なし'
                      ),
                  },
                  {
                    k: '事務所',
                    v: agency ? (
                      <Link to={`/directory/agencies/${agency.id}`} className={s.link}>
                        {agency.name}
                      </Link>
                    ) : (
                      '—'
                    ),
                  },
                  ...(m.formerNames?.length
                    ? [
                        {
                          k: '前の活動名',
                          v: m.formerNames.map((f) => `${f.name}${f.until ? `（〜${ym(f.until)}）` : ''}`).join('、'),
                        },
                      ]
                    : []),
                ]}
              />
            </Section>

            <Section title="所属の履歴">
              <List label="所属の履歴">
                {history.map((a, i) => {
                  const g = dir.group(a.groupId);
                  const role = roleLabel(a.role);
                  return (
                    <ListRow
                      key={`${a.groupId}-${a.from ?? i}`}
                      to={g ? `/directory/groups/${g.id}` : undefined}
                      title={g?.name ?? '—'}
                      meta={
                        <>
                          <span className="num">
                            {ym(a.from)}〜{a.to ? ym(a.to) : 'いま'}
                          </span>
                          {role && `・${role}`}
                          {a.to && `・${endReasonLabel(a.endReason)}`}
                        </>
                      }
                    />
                  );
                })}
              </List>
            </Section>

            <Section title="あなたのチェキ" more={chekis.length ? { to: `/cheki?view=member&member=${m.id}`, text: 'アルバムで見る' } : undefined} flush>
              {chekis.length === 0 ? (
                <p className={s.small} style={{ padding: '0 var(--gutter)' }}>
                  まだありません。
                  <Link to="/cheki/new" className={s.link}>
                    チェキを追加
                  </Link>
                </p>
              ) : (
                <ul className={s.chekiStrip}>
                  {chekis.map((c) => (
                    <li key={c.id}>
                      <ChekiThumb cheki={c} colorOf={dir.colorOf} />
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="あなたの記録" label="MY LOG" major>
              <KeyValueList
                items={[
                  {
                    k: 'チェキ',
                    v: (
                      <>
                        <span className="num">{chekis.length}</span>枚（アルバム）・<span className="num">{chekiFromRecords}</span>枚（参戦記録）
                      </>
                    ),
                  },
                  {
                    k: '推した日',
                    v: (
                      <>
                        <span className="num">{records.length}</span>回
                      </>
                    ),
                  },
                  {
                    k: '最後に会った日',
                    v: records[0] ? (
                      <Link to={`/activity/records/${records[0].id}`} className={s.link}>
                        <span className="num">{formatDateDot(records[0].date)}</span>
                      </Link>
                    ) : (
                      '記録なし'
                    ),
                  },
                ]}
              />
            </Section>

            <Section title="公式リンク">
              <OfficialLinks links={m.links} onOpen={(l) => openLink(l, m.name)} />
            </Section>

            {mates
              .filter((x) => x.members.length > 0)
              .map((x) => (
                <Section key={x.groupId} title={mates.length > 1 ? `${dir.group(x.groupId)?.name ?? ''}のメンバー` : '同じグループのメンバー'}>
                  <List label={mates.length > 1 ? `${dir.group(x.groupId)?.name ?? ''}のメンバー` : '同じグループのメンバー'}>
                    {x.members.map((y) => (
                      <ListRow
                        key={y.id}
                        to={`/directory/members/${y.id}`}
                        leading={<Monogram name={y.name} color={y.color.hex} size="sm" />}
                        title={y.name}
                        meta={
                          <>
                            <Swatch color={y.color.hex} /> {y.color.name}
                          </>
                        }
                      />
                    ))}
                  </List>
                </Section>
              ))}
          </Screen>
        );
      }}
    </DetailGate>
  );
}

/** チェキの小さな画像（画像の URL は1枚ずつ引くので、部品に分ける） */
function ChekiThumb({ cheki: c, colorOf }: { cheki: Cheki; colorOf: (memberId: string) => string | undefined }) {
  const src = useChekiImage(c, colorOf, 'thumb');
  return (
    <Link to={`/cheki/${c.id}`} aria-label={`${formatDateDot(c.takenOn, false)}のチェキ`}>
      <ChekiFrame size="sm" src={src} alt="" caption={<span className="num">{c.takenOn.slice(5).replace('-', '.')}</span>} />
    </Link>
  );
}
