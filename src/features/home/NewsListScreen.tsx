import { useState } from 'react';
import { ChipGroup, List, ListRow, Loading, Screen } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import type { NewsCategory } from '../../domain/types';
import s from './Article.module.css';

const CATS: (NewsCategory | 'all')[] = ['all', 'イベント', 'リリース', 'メンバー', 'お知らせ', '編集部'];

export function NewsListScreen() {
  const [cat, setCat] = useState<NewsCategory | 'all'>('all');
  const { data, loading } = useQuery((r) => r.content.listNews(), []);
  const list = (data ?? []).filter((n) => cat === 'all' || n.category === cat);
  return (
    <Screen title="ニュース" back toolbar={<ChipGroup label="ニュースの分類" value={cat} onChange={setCat} options={CATS.map((c) => ({ value: c, label: c === 'all' ? 'すべて' : c }))} />}>
      <div className={s.pad}>
        {loading && !data ? (
          <Loading />
        ) : (
          <List label="ニュース">
            {list.map((n) => (
              <ListRow key={n.id} to={`/news/${n.id}`} overline={`${n.category}・${formatDateDot(n.publishedAt.slice(0, 10))}`} title={n.title} meta={n.lead} wrap />
            ))}
          </List>
        )}
        <p className={s.note}>ニュースは編集部が書いた仮の記事です。外部サイトから自動で集めた情報ではありません。</p>
      </div>
    </Screen>
  );
}
