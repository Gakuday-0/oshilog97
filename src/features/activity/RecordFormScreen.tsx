import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useTabNav } from '../../app/TabNav';
import { todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import { isCurrentMemberOf } from '../../domain/member';
import type { ID, ISODate, Member } from '../../domain/types';
import { GroupPicker, OTHER_VENUE, VenuePicker } from './pickers';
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
    chekiByMember: [],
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
    const { id: _id, createdAt: _c, ...rest } = existing.data;
    initial = rest;
  } else initial = emptyRecord(dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayISO());
  return <RecordForm key={`${recordId ?? 'new'}:${gen}`} recordId={recordId} title={title} initial={initial} onReset={() => setGen((n) => n + 1)} />;
}

/* ---------- チェキの枚数の決まり ---------- */
const countOf = (x: NewRecord, id: ID) => x.chekiByMember.find((e) => e.memberId === id)?.count ?? 0;
/** 保存する形：1人だけならその人に全部。2人以上なら入れた枚数（0枚は入れない） */
function finalChekiByMember(x: NewRecord): NewRecord['chekiByMember'] {
  if (x.memberIds.length === 1) return x.chekiCount > 0 ? [{ memberId: x.memberIds[0]!, count: x.chekiCount }] : [];
  return x.memberIds.map((id) => ({ memberId: id, count: countOf(x, id) })).filter((e) => e.count > 0);
}
/** 推したメンバーを変えたとき：1人ならその人に全部。1人→2人のときは、前の1人に今の枚数を残す */
function withMembers(x: NewRecord, ids: ID[]): NewRecord {
  let by = x.chekiByMember.filter((e) => ids.includes(e.memberId));
  if (ids.length === 1) by = x.chekiCount > 0 ? [{ memberId: ids[0]!, count: x.chekiCount }] : [];
  else if (x.memberIds.length === 1 && ids.length > 1 && ids.includes(x.memberIds[0]!) && x.chekiCount > 0)
    by = [{ memberId: x.memberIds[0]!, count: x.chekiCount }];
  return { ...x, memberIds: ids, chekiByMember: by };
}
/** その日にそのグループにいたか（過去の記録で、そのあと卒業した人も選べるように） */
function inGroupOn(m: Member, groupId: ID, date: ISODate): boolean {
  return m.affiliations.some((a) => a.groupId === groupId && (!a.from || a.from <= date) && (!a.to || date <= a.to));
}

function RecordForm({ recordId, title, initial, onReset }: { recordId?: string; title: string; initial: NewRecord; onReset: () => void }) {
  const navigate = useNavigate();
  const tabNav = useTabNav();
  const toast = useToast();
  const dir = useDirectoryIndex();
  // 入力の途中で離れても、戻れば続きから（保存・破棄で消す）
  const draft = useDraft<NewRecord>(recordId ? `record:${recordId}` : 'record:new', initial);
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

  const [errors, setErrors] = useState<{ date?: string; title?: string }>({});
  const [tried, setTried] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [venueOpen, setVenueOpen] = useState(false);
  const closeGroup = useCallback(() => setGroupOpen(false), []);
  const closeVenue = useCallback(() => setVenueOpen(false), []);
  const save = useMutation((r, input: NewRecord) => (recordId ? r.activity.updateRecord(recordId, input) : r.activity.createRecord(input)), ['activity']);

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
      return withMembers(
        { ...x, groupIds: ids },
        x.memberIds.filter((id) => !drop.has(id)),
      );
    });

  /* ---- チェキ ---- */
  const setTotal = (n: number) => setV((x) => withMembers({ ...x, chekiCount: n }, x.memberIds));
  const setMemberCount = (id: ID, n: number) =>
    setV((x) => {
      const by = x.memberIds.map((mid) => ({ memberId: mid, count: mid === id ? n : countOf(x, mid) })).filter((e) => e.count > 0);
      const sum = by.reduce((a, e) => a + e.count, 0);
      // メンバーごとの合計が撮影した枚数を超えたら、撮影した枚数も増やす
      return { ...x, chekiByMember: by, chekiCount: Math.max(x.chekiCount, sum) };
    });
  const multiMembers = v.memberIds.length >= 2;
  const assigned = v.memberIds.length === 1 ? v.chekiCount : v.memberIds.reduce((a, id) => a + countOf(v, id), 0);
  const unassigned = Math.max(0, v.chekiCount - assigned);
  const memberName = (id: ID) => dir.member(id)?.name ?? 'メンバー';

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
    return e;
  };
  useEffect(() => {
    if (tried) setErrors(validate(v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(v), tried]);

  const submit = async () => {
    setTried(true);
    const e = validate(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    const input: NewRecord = {
      ...v,
      title: v.title.trim(),
      venueName: v.venueId ? undefined : v.venueName?.trim() || undefined,
      chekiByMember: finalChekiByMember(v),
    };
    try {
      const saved = await save.run(input);
      draft.clear();
      guard.allowLeave();
      toast(recordId ? '保存しました' : '参戦を記録しました');
      navigate(`/activity/records/${saved.id}`, { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : '保存できませんでした');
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
        {draft.restored && dirty && (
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
              v.memberIds.length === 1
                ? `${memberName(v.memberIds[0]!)}と撮った枚数として数えます。数字を直接入れることもできます`
                : v.memberIds.length === 0
                  ? '推したメンバーを選ぶと、メンバーごとに枚数を分けられます'
                  : '数字を直接入れることもできます'
            }
          />
          {multiMembers && (
            <div role="group" aria-label="メンバーごとの枚数">
              <p className={s.subLabel}>メンバーごとの枚数</p>
              <ul className={s.perList}>
                {v.memberIds.map((id) => {
                  const m = dir.member(id);
                  return (
                    <li key={id} className={s.perRow}>
                      <span className={s.perName}>
                        {m && <Swatch color={m.color.hex} />}
                        <span>{m?.name ?? 'メンバー'}</span>
                      </span>
                      <Stepper compact label={`${m?.name ?? 'メンバー'}と撮った枚数`} value={countOf(v, id)} onValue={(n) => setMemberCount(id, n)} unit="枚" />
                    </li>
                  );
                })}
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
                メンバーごとの合計 <b className="num">{assigned}</b>枚／撮影した枚数 <b className="num">{v.chekiCount}</b>枚
              </p>
              {assigned > v.chekiCount && (
                <p className={s.memberHint}>メンバーごとの合計のほうが多くなっています。2人で撮ったチェキをそれぞれに数えた場合は、このまま保存できます。</p>
              )}
            </div>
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
                アルバムのチェキをこの記録につないでも、金額は二重に数えません。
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
