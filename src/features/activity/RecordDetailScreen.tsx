import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  Button,
  ButtonRow,
  ChekiFrame,
  chekiSrc,
  HeaderButton,
  KeyValueList,
  LinkButton,
  Loading,
  NotFound,
  Screen,
  Section,
  Sheet,
  Stat,
  StatGrid,
  Swatch,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import { recordTotalYen } from '../../domain/aggregate';
import s from './activity.module.css';

/** 参戦記録の詳細：費用の内訳・出演・その日のチェキ・メモ */
export function RecordDetailScreen() {
  const { recordId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const dir = useDirectoryIndex();
  const [confirm, setConfirm] = useState(false);
  const { data, loading } = useQuery(
    async (r) => {
      const [record, chekis] = await Promise.all([r.activity.getRecord(recordId), r.cheki.list({ recordId })]);
      return { record, chekis };
    },
    [recordId],
  );
  const remove = useMutation((r, id: string) => r.activity.removeRecord(id));

  if (loading && !data)
    return (
      <Screen title="参戦記録" back>
        <Loading />
      </Screen>
    );
  const record = data?.record;
  if (!record)
    return (
      <Screen title="参戦記録" back>
        <NotFound what="参戦記録" />
      </Screen>
    );

  const venue = dir.venue(record.venueId);
  const total = recordTotalYen(record);
  const members = record.memberIds.map((id) => dir.member(id)).filter((m) => !!m);
  const groups = record.groupIds.map((id) => dir.group(id)).filter((g) => !!g);

  return (
    <Screen title="参戦記録" back actions={<HeaderButton icon="edit" label="記録を直す" to={`/activity/records/${record.id}/edit`} />}>
      <div className={s.hero}>
        <p className={`${s.heroDate} num`}>{formatDateDot(record.date)}</p>
        <h2 className={s.heroTitle}>{record.title}</h2>
        <p className={s.heroVenue}>{venue ? <Link to={`/directory/venues/${venue.id}`}>{venue.name}</Link> : (record.venueName ?? '会場の記録なし')}</p>
      </div>

      <div className={s.pad}>
        <StatGrid cols={2}>
          <Stat label="この日の支出" value={yen(total)} accent />
          <Stat
            label="チェキ"
            value={record.chekiCount}
            unit="枚"
            sub={record.chekiCount ? `1枚あたり ${yen(record.chekiYen / record.chekiCount)}` : undefined}
          />
        </StatGrid>
      </div>

      <Section title="内訳" label="COST">
        <KeyValueList
          items={[
            { k: 'チケット', v: <span className="num">{yen(record.ticketYen)}</span> },
            { k: 'チェキ', v: <span className="num">{yen(record.chekiYen)}</span> },
            { k: '物販', v: <span className="num">{yen(record.goodsYen)}</span> },
            { k: '交通', v: <span className="num">{yen(record.transportYen)}</span> },
            { k: 'その他', v: <span className="num">{yen(record.otherYen)}</span> },
          ]}
        />
      </Section>

      <Section title="出演・推したメンバー" label="LINEUP">
        <KeyValueList
          items={[
            {
              k: '出演',
              v: groups.length ? (
                <span className={s.inlineLinks}>
                  {groups.map((g) => (
                    <Link key={g.id} to={`/directory/groups/${g.id}`}>
                      {g.name}
                    </Link>
                  ))}
                </span>
              ) : (
                '—'
              ),
            },
            {
              k: '推しメン',
              v: members.length ? (
                <span className={s.inlineLinks}>
                  {members.map((m) => (
                    <Link key={m.id} to={`/directory/members/${m.id}`}>
                      <Swatch color={m.color.hex} />
                      {m.name}
                    </Link>
                  ))}
                </span>
              ) : (
                '—'
              ),
            },
          ]}
        />
      </Section>

      <Section title="この日のチェキ" label="CHEKI" more={data.chekis.length ? { to: '/cheki', text: 'アルバムへ' } : undefined}>
        {data.chekis.length ? (
          <div className={s.chekiGrid}>
            {data.chekis.map((c) => (
              <Link
                key={c.id}
                to={`/cheki/${c.id}`}
                aria-label={`チェキ：${c.memberIds
                  .map((id) => dir.member(id)?.name)
                  .filter(Boolean)
                  .join('・')}`}
              >
                <ChekiFrame size="sm" src={chekiSrc(c, dir.colorOf)} alt="" />
              </Link>
            ))}
          </div>
        ) : (
          <p className={s.empty}>アルバムに登録したチェキはありません。</p>
        )}
        <div style={{ marginTop: 'var(--sp-3)' }}>
          <LinkButton to="/cheki/new" variant="secondary" icon="plus" size="sm">
            チェキを追加
          </LinkButton>
        </div>
      </Section>

      <Section title="メモ" label="MEMO">
        {record.memo ? <p className={s.memo}>{record.memo}</p> : <p className={s.empty}>メモはありません。</p>}
      </Section>

      <div className={s.actionsBottom}>
        <ButtonRow stack>
          <LinkButton to={`/activity/records/${record.id}/edit`} variant="secondary" icon="edit" block>
            記録を直す
          </LinkButton>
          <Button variant="danger" icon="trash" block onClick={() => setConfirm(true)}>
            この記録を削除
          </Button>
        </ButtonRow>
      </div>

      <Sheet open={confirm} title="記録を削除しますか" onClose={() => setConfirm(false)}>
        <p className={s.memo}>「{record.title}」の記録を削除します。チェキはアルバムに残り、この記録とのつながりだけが外れます。</p>
        <div style={{ marginTop: 'var(--sp-4)' }}>
          <ButtonRow>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              やめる
            </Button>
            <Button
              variant="danger"
              disabled={remove.pending}
              onClick={async () => {
                await remove.run(record.id);
                toast('記録を削除しました');
                navigate('/activity', { replace: true });
              }}
            >
              削除する
            </Button>
          </ButtonRow>
        </div>
      </Sheet>
    </Screen>
  );
}
