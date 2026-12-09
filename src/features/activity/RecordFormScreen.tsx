import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Button,
  ErrorState,
  Field,
  FormBody,
  FormGroup,
  Icon,
  Loading,
  MultiChips,
  Notice,
  NotFound,
  Screen,
  Stepper,
  SubmitBar,
  Swatch,
  TextArea,
  TextInput,
  YenInput,
  useLeaveGuard,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { NewRecord } from '../../data/repositories';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useDraft } from '../../hooks/useDraft';
import { DraftConflict } from '../shared/DraftConflict';
import { userMessage } from '../../data/errors';
import { useTabNav } from '../../app/TabNav';
import { todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import { isCurrentMemberOf } from '../../domain/member';
import type { ID, ISODate, Member } from '../../domain/types';
import { GroupPicker, OTHER_VENUE, VenuePicker } from './pickers';
import { addTogether, breakdownIds, dropFromShots, finalShots, followsTotal, removeTogether, setSolo, setTogetherCount, shotsTotal, soloCount, toggleTogetherMember, togetherRows, withMembers, withTotal } from './shots';
import { chekiIncludedYen, normalizeShots } from '../../domain/aggregate';
import s from './activity.module.css';

function emptyRecord(date: string): NewRecord {
  return {
    date,
    title: '',
    venueId: undefined,
    venueName: undefined,
    groupIds: [],
    memberIds: [],
    ticketYen: 0,
    chekiCount: 0,
    chekiShots: [],
    chekiYen: 0,
    goodsYen: 0,
    transportYen: 0,
    otherYen: 0,
    memo: '',
  };
}

/** 参戦記録の入力（新しく記録する・編集する） */
export function RecordFormScreen() {
  const { recordId } = useParams();
  const editing = !!recordId;
  const [params] = useSearchParams();
  // 「最初から入力する」で入力欄を作り直すための番号
  const [gen, setGen] = useState(0);
  const existing = useQuery((r) => (recordId ? r.activity.getRecord(recordId) : Promise.resolve(undefined)), [recordId], ['activity']);
  const title = editing ? '参戦記録を編集' : '参戦を記録';

  if (editing && !existing.data)
    return (
      <Screen title={title} back noTabBar>
        {existing.loading ? (
          <Loading />
        ) : existing.error ? (
          <ErrorState what="参戦記録" error={existing.error} onRetry={existing.reload} />
        ) : (
          <NotFound what="参戦記録" />
        )}
      </Screen>
    );

  const dateParam = params.get('date');
  let initial: NewRecord;
  if (existing.data) {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = existing.data;
    initial = rest;
  } else initial = emptyRecord(dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayISO());
  // 編集のもとにした版（ほかの画面で変わっていたら、黙って上書きしない）
  const base = existing.data ? (existing.data.updatedAt ?? existing.data.createdAt) : undefined;
  return <RecordForm key={`${recordId ?? 'new'}:${gen}`} recordId={recordId} title={title} initial={initial} base={base} onReset={() => setGen((n) => n + 1)} />;
}

/** その日にそのグループにいたか（過去の記録で、そのあと卒業した人も選べるように） */
function inGroupOn(m: Member, groupId: ID, date: ISODate): boolean {
  return m.affiliations.some((a) => a.groupId === groupId && (!a.from || a.from <= date) && (!a.to || date <= a.to));
}

function RecordForm({ recordId, title, initial, base, onReset }: { recordId?: string; title: string; initial: NewRecord; base?: string; onReset: () => void }) {
  const navigate = useNavigate();
  const tabNav = useTabNav();
  const toast = useToast();
  const dir = useDirectoryIndex();
  // 入力の途中で離れても、戻れば続きから（保存・破棄で消す）
  const draft = useDraft<NewRecord>(recordId ? `record:${recordId}` : 'record:new', initial, base);
  const v = draft.value ?? initial;
  const setV = draft.setValue;
  const initialJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = JSON.stringify(v) !== initialJson;
  const guard = useLeaveGuard(dirty, { onDiscard: draft.clear });
  // 元と同じに戻したら、覚えていた続きも消す
  const clearDraft = draft.clear;
  useEffect(() => {
    if (!dirty) clearDraft();
  }, [dirty, clearDraft]);

  const [errors, setErrors] = useState<{ date?: string; title?: string; cheki?: string }>({});
  const [tried, setTried] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [venueOpen, setVenueOpen] = useState(false);
  const closeGroup = useCallback(() => setGroupOpen(false), []);
  const closeVenue = useCallback(() => setVenueOpen(false), []);
  const save = useMutation(
    (r, input: NewRecord, ifUpdatedAt?: string) => (recordId ? r.activity.updateRecord(recordId, input, { ifUpdatedAt }) : r.activity.createRecord(input)),
    ['activity'],
  );

  const set = <K extends keyof NewRecord>(k: K, val: NewRecord[K]) => setV((x) => ({ ...x, [k]: val }));
  const total = v.ticketYen + v.chekiYen + v.goodsYen + v.transportYen + v.otherYen;

  /* ---- 出演したグループと、そのメンバー ---- */
  const groupKey = v.groupIds.join(',');
  const memberLists = useQuery(
    async (r) => {
      const ids = groupKey ? groupKey.split(',') : [];
      const lists = await Promise.all(ids.map((gid) => r.directory.listMembers({ groupId: gid, includeGraduated: true })));
      dir.prime({ members: lists.flat() });
      return Object.fromEntries(ids.map((gid, i) => [gid, lists[i] ?? []])) as Record<ID, Member[]>;
    },
    [groupKey],
    ['directory'],
  );
  // グループごとに：いまのメンバー、その日にいた人、もう選んでいた人
  const memberSections = useMemo(() => {
    const lists = memberLists.data ?? {};
    const secs = v.groupIds.map((gid) => ({
      key: gid,
      title: dir.group(gid)?.name ?? 'グループ',
      members: (lists[gid] ?? [])
        .filter((m) => isCurrentMemberOf(m, gid) || inGroupOn(m, gid, v.date) || v.memberIds.includes(m.id))
        .map((m) => ({ m, former: !isCurrentMemberOf(m, gid) })),
    }));
    const shown = new Set(secs.flatMap((x) => x.members.map(({ m }) => m.id)));
    const rest = v.memberIds
      .filter((id) => !shown.has(id))
      .map((id) => dir.member(id))
      .filter((m): m is Member => !!m);
    if (memberLists.data && rest.length) secs.push({ key: 'rest', title: 'そのほか（選んでいたメンバー）', members: rest.map((m) => ({ m, former: false })) });
    return secs;
  }, [memberLists.data, v.groupIds, v.memberIds, v.date, dir]);

  const setMembers = (ids: ID[]) => setV((x) => withMembers(x, ids));
  // グループを外したら、そのグループだけのメンバーも外す
  const setGroups = (ids: ID[]) =>
    setV((x) => {
      const lists = memberLists.data ?? {};
      const removed = x.groupIds.filter((id) => !ids.includes(id));
      if (!removed.length) return { ...x, groupIds: ids };
      const still = new Set(ids.flatMap((gid) => (lists[gid] ?? []).map((m) => m.id)));
      const drop = new Set(removed.flatMap((gid) => (lists[gid] ?? []).map((m) => m.id)).filter((id) => !still.has(id)));
      const next = withMembers(
        { ...x, groupIds: ids },
        x.memberIds.filter((id) => !drop.has(id)),
      );
      // 出演しなくなったグループだけの人は、チェキの内訳からも外す
      return { ...next, chekiShots: dropFromShots(next.chekiShots, drop) };
    });
  // 内訳に「ほかのメンバー」で足した人（まだ0枚の行。保存はしない）
  const [extraIds, setExtraIds] = useState<ID[]>([]);
  const [othersOpen, setOthersOpen] = useState(false);

  /* ---- チェキ ---- */
  const setTotal = (n: number) => setV((x) => withTotal(x, n));
  const dayIds = new Set(memberSections.flatMap((sec) => sec.members.map(({ m }) => m.id)));
  const rows = breakdownIds(v, extraIds.filter((id) => dayIds.has(id)));
  const oshi = new Set(v.memberIds);
  const following = followsTotal(v);
  const assigned = shotsTotal(v.chekiShots);
  const unassigned = Math.max(0, v.chekiCount - assigned);
  const together = togetherRows(v.chekiShots);
  const memberName = (id: ID) => dir.member(id)?.name ?? 'メンバー';
  // 内訳に足せる「ほかのメンバー」：その日の出演グループの、まだ内訳に出ていない人
  const others = memberSections.flatMap((sec) => sec.members.map(({ m }) => m)).filter((m, i, a) => !rows.includes(m.id) && a.findIndex((x) => x.id === m.id) === i);
  const showBreakdown = rows.length > 0 || others.length > 0;

  /* ---- この記録につないだアルバムのチェキ（内訳と金額の手がかり） ---- */
  const album = useQuery((r) => (recordId ? r.cheki.list({ recordId }) : Promise.resolve([])), [recordId], ['cheki']);
  const albumShots = useMemo(() => normalizeShots((album.data ?? []).filter((c) => c.memberIds.length > 0).map((c) => ({ memberIds: [...c.memberIds], count: 1 }))), [album.data]);
  const albumYen = (album.data ?? []).reduce((a, c) => a + chekiIncludedYen(c), 0);
  // アルバムの顔ぶれごとの枚数を、内訳に少なくともその数だけ入れる（何回押しても増えすぎない）
  const mergeAlbum = (x: NewRecord): NewRecord => {
    const shots = x.chekiShots.map((s) => ({ ...s, memberIds: [...s.memberIds] }));
    const key = (ids: ID[]) => [...ids].sort().join('+');
    for (const a of albumShots) {
      const cur = shots.find((s) => key(s.memberIds) === key(a.memberIds));
      if (cur) cur.count = Math.max(cur.count, a.count);
      else shots.push({ ...a });
    }
    return { ...x, chekiShots: shots, chekiCount: Math.max(x.chekiCount, shotsTotal(shots)) };
  };
  const albumAddsSomething = albumShots.length > 0 && JSON.stringify(normalizeShots(mergeAlbum(v).chekiShots)) !== JSON.stringify(normalizeShots(v.chekiShots));

  /* ---- 会場 ---- */
  const venueMode = v.venueId ?? (v.venueName !== undefined ? OTHER_VENUE : '');
  const venueLabel = v.venueId ? (dir.venue(v.venueId)?.name ?? '（名鑑の会場）') : venueMode === OTHER_VENUE ? '名鑑にない会場' : '選ばない';
  const pickVenue = (x: string) =>
    setV((c) => {
      if (x === OTHER_VENUE) return { ...c, venueId: undefined, venueName: c.venueName ?? '' };
      return { ...c, venueId: x || undefined, venueName: undefined };
    });

  /* ---- 保存 ---- */
  const validate = (x: NewRecord) => {
    const e: typeof errors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date)) e.date = '日付を入れてください';
    if (!x.title.trim()) e.title = 'イベント名を入れてください';
    const sum = shotsTotal(finalShots(x));
    if (sum > x.chekiCount) e.cheki = `撮影した枚数を、内訳の合計（${sum}枚）以上にしてください`;
    return e;
  };
  useEffect(() => {
    if (tried) setErrors(validate(v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(v), tried]);

  // 保存を2回押しても、1件だけ作る
  const submitting = useRef(false);
  const submit = async () => {
    if (submitting.current) return;
    setTried(true);
    const e = validate(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    submitting.current = true;
    const input: NewRecord = {
      ...v,
      title: v.title.trim(),
      venueName: v.venueId ? undefined : v.venueName?.trim() || undefined,
      chekiShots: finalShots(v),
    };
    try {
      const saved = await save.run(input, draft.base);
      draft.clear();
      guard.allowLeave();
      toast(recordId ? '保存しました' : '参戦を記録しました');
      navigate(`/activity/records/${saved.id}`, { replace: true });
    } catch (err) {
      submitting.current = false;
      toast(userMessage(err, '保存できませんでした。もう一度お試しください'));
    }
  };
  const cancel = () => {
    const fallback = recordId ? `/activity/records/${recordId}` : '/activity';
    if (tabNav) tabNav.back(fallback);
    else navigate(fallback);
  };

  return (
    <Screen title={title} back noTabBar>
      <FormBody onSubmit={submit}>
        {draft.saveFailed && <Notice kind="info" title="入力の続きを端末に覚えられません">端末の空きが足りません。このまま保存すれば記録は残ります。</Notice>}
        {draft.conflict && dirty && <DraftConflict what="この参戦記録" onTakeSaved={draft.takeSaved} onKeepDraft={draft.keepDraft} />}
        {draft.restored && dirty && !draft.conflict && (
          <Notice kind="info" title="入力の途中から表示しています">
            前に入れかけた内容を残していました。
            <Button
              variant="text"
              onClick={() => {
                draft.clear();
                onReset();
              }}
            >
              最初から入力する
            </Button>
          </Notice>
        )}

        <FormGroup title="いつ・どこで">
          <TextInput label="日付" type="date" required value={v.date} onValue={(x) => set('date', x)} error={errors.date} />
          <TextInput
            label="イベント名"
            required
            value={v.title}
            onValue={(x) => set('title', x)}
            error={errors.title}
            placeholder="例：定期公演 vol.37"
            enterKeyHint="next"
          />
          <Field label="会場">
            <button type="button" className={s.pickField} onClick={() => setVenueOpen(true)} aria-haspopup="dialog" aria-label={`会場：${venueLabel}`}>
              <span className={s.pickFieldValue} data-empty={venueMode ? undefined : ''}>
                {venueLabel}
              </span>
              <span className={s.pickFieldAction}>
                {venueMode ? '変える' : '選ぶ'}
                <Icon name="chevron" size={16} />
              </span>
            </button>
          </Field>
          {venueMode === OTHER_VENUE && (
            <TextInput label="会場の名前" value={v.venueName ?? ''} onValue={(x) => set('venueName', x)} placeholder="例：〇〇ホール" />
          )}
        </FormGroup>

        <FormGroup title="出演・推したメンバー">
          <Field label="出演したグループ" hint={v.groupIds.length ? '× で外せます' : '名前で探して選べます。複数選べます'}>
            {v.groupIds.length > 0 && (
              <ul className={s.tagList} aria-label="選んだグループ">
                {v.groupIds.map((id) => {
                  const name = dir.group(id)?.name ?? 'グループ';
                  return (
                    <li key={id}>
                      <button type="button" className={s.tag} aria-label={`${name}を外す`} onClick={() => setGroups(v.groupIds.filter((x) => x !== id))}>
                        <span>{name}</span>
                        <Icon name="close" size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Button variant="secondary" icon="search" onClick={() => setGroupOpen(true)}>
              {v.groupIds.length ? 'グループを追加' : 'グループを選ぶ'}
            </Button>
          </Field>
          <Field label="推したメンバー" hint={v.groupIds.length ? '選んだグループのメンバーです。複数選べます' : undefined}>
            {v.groupIds.length === 0 ? (
              <p className={s.memberHint}>先にグループを選ぶと、メンバーが出ます。</p>
            ) : memberLists.error && !memberLists.data ? (
              <ErrorState what="メンバー" error={memberLists.error} onRetry={memberLists.reload} />
            ) : !memberLists.data ? (
              <p className={s.memberHint} role="status">
                メンバーを読み込み中…
              </p>
            ) : (
              memberSections.map((sec) => (
                <div key={sec.key} className={s.memberSec}>
                  {memberSections.length > 1 && <p className={s.subLabel}>{sec.title}</p>}
                  {sec.members.length ? (
                    <MultiChips
                      label={`${sec.title}のメンバー`}
                      options={sec.members.map(({ m, former }) => ({
                        value: m.id,
                        label: `${m.name.replace(/\s+/g, '')}${former ? '（元メンバー）' : ''}`,
                        swatch: m.color.hex,
                      }))}
                      values={v.memberIds}
                      onChange={setMembers}
                    />
                  ) : (
                    <p className={s.memberHint}>名鑑にメンバーが載っていません。</p>
                  )}
                </div>
              ))
            )}
          </Field>
        </FormGroup>

        <FormGroup title="チェキ">
          <Stepper
            label="撮影した枚数"
            value={v.chekiCount}
            onValue={setTotal}
            unit="枚"
            hint={
              following && v.memberIds.length === 1
                ? `${memberName(v.memberIds[0]!)}と撮った枚数として数えます。ほかの人とも撮ったときは、下の内訳で分けられます`
                : rows.length === 0
                  ? '推したメンバーを選ぶと、メンバーごとに枚数を分けられます'
                  : '数字を直接入れることもできます'
            }
          />
          {v.legacyChekiByMember && v.legacyChekiByMember.length > 0 && (
            <Notice kind="info" title="前の版で入れた、メンバーごとの枚数">
              {v.legacyChekiByMember.map((x) => `${memberName(x.memberId)} ${x.count}枚`).join('・')}
              。合計が撮影した枚数より多く、いっしょに写った枚数がわからないため、内訳に移していません。内訳を入れて保存すると、この表示は消えます。
            </Notice>
          )}
          {showBreakdown && (
            <div role="group" aria-label="チェキの内訳">
              {albumAddsSomething && (
                <Button variant="secondary" size="sm" icon="cheki" onClick={() => setV(mergeAlbum)}>
                  アルバムのチェキ（{album.data?.length ?? 0}枚）から内訳を入れる
                </Button>
              )}
              <p className={s.subLabel}>1人で写った枚数</p>
              <ul className={s.perList}>
                {rows.map((id) => {
                  const m = dir.member(id);
                  return (
                    <li key={id} className={s.perRow}>
                      <span className={s.perName}>
                        {m && <Swatch color={m.color.hex} />}
                        <span>{m?.name ?? 'メンバー'}</span>
                        {!oshi.has(id) && <small className={s.perTag}>推し以外</small>}
                      </span>
                      <Stepper compact label={`${m?.name ?? 'メンバー'}が1人で写った枚数`} value={soloCount(v.chekiShots, id)} onValue={(n) => setV((x) => setSolo(x, id, n))} unit="枚" />
                    </li>
                  );
                })}
              </ul>
              {others.length > 0 && (
                <div className={s.othersBox}>
                  <Button variant="text" size="sm" icon={othersOpen ? 'close' : 'plus'} aria-expanded={othersOpen} onClick={() => setOthersOpen((o) => !o)}>
                    推し以外のメンバーとも撮った
                  </Button>
                  {othersOpen && (
                    <div className={s.togetherMembers} role="group" aria-label="内訳に足すメンバー（その日の出演グループ）">
                      {others.map((m) => (
                        <button key={m.id} type="button" className={s.togetherChip} onClick={() => setExtraIds((e) => [...e, m.id])}>
                          {m.name.replace(/\s+/g, '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {rows.length >= 2 && <p className={s.subLabel}>いっしょに写った枚数</p>}
              {together.length ? (
                <ul className={s.perList}>
                  {together.map((row, k) => (
                    <li key={row.i} className={s.togetherRow}>
                      <div className={s.togetherMembers} role="group" aria-label={`いっしょに写ったメンバー（${k + 1}つめ）`}>
                        {rows.map((id) => {
                          const on = row.memberIds.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              className={s.togetherChip}
                              aria-pressed={on}
                              disabled={on && row.memberIds.length <= 2}
                              onClick={() => setV((x) => toggleTogetherMember(x, row.i, id, rows))}
                            >
                              {memberName(id)}
                            </button>
                          );
                        })}
                      </div>
                      <div className={s.togetherCount}>
                        <Stepper compact label={`${row.memberIds.map(memberName).join('と')}がいっしょに写った枚数`} value={row.count} min={1} onValue={(n) => setV((x) => setTogetherCount(x, row.i, n))} unit="枚" />
                        <Button variant="text" size="sm" icon="close" aria-label={`${row.memberIds.map(memberName).join('と')}がいっしょに写った行を消す`} onClick={() => setV((x) => removeTogether(x, row.i))}>
                          消す
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
              {rows.length >= 2 && (
                <Button variant="secondary" size="sm" icon="plus" onClick={() => setV((x) => addTogether(x, rows))}>
                  いっしょに写ったチェキを足す
                </Button>
              )}
              <ul className={s.perList}>
                {unassigned > 0 && (
                  <li className={s.perRow}>
                    <span className={s.perName}>
                      <span>メンバー未設定</span>
                    </span>
                    <span className={`${s.perRest} num`}>
                      {unassigned}
                      <small>枚</small>
                    </span>
                  </li>
                )}
              </ul>
              <p className={s.perSum} aria-live="polite">
                内訳の合計 <b className="num">{assigned}</b>枚／撮影した枚数 <b className="num">{v.chekiCount}</b>枚
              </p>
              <p className={s.memberHint}>2人で写った1枚は、実物は1枚として数え、メンバーごとの枚数ではそれぞれに1枚ずつ入ります。</p>
            </div>
          )}
          {errors.cheki && (
            <p className={s.fieldError} role="alert">
              {errors.cheki}
            </p>
          )}
        </FormGroup>

        <FormGroup title="使ったお金">
          <YenInput label="チケット" value={v.ticketYen} onValue={(n) => set('ticketYen', n)} />
          <YenInput
            label="チェキ代（合計）"
            value={v.chekiYen}
            onValue={(n) => set('chekiYen', n)}
            hint={
              <>
                {v.chekiCount > 0 && v.chekiYen > 0 ? `1枚あたり ${yen(v.chekiYen / v.chekiCount)}。` : ''}
                {album.data && album.data.length > 0
                  ? `この記録につないだアルバムのチェキ ${album.data.length}枚のうち ${yen(albumYen)} 分が、このチェキ代に入っています。`
                  : 'アルバムのチェキをこの記録につないでも、金額は二重に数えません。'}
              </>
            }
          />
          <YenInput label="物販" value={v.goodsYen} onValue={(n) => set('goodsYen', n)} hint="タオル・CD など" />
          <YenInput label="交通" value={v.transportYen} onValue={(n) => set('transportYen', n)} hint="往復の電車代など" />
          <YenInput label="その他" value={v.otherYen} onValue={(n) => set('otherYen', n)} hint="ドリンク代など" />
          <p className={s.total} aria-live="polite">
            <span>この日の合計</span>
            <span className={`${s.totalValue} num`}>{yen(total)}</span>
          </p>
        </FormGroup>

        <FormGroup title="メモ">
          <TextArea label="メモ" value={v.memo} onValue={(x) => set('memo', x)} placeholder="話したこと・セットリストなど" />
        </FormGroup>

        <SubmitBar>
          <Button variant="secondary" onClick={cancel}>
            やめる
          </Button>
          <Button type="submit" disabled={save.pending}>
            {recordId ? '保存する' : '記録する'}
          </Button>
        </SubmitBar>
      </FormBody>

      <GroupPicker open={groupOpen} onClose={closeGroup} title="出演したグループ" value={v.groupIds} onChange={setGroups} />
      <VenuePicker open={venueOpen} onClose={closeVenue} value={venueMode} onPick={pickVenue} />
      {guard.element}
    </Screen>
  );
}
