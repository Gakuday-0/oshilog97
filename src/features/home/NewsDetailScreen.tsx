import { useParams } from 'react-router';
import { Badge, List, ListRow, Monogram, GroupMark, NotFound, QueryView, Screen, Section, useToast, HeaderButton, Phrase } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import type { NewsItem } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { shareContent } from '../../lib/platform';
import s from './Article.module.css';

export function NewsDetailScreen() {
  const { newsId = '' } = useParams();
  // 見つからない（undefined）と、読み込み中を分けるため { news } で包む
  const q = useQuery(async (r) => ({ news: await r.content.getNews(newsId) }), [newsId], ['content']);
  const toast = useToast();
  const news = q.data?.news;

  const share = async () => {
    if (!news) return;
    const r = await shareContent({ title: news.title, text: `${news.title}（推しLOG97）` });
    if (r === 'copied') toast('記事の見出しをコピーしました');
    if (r === 'unsupported') toast('この端末では共有できません');
  };

  return (
    <Screen title="ニュース" back actions={news ? <HeaderButton icon="share" label="共有" onClick={share} /> : undefined}>
      <QueryView state={q} what="ニュース" isEmpty={(d) => !d.news} empty={<NotFound what="ニュース" />}>
        {(d) => <NewsArticle news={d.news!} />}
      </QueryView>
    </Screen>
  );
}

function NewsArticle({ news }: { news: NewsItem }) {
  const dir = useDirectoryIndex();
  return (
    <>
      <article className={s.article}>
        <p className={s.kicker}>
          <Badge tone="solid">{news.category}</Badge>
          <time className="num" dateTime={news.publishedAt}>
            {formatDateDot(news.publishedAt.slice(0, 10))} {news.publishedAt.slice(11, 16)}
          </time>
        </p>
        <h2 className={s.title}>
          <Phrase>{news.title}</Phrase>
        </h2>
        <p className={s.lead}>{news.lead}</p>
        <div className={s.body}>
          {news.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <p className={s.byline}>文：{news.source}</p>
      </article>

      {(news.groupIds.length > 0 || news.memberIds.length > 0) && (
        <Section title="この記事に出てくる人">
          <List label="関連するグループとメンバー">
            {news.memberIds.map((id) => {
              const m = dir.member(id);
              return m ? (
                <ListRow key={id} to={`/directory/members/${id}`} leading={<Monogram name={m.name} color={m.color.hex} size="sm" />} title={m.name} meta={dir.group(m.groupId)?.name} />
              ) : null;
            })}
            {news.groupIds.map((id) => {
              const g = dir.group(id);
              return g ? <ListRow key={id} to={`/directory/groups/${id}`} leading={<GroupMark name={g.name} size="sm" />} title={g.name} meta="グループ" /> : null;
            })}
          </List>
        </Section>
      )}
    </>
  );
}
