import { useState } from 'react';
import { ChipGroup, EmptyState, List, ListRow, QueryView, Screen } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { useRegion } from '../../app/region';
import { formatDateDot } from '../../domain/date';
import type { NewsCategory } from '../../domain/types';
import s from './Article.module.css';

const CATS: (NewsCategory | 'all')[] = ['all', 'イベント', 'リリース', 'メンバー', 'お知らせ', '編集部'];

export function NewsListScreen() {
  const [cat, setCat] = useState<NewsCategory | 'all'>('all');
  const { region } = useRegion();
  const q = useQuery((r) => r.content.listNews({ regionId: region.id }), [region.id], ['content']);
  return (
    <Screen title="ニュース" back toolbar={<ChipGroup label="ニュースの分類" value={cat} onChange={setCat} options={CATS.map((c) => ({ value: c, label: c === 'all' ? 'すべて' : c }))} />}>
      <div className={s.pad}>
        <QueryView
          state={q}
          what="ニュース"
          isEmpty={(list) => !list.some((n) => cat === 'all' || n.category === cat)}
          empty={<EmptyState title={cat === 'all' ? 'ニュースはまだありません' : `「${cat}」のニュースはまだありません`} />}
        >
          {(list) => (
            <List label="ニュース">
              {list
                .filter((n) => cat === 'all' || n.category === cat)
                .map((n) => (
                  <ListRow key={n.id} to={`/news/${n.id}`} overline={`${n.category}・${formatDateDot(n.publishedAt.slice(0, 10))}`} title={n.title} meta={n.lead} wrap />
                ))}
            </List>
          )}
        </QueryView>
        <p className={s.note}>ニュースは編集部が書いた仮の記事です。ほかのサイトから自動で集めた情報ではありません。</p>
      </div>
    </Screen>
  );
}
