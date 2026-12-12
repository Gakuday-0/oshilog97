import { Link } from 'react-router';
import { EmptyState, QueryView, Screen } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { useRegion } from '../../app/region';
import { formatDateDot } from '../../domain/date';
import { useTheme } from '../../design/ThemeProvider';
import { coverArt } from '../../lib/placeholderArt';
import s from './Article.module.css';

export function FeatureListScreen() {
  const theme = useTheme();
  const { region } = useRegion();
  const q = useQuery((r) => r.content.listFeatures({ regionId: region.id }), [region.id], ['content']);
  return (
    <Screen title="特集" back>
      <QueryView state={q} what="特集" isEmpty={(list) => list.length === 0} empty={<EmptyState title="特集はまだありません" />}>
        {(list) => (
          <ul className={s.featureList}>
            {list.map((f) => (
              <li key={f.id}>
                <Link to={`/features/${f.id}`} className={s.featureItem}>
                  <img src={coverArt(f.id, theme.accent.fill[theme.base], theme.base === 'dark')} alt="" />
                  <span className={s.kicker}>
                    {f.kicker}
                    <span className="num">{formatDateDot(f.publishedAt.slice(0, 10), false)}</span>
                  </span>
                  <span className={s.featureTitle}>{f.title}</span>
                  <span className={s.featureSub}>{f.subtitle}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </Screen>
  );
}
