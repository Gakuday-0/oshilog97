import { useParams } from 'react-router';
import { GroupMark, List, ListRow, Loading, NotFound, Screen, Section, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { useTheme } from '../../design/ThemeProvider';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { coverArt } from '../../lib/placeholderArt';
import s from './Article.module.css';

export function FeatureDetailScreen() {
  const { featureId = '' } = useParams();
  const theme = useTheme();
  const dir = useDirectoryIndex();
  const { data: f, loading } = useQuery((r) => r.content.getFeature(featureId), [featureId]);
  if (loading && !f) return <Screen title="特集" back><Loading /></Screen>;
  if (!f) return <Screen title="特集" back><NotFound what="特集" /></Screen>;
  return (
    <Screen title={f.kicker} back>
      <article className={s.article}>
        <img className={s.hero} src={coverArt(f.id, theme.accent.fill[theme.base], theme.base === 'dark')} alt="" />
        <p className={s.kicker}>
          {f.kicker}
          <time className="num" dateTime={f.publishedAt}>
            {formatDateDot(f.publishedAt.slice(0, 10))}
          </time>
        </p>
        <h2 className={s.title}><Phrase>{f.title}</Phrase></h2>
        <p className={s.lead}>{f.subtitle}</p>
        <ol className={s.chapters}>
          {f.sections.map((sec, i) => (
            <li key={i} className={s.chapter}>
              <h3 className={s.chapterHead}>
                <span className={`${s.chapterNo} num`}>{String(i + 1).padStart(2, '0')}</span>
                {sec.heading}
              </h3>
              <div className={s.body}>
                {sec.body.map((p, j) => (
                  <p key={j}>{p}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
        <p className={s.byline}>文：推しLOG97 編集部（仮）</p>
      </article>
      {f.groupIds.length > 0 && (
        <Section title="この特集のグループ" label="RELATED">
          <List label="関連するグループ">
            {f.groupIds.map((id) => {
              const g = dir.group(id);
              return g ? <ListRow key={id} to={`/directory/groups/${id}`} leading={<GroupMark name={g.name} size="sm" />} title={g.name} /> : null;
            })}
          </List>
        </Section>
      )}
    </Screen>
  );
}
