import { useParams } from 'react-router';
import { Badge, GroupMark, KeyValueList, List, ListRow, OfficialLinks, Screen, Section, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import type { DirectoryQuery } from '../../data/repositories';
import { prefectureName } from '../../domain/area';
import type { Agency, Group } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useOpenLink } from '../../app/LinkOpener';
import { DetailGate, type Detail } from './DetailGate';
import { groupStatusLabel } from './labels';
import s from './Directory.module.css';

/**
 * 事務所で絞る検索（agencyId）。
 * 窓口が agencyId に対応するまでは全グループが返るので、下で事務所の ID でもう一度絞る。
 */
type GroupsOfAgency = DirectoryQuery & { agencyId: string };

export function AgencyDetailScreen() {
  const { agencyId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const state = useQuery<Detail<{ agency: Agency; groups: Group[] }>>(
    async (r) => {
      const agency = await r.directory.getAgency(agencyId);
      if (!agency) return { id: agencyId, value: null };
      const query: GroupsOfAgency = { agencyId };
      const groups = (await r.directory.listGroups(query)).filter((g) => g.agencyId === agencyId);
      dir.prime({ agencies: [agency], groups });
      return { id: agencyId, value: { agency, groups } };
    },
    [agencyId],
    ['directory'],
  );

  return (
    <DetailGate id={agencyId} title="事務所" what="事務所" state={state}>
      {({ agency: a, groups }) => (
        <Screen title={a.name} back>
          <div className={s.hero}>
            <p className={s.overline}>事務所・{prefectureName(a.prefectureId)}</p>
            <h2 className={s.name}>
              <Phrase>{a.name}</Phrase>
            </h2>
            <p className={s.kana}>{a.kana}</p>
            <p className={s.desc}>{a.description}</p>
          </div>
          <Section title="基本情報">
            <KeyValueList
              items={[
                { k: '所在地', v: a.address },
                {
                  k: '設立',
                  v: a.foundedYear ? (
                    <>
                      <span className="num">{a.foundedYear}</span>年
                    </>
                  ) : (
                    '—'
                  ),
                },
                {
                  k: '所属',
                  v: (
                    <>
                      <span className="num">{groups.length}</span>組
                    </>
                  ),
                },
              ]}
            />
          </Section>
          <Section title="所属グループ" label="GROUPS" major>
            {groups.length === 0 ? (
              <p className={s.small}>名鑑に載っている所属グループはありません。</p>
            ) : (
              <List label="所属グループ">
                {groups.map((g) => (
                  <ListRow
                    key={g.id}
                    to={`/directory/groups/${g.id}`}
                    leading={<GroupMark name={g.name} />}
                    title={g.name}
                    meta={
                      <>
                        {g.formedOn.slice(0, 4)}年結成 {g.status !== 'active' && <Badge tone="muted">{groupStatusLabel(g.status)}</Badge>}
                      </>
                    }
                  />
                ))}
              </List>
            )}
          </Section>
          <Section title="公式リンク">
            <OfficialLinks links={a.links} onOpen={(l) => openLink(l, a.name)} />
          </Section>
        </Screen>
      )}
    </DetailGate>
  );
}
