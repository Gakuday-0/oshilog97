import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  Button,
  ButtonRow,
  ChekiFrame,
  ErrorState,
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
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useChekiImage } from '../../hooks/useChekiImage';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import { memberChekiCounts, recordChekiTaken, recordTotalYen, unassignedChekiCount } from '../../domain/aggregate';
import type { Cheki, ID } from '../../domain/types';
import s from './activity.module.css';

/** 参戦記録の詳細：費用の内訳・出演・その日のチェキ・メモ */
export function RecordDetailScreen() {
  const { recordId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const dir = useDirectoryIndex();
  const [confirm, setConfirm] = useState(false);
  const closeConfirm = useCallback(() => setConfirm(false), []);
  const state = useQuery(
    async (r) => {
      const [record, chekis] = await Promise.all([r.activity.getRecord(recordId), r.cheki.list({ recordId })]);
      if (record) {
        try {
          dir.prime(
            await r.directory.getMany({
              groupIds: record.groupIds,
              memberIds: [...record.memberIds, ...record.chekiShots.flatMap((e) => e.memberIds), ...chekis.flatMap((c) => c.memberIds)],
              venueIds: record.venueId ? [record.venueId] : [],
            }),
          );
        } catch {
          /* 名前は表示のときに引き直す */
        }
      }
      return { record, chekis };
    },
    [recordId],
    ['activity', 'cheki'],
  );
  // 記録を消すと、つないでいたチェキのつながりも外れる
  const remove = useMutation((r, id: string) => r.activity.removeRecord(id), ['activity', 'cheki']);

  if (!state.data)
    return (
      <Screen title="参戦記録" back>
        {state.error ? <ErrorState what="参戦記録" error={state.error} onRetry={state.reload} /> : <Loading />}
      </Screen>
    );
  const { record, chekis } = state.data;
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
  const taken = recordChekiTaken(record, chekis.length);
  const unassigned = unassignedChekiCount(record, chekis.length);
  // メンバーごとの延べ枚数（2人で写った1枚は、それぞれに1枚）と、複数人で写ったものの行
  const byMember = [...memberChekiCounts(record)].map(([memberId, count]) => ({ memberId, count }));
  const together = record.chekiShots.filter((x) => x.memberIds.length >= 2 && x.count > 0);
  // メンバー未設定のうち、アルバムのチェキでメンバーがわかる枚数（内訳に入っていない顔ぶれの分）
  const albumKnown = albumKnownCount(record.chekiShots, chekis, unassigned);

  return (
    <Screen title="参戦記録" back actions={<HeaderButton icon="edit" label="編集する" to={`/activity/records/${record.id}/edit`} />}>
      <div className={s.hero}>
        <p className={`${s.heroDate} num`}>{formatDateDot(record.date)}</p>
        <h2 className={s.heroTitle}>{record.title}</h2>
        <p className={s.heroVenue}>{venue ? <Link to={`/directory/venues/${venue.id}`}>{venue.name}</Link> : (record.venueName ?? '会場の記録なし')}</p>
      </div>

      <div className={s.pad}>
        <StatGrid cols={2}>
          <Stat label="この日の支出" value={yen(total)} accent />
          <Stat label="撮影したチェキ" value={taken} unit="枚" sub={`アルバム登録 ${chekis.length}枚`} />
        </StatGrid>
      </div>

      <Section major title="内訳" label="COST">
        <KeyValueList
          items={[
            { k: 'チケット', v: <span className="num">{yen(record.ticketYen)}</span> },
            {
              k: 'チェキ',
              v: (
                <span className="num">
                  {yen(record.chekiYen)}
                  {taken > 0 && record.chekiYen > 0 && <small className={s.kvSub}>（1枚あたり {yen(record.chekiYen / taken)}）</small>}
                </span>
              ),
            },
            { k: '物販', v: <span className="num">{yen(record.goodsYen)}</span> },
            { k: '交通', v: <span className="num">{yen(record.transportYen)}</span> },
            { k: 'その他', v: <span className="num">{yen(record.otherYen)}</span> },
          ]}
        />
      </Section>

      <Section major title="出演・推したメンバー" label="LINEUP">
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

      <Section
        major
        title="この日のチェキ"
        label="CHEKI"
        note="撮影した枚数は、記録に入れた枚数とアルバムでつないだ枚数の多いほう。メンバーごとの枚数は、2人で写った1枚をそれぞれに数えます（合計は撮影した枚数より多くなることがあります）。チェキ代は「内訳」の金額だけを数えます。"
        more={chekis.length ? { to: '/cheki', text: 'チェキのアルバム' } : undefined}
      >
        {taken > 0 && (
          <ul className={s.countList} aria-label="メンバーごとの枚数">
            {byMember.map((e) => {
              const m = dir.member(e.memberId);
              return (
                <li key={e.memberId} className={s.countRow}>
                  <span className={s.countName}>
                    {m && <Swatch color={m.color.hex} />}
                    {m ? <Link to={`/directory/members/${m.id}`}>{m.name}</Link> : <span>メンバー</span>}
                  </span>
                  <span className={`${s.rankValue} num`}>
                    {e.count}
                    <small>枚</small>
                  </span>
                </li>
              );
            })}
            {together.map((x) => (
              <li key={x.memberIds.join('+')} className={s.countRow}>
                <span className={s.countName}>
                  <span>{x.memberIds.map((id) => dir.member(id)?.name.trim().split(/\s+/).pop() ?? 'メンバー').join('＋')}（いっしょに）</span>
                </span>
                <span className={`${s.rankValue} num`}>
                  {x.count}
                  <small>枚</small>
                </span>
              </li>
            ))}
            {unassigned > 0 && (
              <li className={s.countRow}>
                <span className={s.countName}>
                  <span>メンバー未設定</span>
                </span>
                <span className={`${s.rankValue} num`}>
                  {unassigned}
                  <small>枚</small>
                </span>
              </li>
            )}
          </ul>
        )}
        {albumKnown > 0 && (
          <p className={s.countNote}>
            メンバー未設定のうち <b className="num">{albumKnown}</b>枚は、アルバムのチェキでメンバーがわかります。
            <Link to={`/activity/records/${record.id}/edit`}>編集</Link>の「アルバムのチェキから内訳を入れる」で入れられます。
          </p>
        )}
        {record.legacyChekiByMember && record.legacyChekiByMember.length > 0 && (
          <p className={s.countNote}>
            前の版で入れたメンバーごとの枚数：{record.legacyChekiByMember.map((x) => `${dir.member(x.memberId)?.name ?? 'メンバー'} ${x.count}枚`).join('・')}
            （合計が撮影した枚数より多く、いっしょに写った枚数がわからないため、内訳に移していません）
          </p>
        )}
        {chekis.length ? (
          <div className={s.chekiGrid}>
            {chekis.map((c) => (
              <ChekiThumb key={c.id} c={c} dir={dir} />
            ))}
          </div>
        ) : (
          <p className={s.empty}>アルバムに登録したチェキはありません。</p>
        )}
        <div className={s.chekiAdd}>
          <LinkButton to={`/cheki/new?recordId=${record.id}`} variant="secondary" icon="plus">
            この日のチェキをアルバムに追加
          </LinkButton>
        </div>
      </Section>

      <Section title="メモ">{record.memo ? <p className={s.memo}>{record.memo}</p> : <p className={s.empty}>メモはありません。</p>}</Section>

      <div className={s.actionsBottom}>
        <ButtonRow stack>
          <LinkButton to={`/activity/records/${record.id}/edit`} variant="secondary" icon="edit" block>
            編集する
          </LinkButton>
          <Button variant="danger" icon="trash" block onClick={() => setConfirm(true)}>
            この記録を削除
          </Button>
        </ButtonRow>
      </div>

      <Sheet open={confirm} title="記録を削除しますか" onClose={closeConfirm}>
        <p className={s.memo}>「{record.title}」の記録を削除します。チェキはアルバムに残り、この記録とのつながりだけが外れます。</p>
        <div className={s.sheetActions}>
          <ButtonRow>
            <Button variant="secondary" onClick={closeConfirm}>
              やめる
            </Button>
            <Button
              variant="danger"
              disabled={remove.pending}
              onClick={async () => {
                try {
                  await remove.run(record.id);
                  toast('記録を削除しました');
                  navigate('/activity', { replace: true });
                } catch (err) {
                  setConfirm(false);
                  toast(err instanceof Error ? err.message : '削除できませんでした');
                }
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

/** アルバムの1枚（画像の場所は窓口から引く） */
function ChekiThumb({ c, dir }: { c: Cheki; dir: DirectoryIndex }) {
  const src = useChekiImage(c, dir.colorOf, 'thumb');
  const names = c.memberIds
    .map((id) => dir.member(id)?.name)
    .filter(Boolean)
    .join('・');
  return (
    <Link to={`/cheki/${c.id}`} aria-label={`チェキ：${names || 'メンバー未設定'}`}>
      <ChekiFrame size="sm" src={src} alt="" />
    </Link>
  );
}

/** メンバー未設定のうち、アルバムのチェキでメンバーがわかる枚数（内訳に入っていない顔ぶれの分） */
function albumKnownCount(shots: { memberIds: ID[]; count: number }[], chekis: Cheki[], unassigned: number): number {
  const key = (ids: ID[]) => [...ids].sort().join('+');
  const inShots = new Map(shots.map((x) => [key(x.memberIds), x.count]));
  const inAlbum = new Map<string, number>();
  for (const c of chekis) if (c.memberIds.length) inAlbum.set(key(c.memberIds), (inAlbum.get(key(c.memberIds)) ?? 0) + 1);
  let n = 0;
  for (const [k, count] of inAlbum) n += Math.max(0, count - (inShots.get(k) ?? 0));
  return Math.min(n, unassigned);
}
