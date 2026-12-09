import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  Badge,
  Button,
  ButtonRow,
  ChipGroup,
  HeaderButton,
  KeyValueList,
  LinkButton,
  List,
  ListRow,
  Loading,
  Monogram,
  NotFound,
  Screen,
  Section,
  Sheet,
  chekiSrc,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { filterCss } from './imageTools';
import { kindLabel } from './labels';
import { ChekiView } from './parts';
import s from './cheki.module.css';

/** チェキの詳細 */
export function ChekiDetailScreen() {
  const { chekiId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const created = (location.state as { created?: boolean } | null)?.created;
  const toast = useToast();
  const idx = useDirectoryIndex();
  const { data: c, loading } = useQuery((r) => r.cheki.get(chekiId), [chekiId]);
  const { data: record } = useQuery((r) => (c?.recordId ? r.activity.getRecord(c.recordId) : Promise.resolve(undefined)), [c?.recordId]);
  const remove = useMutation((r, id: string) => r.cheki.remove(id));
  const [view, setView] = useState<'frame' | 'plain'>('frame');
  const [confirm, setConfirm] = useState(false);
  // 別のチェキに移ったら表示を「枠つき」に戻す
  useEffect(() => setView('frame'), [chekiId]);

  if (!c) {
    return (
      <Screen title="チェキ" back>
        {loading ? <Loading /> : <NotFound what="チェキ" />}
      </Screen>
    );
  }

  const members = c.memberIds.map((id) => idx.member(id)).filter((m) => !!m);
  const venue = idx.venue(c.venueId);
  const names = members.map((m) => m.name).join('・') || 'メンバー未設定';
  const e = c.edit;

  return (
    <Screen title="チェキ" back={created ? '/cheki' : true} actions={<HeaderButton icon="share" label="共有する" to={`/cheki/${c.id}/share`} />}>
      <div className={s.hero}>
        {view === 'frame' ? (
          <ChekiView cheki={c} colorOf={idx.colorOf} size="lg" alt={`${names}とのチェキ`} />
        ) : (
          <img className={s.plain} src={chekiSrc(c, idx.colorOf)} alt={`${names}とのチェキ（画像だけ）`} style={{ transform: e?.rotation ? `rotate(${e.rotation}deg)` : undefined, filter: e ? filterCss(e) : undefined }} />
        )}
      </div>
      <div className={s.viewSwitch}>
        <ChipGroup
          label="表示"
          value={view}
          onChange={setView}
          wrap
          options={[
            { value: 'frame', label: '枠つき' },
            { value: 'plain', label: '画像だけ' },
          ]}
        />
      </div>
      <h2 className={s.title}>{c.eventName || 'イベント名なし'}</h2>
      <p className={s.dateLine}>
        <span className="num">{formatDateDot(c.takenOn)}</span>・{kindLabel(c.kind)}
        {c.image.startsWith('placeholder:') && (
          <>
            {' '}
            <Badge tone="muted">見本の絵</Badge>
          </>
        )}
      </p>

      <Section title="写っているメンバー" label="MEMBERS">
        {members.length ? (
          <List>
            {members.map((m) => (
              <ListRow
                key={m.id}
                leading={<Monogram name={m.name} color={m.color.hex} size="sm" />}
                title={m.name}
                meta={idx.group(m.groupId)?.name}
                to={`/directory/members/${m.id}`}
              />
            ))}
          </List>
        ) : (
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--c-text-3)' }}>メンバーが登録されていません。「情報を直す」から選べます。</p>
        )}
      </Section>

      <Section title="情報" label="DETAILS">
        <KeyValueList
          items={[
            { k: '撮った日', v: <span className="num">{formatDateDot(c.takenOn)}</span> },
            { k: 'イベント', v: c.eventName || '—' },
            { k: '会場', v: venue ? <Link to={`/directory/venues/${venue.id}`} style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>{venue.name}</Link> : '—' },
            { k: '種類', v: kindLabel(c.kind) },
            { k: '金額', v: c.priceYen ? <span className="num">{yen(c.priceYen)}</span> : '—' },
            {
              k: 'タグ',
              v: c.tags.length ? (
                <span className={s.tags}>
                  {c.tags.map((t) => (
                    <Badge key={t} tone="muted">
                      #{t}
                    </Badge>
                  ))}
                </span>
              ) : (
                '—'
              ),
            },
            { k: 'メモ', v: c.memo || '—' },
          ]}
        />
      </Section>

      <Section title="参戦記録" label="RECORD">
        {record ? (
          <List>
            <ListRow overline={<span className="num">{formatDateDot(record.date)}</span>} title={record.title} meta={idx.venue(record.venueId)?.name ?? record.venueName} to={`/activity/records/${record.id}`} />
          </List>
        ) : (
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--c-text-3)' }}>参戦記録とつながっていません。</p>
        )}
      </Section>

      <div className={s.actions}>
        <ButtonRow>
          <LinkButton to={`/cheki/${c.id}/edit`} variant="secondary" icon="edit">
            情報を直す
          </LinkButton>
          <LinkButton to={`/cheki/${c.id}/share`} icon="share">
            共有する
          </LinkButton>
        </ButtonRow>
      </div>
      <div className={s.danger}>
        <Button variant="danger" icon="trash" block onClick={() => setConfirm(true)}>
          このチェキを削除
        </Button>
      </div>

      <Sheet open={confirm} title="チェキを削除しますか" onClose={() => setConfirm(false)}>
        <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--c-text-2)', marginBottom: 'var(--sp-4)' }}>画像と情報が消えます。元に戻せません。参戦記録は消えません。</p>
        <ButtonRow>
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            やめる
          </Button>
          <Button
            variant="danger"
            disabled={remove.pending}
            onClick={async () => {
              await remove.run(c.id);
              setConfirm(false);
              toast('チェキを削除しました');
              navigate('/cheki', { replace: true });
            }}
          >
            削除する
          </Button>
        </ButtonRow>
      </Sheet>
    </Screen>
  );
}
