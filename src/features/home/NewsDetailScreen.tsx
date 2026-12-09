import { useParams } from 'react-router';
import { Badge, List, ListRow, Loading, Monogram, GroupMark, NotFound, Screen, Section, useToast, HeaderButton, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { shareContent } from '../../lib/platform';
import s from './Article.module.css';

export function NewsDetailScreen() {
  const { newsId = '' } = useParams();
  const dir = useDirectoryIndex();
  const toast = useToast();
  const { data: news, loading } = useQuery((r) => r.content.getNews(newsId), [newsId]);
  if (loading && !news) return <Screen title="ニュース" back><Loading /></Screen>;
  if (!news) return <Screen title="ニュース" back><NotFound what="ニュース" /></Screen>;

  const share = async () => {
    const r = await shareContent({ title: news.title, text: `${news.title}（推しLOG97）` });
    if (r === 'copied') toast('記事の見出しをコピーしました');
    if (r === 'unsupported') toast('この端末では共有できません');
  };

  return (
    <Screen title="ニュース" back actions={<HeaderButton icon="share" label="共有" onClick={share} />}>
      <article className={s.article}>
        <p className={s.kicker}>
          <Badge tone="solid">{news.category}</Badge>
          <time className="num" dateTime={news.publishedAt}>
            {formatDateDot(news.publishedAt.slice(0, 10))} {news.publishedAt.slice(11, 16)}
          </time>
        </p>
        <h2 className={s.title}><Phrase>{news.title}</Phrase></h2>
        <p className={s.lead}>{news.lead}</p>
        <div className={s.body}>
          {news.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <p className={s.byline}>文：{news.source}</p>
      </article>

      {(news.groupIds.length > 0 || news.memberIds.length > 0) && (
        <Section title="この記事に出てくる人" label="RELATED">
          <List label="関連するグループとメンバー">
            {news.memberIds.map((id) => {
              const m = dir.member(id);
              return m ? <ListRow key={id} to={`/directory/members/${id}`} leading={<Monogram name={m.name} color={m.color.hex} size="sm" />} title={m.name} meta={dir.group(m.groupId)?.name} /> : null;
            })}
            {news.groupIds.map((id) => {
              const g = dir.group(id);
              return g ? <ListRow key={id} to={`/directory/groups/${id}`} leading={<GroupMark name={g.name} size="sm" />} title={g.name} meta="グループ" /> : null;
            })}
          </List>
        </Section>
      )}
    </Screen>
  );
}
