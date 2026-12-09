import { Link, useParams } from 'react-router';
import { Badge, ChekiFrame, chekiSrc, KeyValueList, List, ListRow, Loading, Monogram, NotFound, OfficialLinks, Screen, Section, Swatch, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { daysUntilBirthday, formatDateDot, formatMonthDay, todayISO } from '../../domain/date';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useOpenLink } from '../../app/LinkOpener';
import { OshiControl } from '../shared/OshiControl';
import s from './Directory.module.css';

export function MemberDetailScreen() {
  const { memberId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const today = todayISO();
  const { data, loading } = useQuery(
    async (r) => {
      const member = await r.directory.getMember(memberId);
      if (!member) return undefined;
      const [chekis, records, mates] = await Promise.all([r.cheki.list({ memberId }), r.activity.listRecords(), r.directory.listMembers({ groupId: member.groupId })]);
      return { member, chekis, records: records.filter((x) => x.memberIds.includes(memberId)), mates: mates.filter((m) => m.id !== memberId) };
    },
    [memberId],
  );
  if (loading && !data) return <Screen title="メンバー" back><Loading /></Screen>;
  if (!data) return <Screen title="メンバー" back><NotFound what="メンバー" /></Screen>;
  const { member: m, chekis, records, mates } = data;
  const g = dir.group(m.groupId);
  const agency = dir.agency(g?.agencyId);
  const until = m.birthday ? daysUntilBirthday(today, m.birthday.month, m.birthday.day) : undefined;
  const chekiFromRecords = records.reduce((a, r) => a + (r.memberIds[0] === m.id ? r.chekiCount : 0), 0);

  return (
    <Screen title={m.name} back>
      <div className={s.hero}>
        <div className={s.heroTop}>
          <Monogram name={m.name} color={m.color.hex} size="xl" label={`${m.name}（メンバーカラー ${m.color.name}）`} />
          <div className={s.heroText}>
            <p className={s.overline}>{g ? <Link to={`/directory/groups/${g.id}`}>{g.name}</Link> : '所属なし'}</p>
            <h2 className={s.name}><Phrase>{m.name}</Phrase></h2>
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

      <Section title="プロフィール" label="PROFILE">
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
            { k: '加入', v: m.joinedOn ? <span className="num">{formatDateDot(m.joinedOn, false)}</span> : '—' },
            { k: '所属', v: g ? <Link to={`/directory/groups/${g.id}`} className={s.link}>{g.name}</Link> : '—' },
            { k: '事務所', v: agency ? <Link to={`/directory/agencies/${agency.id}`} className={s.link}>{agency.name}</Link> : '—' },
          ]}
        />
      </Section>

      <Section title="あなたのチェキ" label="CHEKI" more={chekis.length ? { to: `/cheki?view=member&member=${m.id}` } : undefined} flush>
        {chekis.length === 0 ? (
          <p className={s.small} style={{ padding: '0 var(--gutter)' }}>
            まだありません。<Link to="/cheki/new" className={s.link}>チェキを追加</Link>
          </p>
        ) : (
          <ul className={s.chekiStrip}>
            {chekis.map((c) => (
              <li key={c.id}>
                <Link to={`/cheki/${c.id}`} aria-label={`${formatDateDot(c.takenOn, false)}のチェキ`}>
                  <ChekiFrame size="sm" src={chekiSrc(c, dir.colorOf)} alt="" caption={<span className="num">{c.takenOn.slice(5).replace('-', '.')}</span>} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="あなたの記録" label="MY LOG">
        <KeyValueList
          items={[
            { k: 'チェキ', v: <><span className="num">{chekis.length}</span>枚（アルバム）・<span className="num">{chekiFromRecords}</span>枚（参戦記録）</> },
            { k: '推した日', v: <><span className="num">{records.length}</span>回</> },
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

      <Section title="公式リンク" label="OFFICIAL">
        <OfficialLinks links={m.links} onOpen={(l) => openLink(l, m.name)} />
      </Section>

      {mates.length > 0 && (
        <Section title="同じグループのメンバー" label="MEMBERS">
          <List label="同じグループのメンバー">
            {mates.map((x) => (
              <ListRow key={x.id} to={`/directory/members/${x.id}`} leading={<Monogram name={x.name} color={x.color.hex} size="sm" />} title={x.name} meta={<><Swatch color={x.color.hex} /> {x.color.name}</>} />
            ))}
          </List>
        </Section>
      )}
    </Screen>
  );
}
