import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  placeholderSrc,Badge,
  Button,
  ButtonRow,
  ChipGroup,
  HeaderButton,
  Icon,
  KeyValueList,
  LinkButton,
  List,
  ListRow,
  Monogram,
  NotFound,
  QueryView,
  Screen,
  Section,
  Sheet,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import { chekiIncludedYen } from '../../domain/aggregate';
import type { Cheki } from '../../domain/types';
import { useChekiImage } from '../../hooks/useChekiImage';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import {useRepos} from '../../data/RepositoryProvider';
import {DEFAULT_EDIT,hasDraft,setDraft,markFlowDone,type ChekiCarry} from './draftStore';
import { filterCss } from './imageTools';
import { kindLabel } from './labels';
import { COUNT_LABEL, ChekiView } from './parts';
import s from './cheki.module.css';
import { userMessage } from '../../data/errors';
import { chekiMemberGroup, nameOn } from '../../domain/member';

/** チェキの詳細 */
export function ChekiDetailScreen() {
  const { chekiId = '' } = useParams();
  const location = useLocation();
  const created = !!(location.state as { created?: boolean } | null)?.created;
  const q = useQuery(async (r) => (await r.cheki.get(chekiId)) ?? null, [chekiId], ['cheki']);
  const [menu, setMenu] = useState(false);
  const c = q.data ?? undefined;

  return (
    <Screen title="チェキ" back={created ? '/cheki' : true} actions={c ? <HeaderButton icon="more" label="このチェキの操作（編集・共有・削除）" onClick={() => setMenu(true)} /> : undefined}>
      <QueryView state={q} what="チェキ">
        {(data) => (data ? <DetailBody c={data} created={created} menu={menu} onCloseMenu={() => setMenu(false)} /> : <NotFound what="チェキ" />)}
      </QueryView>
    </Screen>
  );
}

