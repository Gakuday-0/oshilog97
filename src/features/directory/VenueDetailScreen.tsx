import { useParams } from 'react-router';
import { KeyValueList, List, ListRow, OfficialLinks, Screen, Section, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { prefectureName } from '../../domain/area';
import { formatDateDot } from '../../domain/date';
import type { AttendanceRecord, Venue } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useOpenLink } from '../../app/LinkOpener';
import { DetailGate, type Detail } from './DetailGate';
import s from './Directory.module.css';

export function VenueDetailScreen() {
  const { venueId = '' } = useParams();
  const dir = useDirectoryIndex();
  const openLink = useOpenLink();
  const state = useQuery<Detail<{ venue: Venue; records: AttendanceRecord[] }>>(
    async (r) => {
      const venue = await r.directory.getVenue(venueId);
      if (!venue) return { id: venueId, value: null };
      dir.prime({ venues: [venue] });
      const records = (await r.activity.listRecords()).filter((x) => x.venueId === venueId);
      return { id: venueId, value: { venue, records } };
    },
    [venueId],
    ['directory', 'activity'],
  );

  return (
    <DetailGate id={venueId} title="ライブハウス" what="ライブハウス" state={state}>
      {({ venue: v, records }) => (
        <Screen title={v.name} back>
          <div className={s.hero}>
            <p className={s.overline}>ライブハウス・{prefectureName(v.prefectureId)}</p>
            <h2 className={s.name}>
              <Phrase>{v.name}</Phrase>
            </h2>
            <p className={s.kana}>{v.kana}</p>
          </div>
          {/* 行く前に知りたい所在地・アクセスを先に出す */}
          <Section title="所在地・アクセス" label="ACCESS" major>
            <KeyValueList
              items={[
                {
                  k: '所在地',
                  v: (
                    <>
                      {v.address}
                      <button type="button" style={{display:'block',minHeight:44,textDecoration:'underline'}} onClick={()=>openExternal('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(v.address))}>住所を地図で検索</button>
                    </>
                  ),
                },
                { k: 'アクセス', v: v.access },
                {
                  k: '収容人数',
                  v: v.capacity ? (
                    <>
                      約<span className="num">{v.capacity}</span>人
                    </>
                  ) : (
                    '不明'
                  ),
                },
              ]}
            />
            <p className={s.desc}>{v.description}</p>
            <p className={s.small}>公演の予定は、会場の公式サイトでご確認ください。</p>
          </Section>
          <Section title="公式リンク">
            <OfficialLinks links={v.links} onOpen={(l) => openLink(l, v.name)} />
          </Section>
          <Section title="あなたの記録" label="MY LOG" major>
            {records.length === 0 ? (
              <p className={s.small}>この会場の参戦記録はまだありません。</p>
            ) : (
              <List label="この会場の参戦記録">
                {records.map((r) => (
                  <ListRow key={r.id} to={`/activity/records/${r.id}`} overline={<span className="num">{formatDateDot(r.date)}</span>} title={r.title} />
                ))}
              </List>
            )}
          </Section>
        </Screen>
      )}
    </DetailGate>
  );
}

import {openExternal} from '../../lib/platform';
