import { useParams } from 'react-router';
import { GroupMark, KeyValueList, List, ListRow, Loading, NotFound, OfficialLinks, Screen, Section, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { prefectureName } from '../../domain/area';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useOpenLink } from '../../app/LinkOpener';
import s from './Directory.module.css';

export function AgencyDetailScreen() {
  const { agencyId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const { data: a, loading } = useQuery((r) => r.directory.getAgency(agencyId), [agencyId]);
  if (loading && !a) return <Screen title="事務所" back><Loading /></Screen>;
  if (!a) return <Screen title="事務所" back><NotFound what="事務所" /></Screen>;
  const groups = dir.groups.filter((g) => g.agencyId === a.id);
  return (
    <Screen title={a.name} back>
      <div className={s.hero}>
        <p className={s.overline}>事務所・{prefectureName(a.prefectureId)}</p>
        <h2 className={s.name}><Phrase>{a.name}</Phrase></h2>
        <p className={s.kana}>{a.kana}</p>
        <p className={s.desc}>{a.description}</p>
      </div>
      <Section title="基本情報" label="PROFILE">
        <KeyValueList
          items={[
            { k: '所在地', v: a.address },
            { k: '設立', v: a.foundedYear ? <><span className="num">{a.foundedYear}</span>年</> : '—' },
            { k: '所属', v: <><span className="num">{groups.length}</span>組</> },
          ]}
        />
      </Section>
      <Section title="所属グループ" label="GROUPS">
        <List label="所属グループ">
          {groups.map((g) => (
            <ListRow key={g.id} to={`/directory/groups/${g.id}`} leading={<GroupMark name={g.name} />} title={g.name} meta={`${g.formedOn.slice(0, 4)}年結成`} />
          ))}
        </List>
      </Section>
      <Section title="公式リンク" label="OFFICIAL">
        <OfficialLinks links={a.links} onOpen={(l) => openLink(l, a.name)} />
      </Section>
    </Screen>
  );
}