function DetailBody({ c, created, menu, onCloseMenu }: { c: Cheki; created: boolean; menu: boolean; onCloseMenu: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const idx = useDirectoryIndex();
  const { data: record } = useQuery((r) => (c.recordId ? r.activity.getRecord(c.recordId) : Promise.resolve(undefined)), [c.recordId], ['activity']);
  const remove = useMutation((r, id: string) => r.cheki.remove(id), ['cheki', 'activity']);
  const [view, setView] = useState<'frame' | 'plain'>('frame');
  const [confirm, setConfirm] = useState(false);
  const repos=useRepos();
  async function reedit(){
    if(hasDraft()){toast('先に追加途中のチェキを保存してください');return}
    try{
      const image=c.originalKey && !c.originalKey.startsWith('placeholder:') ? await repos.cheki.imageUrl(c.originalKey) : c.originalKey ? placeholderSrc({...c,imageKey:c.originalKey},idx.colorOf) : full;
      if(!image || !await setDraft({image,source:'library',edit:c.recipe??DEFAULT_EDIT,replacing:{id:c.id,version:c.updatedAt??c.createdAt}})) throw Error();
      markFlowDone(false);
      navigate('/cheki/new/edit');
    }catch{toast('編集用の画像を用意できませんでした')}
  }
  const full = useChekiImage(c, idx.colorOf, 'full');
  // 別のチェキに移ったら表示を「枠つき」に戻す
  useEffect(() => setView('frame'), [c.id]);

  const members = c.memberIds.map((id) => idx.member(id)).filter((m) => !!m);
  const venue = idx.venue(c.venueId);
  // 撮った日の活動名・所属（改名・移籍のあとでも当時の名前で出し、いまの名前を添える）
  const thenName = (m: (typeof members)[number]) => nameOn(m, c.takenOn);
  const thenGroup = (m: (typeof members)[number]) => idx.group(chekiMemberGroup(m, c))?.name;
  const names = members.map(thenName).join('・') || 'メンバー未設定';
  const e = c.edit;

  // 続けて追加：このチェキの日付・会場・メンバー・参戦記録・イベント名を引き継ぐ
  const addNext = () => {
    const carry: ChekiCarry = { takenOn: c.takenOn, venueId: c.venueId ?? '', memberIds: [...c.memberIds], recordId: c.recordId ?? '', eventName: c.eventName };
    navigate('/cheki/new', { state: { carry } });
  };
  const go = (to: string) => {
    onCloseMenu();
    navigate(to);
  };
  const doRemove = async () => {
    try {
      await remove.run(c.id);
      setConfirm(false);
      toast('チェキを削除しました');
      navigate('/cheki', { replace: true });
    } catch (e) {
      toast(userMessage(e, '削除できませんでした。もう一度お試しください。'));
    }
  };

  return (
    <>
      {created && (
        <div className={s.createdBar} role="status">
          <p className={s.createdText}>
            <Icon name="check" size={18} />
            チェキを登録しました
          </p>
          <Button variant="secondary" icon="plus" onClick={addNext}>
            続けて追加する
          </Button>
        </div>
      )}
      <div className={s.hero}>
        {view === 'frame' ? (
          <div className={s.heroFrame}>
            <ChekiView cheki={c} colorOf={idx.colorOf} size="lg" alt={`${names}とのチェキ`} />
          </div>
        ) : full ? (
          <img className={s.plain} src={full} alt={`${names}とのチェキ（画像だけ）`} style={{ transform: e?.rotation ? `rotate(${e.rotation}deg)` : undefined, filter: e ? filterCss(e) : undefined }} />
        ) : (
          <p className={s.status} role="status">
            画像を読み込み中…
          </p>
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
        {c.imageKey.startsWith('placeholder:') && (
          <>
            {' '}
            <Badge tone="muted">見本の絵</Badge>
          </>
        )}
      </p>

      <Section title="写っているメンバー">
        {members.length ? (
          <List>
            {members.map((m) => (
              <ListRow
                key={m.id}
                leading={<Monogram name={m.name} color={m.color.hex} size="sm" />}
                title={thenName(m)}
                meta={[thenGroup(m) ?? '撮った日の所属はわかりません', thenName(m) !== m.name ? `いまは「${m.name}」` : ''].filter(Boolean).join('・')}
                to={`/directory/members/${m.id}`}
              />
            ))}
          </List>
        ) : (
          <p className={s.muted}>メンバーが登録されていません。「編集する」から選べます。</p>
        )}
      </Section>

      <Section title="情報">
        <KeyValueList
          items={[
            { k: '撮った日', v: <span className="num">{formatDateDot(c.takenOn)}</span> },
            { k: 'イベント', v: c.eventName || '—' },
            { k: '会場', v: venue ? <Link to={`/directory/venues/${venue.id}`} className={s.inlineLink}>{venue.name}</Link> : '—' },
            { k: '種類', v: kindLabel(c.kind) },
            {
              k: '金額',
              v: c.priceYen ? (
                <span>
                  <span className="num">{yen(c.priceYen)}</span>
                  <small className={s.kvNote}>{priceNote(c)}</small>
                </span>
              ) : (
                '—'
              ),
            },
            {
              k: 'タグ',
              v: c.tags.length ? (
                <span className={s.tags}>
                  {c.tags.map((t) => (
                    <Link key={t} to={`/cheki?tag=${encodeURIComponent(t)}`} className={s.tagLink} aria-label={`タグ「${t}」のチェキを見る`}>
                      #{t}
                    </Link>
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

      <Section title="参戦記録">
        {record ? (
          <List>
            <ListRow
              overline={<span className="num">{formatDateDot(record.date)}</span>}
              title={record.title}
              meta={[idx.venue(record.venueId)?.name ?? record.venueName, `${COUNT_LABEL.taken} ${record.chekiCount}枚`].filter(Boolean).join('・')}
              to={`/activity/records/${record.id}`}
            />
          </List>
        ) : (
          <p className={s.muted}>参戦記録とつながっていません。</p>
        )}
      </Section>

      <div className={s.actions}>
        <ButtonRow stack>
          <LinkButton to={`/cheki/${c.id}/edit`} variant="secondary" icon="edit">
            編集する
          </LinkButton>
          <Button variant="secondary" onClick={reedit}>画像を編集</Button>
          <LinkButton to={`/cheki/${c.id}/share`} icon="share">
            共有する
          </LinkButton>
        </ButtonRow>
      </div>
      <div className={s.danger}>
        <Button variant="danger" icon="trash" block onClick={() => setConfirm(true)}>
          このチェキを削除する
        </Button>
      </div>

      <Sheet open={menu} title="このチェキの操作" onClose={onCloseMenu}>
        <ul className={s.menu}>
          <li>
            <button type="button" className={s.menuItem} onClick={() => go(`/cheki/${c.id}/edit`)}>
              <Icon name="edit" />
              編集する
            </button>
          </li>
          <li>
            <button type="button" className={s.menuItem} onClick={() => go(`/cheki/${c.id}/share`)}>
              <Icon name="share" />
              共有する
            </button>
          </li>
          <li>
            <button
              type="button"
              className={s.menuItem}
              data-danger=""
              onClick={() => {
                onCloseMenu();
                setConfirm(true);
              }}
            >
              <Icon name="trash" />
              削除する
            </button>
          </li>
        </ul>
      </Sheet>

      <Sheet open={confirm} title="チェキを削除しますか" onClose={() => setConfirm(false)}>
        <p className={s.sheetText}>画像と情報が消えます。元に戻せません。参戦記録は消えません。</p>
        <ButtonRow>
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            やめる
          </Button>
          <Button variant="danger" disabled={remove.pending} onClick={doRemove}>
            削除する
          </Button>
        </ButtonRow>
      </Sheet>
    </>
  );
}

/** 金額をどう数えているか（チェキ1枚ごとに、記録のチェキ代に入れた額を覚えている） */
function priceNote(c: Cheki): string {
  if (!c.recordId) return '支出（チェキ）として集計に入ります';
  const inside = chekiIncludedYen(c);
  const price = c.priceYen ?? 0;
  if (inside >= price) return '参戦記録のチェキ代に含まれます';
  if (inside === 0) return '参戦記録のチェキ代とは別に、支出（チェキ）として集計に入ります';
  return `${yen(inside)} は参戦記録のチェキ代に含まれ、残りの ${yen(price - inside)} は別に集計に入ります`;
}
