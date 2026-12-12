import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Button,
  ChipGroup,
  EmptyState,
  Field,
  FormBody,
  FormGroup,
  Icon,
  LinkButton,
  NotFound,
  QueryView,
  Screen,
  Select,
  SubmitBar,
  TextArea,
  TextInput,
  ToggleRow,
  useLeaveGuard,
  useToast,
  YenInput,
  Loading,
} from '../../components';
import { useTabNav } from '../../app/TabNav';
import { useRegion } from '../../app/region';
import { useMutation, useQuery, useRepos } from '../../data/RepositoryProvider';
import type { ChekiSaveOptions, ChekiImageInput, NewCheki } from '../../data/repositories';
import { userMessage } from '../../data/errors';
import { formatDateDot, todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import { groupOn, groupsOn } from '../../domain/member';
import { planChekiMoney, type ChekiMoneyChoices, type ChekiMoneyPlan } from '../../domain/aggregate';
import type { AttendanceRecord, Cheki, ChekiEdit, ID, Member } from '../../domain/types';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useDraft } from '../../hooks/useDraft';
import { DraftConflict } from '../shared/DraftConflict';
import { clearDraft, EMPTY_FORM, getDraftForm, markFlowDone, priceKey, setDraftForm, useChekiDraft, type ChekiFormValues } from './draftStore';
import { useAddFlowGuard, useLeaveFinishedFlow } from './flowGuard';
import { makeThumb } from './imageTools';
import { CHEKI_KINDS, kindLabel } from './labels';
import { MemberPicker } from './MemberPicker';
import { ChekiView, EditedFrame, Steps } from './parts';
import s from './cheki.module.css';

type SetForm = (fn: (f: ChekiFormValues) => ChekiFormValues) => void;

function fromCheki(c: Cheki): ChekiFormValues {
  return {
    memberIds: c.memberIds,
    takenOn: c.takenOn,
    recordId: c.recordId ?? '',
    eventName: c.eventName,
    venueId: c.venueId ?? '',
    kind: c.kind,
    priceYen: c.priceYen ?? 0,
    tags: c.tags.join('、'),
    memo: c.memo,
    groupId: c.groupId ?? '',
    memberGroups: c.memberGroups ?? {},
    priceLink: '',
    priceUnlink: '',
  };
}

/**
 * 参戦記録につなぐ：日付・イベント名・会場を入れる。
 * メンバーは、まだ選んでいないときだけ入れる。ふだんは記録の推したメンバーが1人のときだけ（allMembers なら記録のメンバー全員）
 */
function linkRecord(f: ChekiFormValues, r: AttendanceRecord, allMembers = false): ChekiFormValues {
  return {
    ...f,
    recordId: r.id,
    takenOn: r.date,
    eventName: r.title,
    venueId: r.venueId ?? '',
    memberIds: f.memberIds.length ? f.memberIds : allMembers || r.memberIds.length === 1 ? [...r.memberIds] : [],
  };
}

/** 参戦記録とのつながりを外す。記録から入れたままのイベント名・会場も外す（手で直したものは残す） */
function unlinkRecord(f: ChekiFormValues, r: AttendanceRecord | undefined): ChekiFormValues {
  return {
    ...f,
    recordId: '',
    eventName: r && f.eventName === r.title ? '' : f.eventName,
    venueId: r && f.venueId === (r.venueId ?? '') ? '' : f.venueId,
  };
}

const sameForm = (a: ChekiFormValues, b: ChekiFormValues) => JSON.stringify(a) === JSON.stringify(b);

/**
 * その人が、このチェキでどのグループとして写っているか。選んであればそれ（撮った日にそのグループにいた場合だけ）。
 * なければ撮った日の所属から（兼任なら、つないだ参戦記録の出演グループを先に）。
 */
function chekiGroupOf(m: Member, form: ChekiFormValues, linked: AttendanceRecord | undefined): ID {
  const on = groupsOn(m, form.takenOn);
  const picked = form.memberGroups?.[m.id] || (m.id === form.memberIds[0] ? form.groupId : '');
  if (picked && on.includes(picked)) return picked;
  return groupOn(m, form.takenOn, linked?.groupIds ?? []);
}

/**
 * 保存する中身（メンバーのグループは、撮った日の所属にする）。
 * 兼任の人（撮った日に2つ以上のグループにいた人）だけ、どのグループとして撮ったかを memberGroups に覚える。
 * ほかの人は名鑑の所属の記録から決める（名鑑の所属が直ったら、表示もそれに合う）。
 */
async function toPayload(form: ChekiFormValues, idx: DirectoryIndex, getMember: (id: ID) => Promise<Member | undefined>, linked?: AttendanceRecord): Promise<NewCheki> {
  const memberGroups: Record<ID, ID> = {};
  let firstGroup: ID | undefined;
  for (const [i, id] of form.memberIds.entries()) {
    const m = idx.member(id) ?? (await getMember(id).catch(() => undefined));
    if (!m) continue;
    const g = chekiGroupOf(m, form, linked);
    if (i === 0) firstGroup = g || undefined;
    if (g && groupsOn(m, form.takenOn).length >= 2) memberGroups[id] = g;
  }
  return {
    memberIds: form.memberIds,
    groupId: firstGroup,
    memberGroups: Object.keys(memberGroups).length ? memberGroups : undefined,
    takenOn: form.takenOn,
    eventName: form.eventName.trim(),
    venueId: form.venueId || undefined,
    recordId: form.recordId || undefined,
    kind: form.kind,
    priceYen: form.priceYen || undefined,
    memo: form.memo.trim(),
    tags: [...new Set(form.tags.split(/[、,，\s]+/).map((t) => t.trim()).filter(Boolean))],
  };
}

const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** 前に保存していた、参戦記録とのつながりと金額（編集のとき） */
type Original = Pick<Cheki, 'id' | 'recordId' | 'priceYen' | 'includedYen'>;

/** 画面で選んだ金額の扱い（つなぎ先か金額が変わったあとは、選び直すまで決まりどおり） */
function choicesOf(f: ChekiFormValues): ChekiMoneyChoices {
  return f.priceFor === priceKey(f) ? { link: f.priceLink, unlink: f.priceUnlink, sync: f.priceSync ?? '' } : {};
}
/** 1つを選ぶ。つなぎ先か金額が変わったあとなら、ほかの選択も決まりどおりに戻してから */
function choose(f: ChekiFormValues, patch: Partial<Pick<ChekiFormValues, 'priceLink' | 'priceUnlink' | 'priceSync'>>): ChekiFormValues {
  const base = f.priceFor === priceKey(f) ? f : { ...f, priceLink: '' as const, priceUnlink: '' as const, priceSync: '' as const };
  return { ...base, ...patch, priceFor: priceKey(f) };
}
/** 画面に見せた内容（既定の値を含む）を、そのまま保存に渡す */
function resolvedChoices(p: ChekiMoneyPlan | undefined, f: ChekiFormValues): ChekiMoneyChoices {
  if (!p) return choicesOf(f);
  return {
    ...(p.link ? { link: p.link.add ? ('add' as const) : ('keep' as const) } : {}),
    ...(p.unlink ? { unlink: p.unlink.subtract ? ('subtract' as const) : ('keep' as const) } : {}),
    ...(p.sync ? { sync: p.sync.apply ? ('sync' as const) : ('keep' as const) } : {}),
  };
}
/**
 * 参戦記録のチェキ代への影響（チェキ1枚ごと。決まりは planChekiMoney）。
 * つなぐ先の記録の、ほかのチェキに割り当てた額を読むので、読み終えるまでは undefined。
 */
function useMoneyPlan(form: ChekiFormValues | null, before: Original | undefined, records: AttendanceRecord[] | undefined): ChekiMoneyPlan | undefined {
  const rid = form?.recordId ?? '';
  const linked = useQuery((r) => (rid ? r.cheki.list({ recordId: rid }) : Promise.resolve([] as Cheki[])), [rid], ['cheki']);
  if (!form || !records || (rid && !linked.data)) return undefined;
  return planChekiMoney({ before, priceYen: form.priceYen, recordId: form.recordId || undefined, records, chekis: linked.data ?? [], choices: choicesOf(form) });
}
/** 保存のあとの知らせ（記録のチェキ代も直したときは、それも言う） */
function savedMessage(base: string, plan: ChekiMoneyPlan | undefined): string {
  if (!plan?.adjust.length) return base;
  return `${base}。参戦記録のチェキ代も直しました`;
}

/** チェキの情報（新しく登録する／登録したものを編集する） */
export function ChekiInfoFormScreen() {
  const { chekiId } = useParams();
  return chekiId ? <EditChekiInfo chekiId={chekiId} /> : <NewChekiInfo />;
}

/* ---------------- 新しく登録する（追加の流れの3番目） ---------------- */

function NewChekiInfo() {
  const navigate = useNavigate();
  const toast = useToast();
  const idx = useDirectoryIndex();
  const repos = useRepos();
  const { draft, loading } = useChekiDraft();
  const guard = useAddFlowGuard(!!draft || loading);
  useLeaveFinishedFlow(!!draft || loading);
  const records = useQuery((r) => r.activity.listRecords(), [], ['activity']);
  const create = useMutation((r, input: NewCheki, image: ChekiImageInput, o: ChekiSaveOptions) => r.cheki.create(input, image, o), ['cheki', 'activity']);
  // 登録を2回押しても、1枚だけ登録する（画像を縮める間に押し直せないように）
  const submitting = useRef(false);
  // 途中の入力（編集の画面に戻ってきたとき）があればそれを使う
  const [form, setFormState] = useState<ChekiFormValues | null>(() => (draft ? getDraftForm() : null));
  const [autoLinked, setAutoLinked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const plan = useMoneyPlan(form, undefined, records.data);

  // 最初の値：続けて追加なら前のチェキの情報。そうでなければ今日。
  // 今日の参戦記録が1件だけのときだけ自動でつなぐ（複数なら選んでもらう）
  useEffect(() => {
    if (form || !draft) return;
    // 開き直したあと：前に入れかけた入力欄
    const saved = getDraftForm();
    if (saved) {
      setFormState(saved);
      return;
    }
    if (draft.carry) {
      setFormState({ ...EMPTY_FORM, ...draft.carry });
      return;
    }
    if (!records.data && !records.error) return;
    // 参戦記録の詳細から来たとき：その記録につないだ状態（日付・会場・イベント名・メンバーも記録から）
    const from = draft.recordId ? records.data?.find((r) => r.id === draft.recordId) : undefined;
    if (from) {
      setFormState(linkRecord({ ...EMPTY_FORM }, from, true));
      return;
    }
    const today = todayISO();
    const same = (records.data ?? []).filter((r) => r.date === today);
    const only = same.length === 1 ? same[0] : undefined;
    setFormState(only ? linkRecord({ ...EMPTY_FORM, takenOn: today }, only) : { ...EMPTY_FORM, takenOn: today });
    setAutoLinked(!!only);
  }, [form, draft, records.data, records.error]);

  // 入力のたびに覚える（編集の画面に戻っても消えない）
  useEffect(() => {
    if (form && draft) setDraftForm(form);
  }, [form, draft]);

  const title = 'チェキの情報';
  if (loading) {
    return (
      <Screen title={title} back noTabBar>
        <Loading />
      </Screen>
    );
  }
  if (!draft) {
    return (
      <Screen title={title} back noTabBar>
        <EmptyState title="登録する画像がありません" body="最初から追加してください。" action={<LinkButton to="/cheki/new">チェキを追加</LinkButton>} />
      </Screen>
    );
  }

  const image = draft.result?.image ?? draft.image;
  const edit: ChekiEdit | undefined = draft.result ? draft.result.edit : draft.edit;
  const setForm: SetForm = (fn) => setFormState((f) => (f ? fn(f) : f));

  const submit = async () => {
    if (!form || submitting.current) return;
    if (!validDate(form.takenOn)) {
      setError('撮った日を入れてください。');
      return;
    }
    setError(null);
    submitting.current = true;
    setPreparing(true);
    try {
      const linked = records.data?.find((r) => r.id === form.recordId);
      const payload = await toPayload(form, idx, (id) => repos.directory.getMember(id), linked);
      const thumb = await makeThumb(image);
      const c = await create.run({ ...payload, edit }, { full: image, thumb, original: draft.image, recipe:draft.edit }, { money: resolvedChoices(plan, form) });
      guard.allowLeave();
      await clearDraft();
      markFlowDone(true);
      toast(savedMessage('チェキを登録しました', plan));
      navigate(`/cheki/${c.id}`, { replace: true, state: { created: true } });
    } catch (e) {
      setError(userMessage(e, '保存できませんでした。もう一度お試しください。'));
      submitting.current = false;
    } finally {
      setPreparing(false);
    }
  };

  return (
    <Screen title={title} back noTabBar>
      <Steps current={3} />
      {form ? (
        <InfoForm
          form={form}
          setForm={setForm}
          records={records.data}
          preview={<EditedFrame src={image} edit={edit} size="sm" alt="登録するチェキの画像" />}
          previewText={draft.carry ? '前のチェキの日付・会場・メンバー・参戦記録・イベント名を引き継いでいます。' : '撮った日だけ入れれば登録できます。メンバーを入れると、アルバムの「メンバー別」で見られます。'}
          autoLinked={autoLinked}
          plan={plan}
          defaultOpen={false}
          error={error}
          pending={create.pending || preparing}
          submitLabel="登録する"
          onSubmit={submit}
        />
      ) : (
        <p className={s.status} role="status" style={{ margin: 'var(--sp-4) var(--gutter)' }}>
          読み込み中…
        </p>
      )}
      {guard.element}
    </Screen>
  );
}

/* ---------------- 登録したチェキの情報を編集する ---------------- */

function EditChekiInfo({ chekiId }: { chekiId: string }) {
  const q = useQuery(async (r) => (await r.cheki.get(chekiId)) ?? null, [chekiId], ['cheki']);
  return (
    <Screen title="チェキの情報を編集" back noTabBar>
      <QueryView state={q} what="チェキ">
        {(c) => (c ? <EditChekiInfoBody cheki={c} /> : <NotFound what="チェキ" />)}
      </QueryView>
    </Screen>
  );
}

function EditChekiInfoBody({ cheki }: { cheki: Cheki }) {
  const navigate = useNavigate();
  const tabNav = useTabNav();
  const toast = useToast();
  const idx = useDirectoryIndex();
  const repos = useRepos();
  // 保存してある内容（ほかの画面で変わったら、入力していなければ新しい内容にする。入力していれば選んでもらう）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo(() => fromCheki(cheki), [cheki.id, cheki.updatedAt]);
  const draft = useDraft<ChekiFormValues>(`cheki-edit:${cheki.id}`, initial, cheki.updatedAt ?? cheki.createdAt);
  const form = draft.value ?? initial;
  const dirty = !sameForm(form, initial);
  const guard = useLeaveGuard(dirty, { onDiscard: draft.clear });
  const records = useQuery((r) => r.activity.listRecords(), [], ['activity']);
  const update = useMutation((r, id: string, patch: Partial<NewCheki>, o: ChekiSaveOptions) => r.cheki.update(id, patch, o), ['cheki', 'activity']);
  const original: Original = { id: cheki.id, recordId: cheki.recordId, priceYen: cheki.priceYen, includedYen: cheki.includedYen };
  const [error, setError] = useState<string | null>(null);
  const setForm: SetForm = (fn) => draft.setValue((f) => fn(f ?? initial));
  const plan = useMoneyPlan(form, original, records.data);
  const submitting = useRef(false);

  const submit = async () => {
    if (submitting.current) return;
    if (!validDate(form.takenOn)) {
      setError('撮った日を入れてください。');
      return;
    }
    setError(null);
    submitting.current = true;
    try {
      const linked = records.data?.find((r) => r.id === form.recordId);
      const payload = await toPayload(form, idx, (id) => repos.directory.getMember(id), linked);
      await update.run(cheki.id, payload, { money: resolvedChoices(plan, form), ifUpdatedAt: draft.base });
      draft.clear();
      guard.allowLeave();
      toast(savedMessage('チェキの情報を保存しました', plan));
      // 詳細から来たので1つ戻る（直接開いたときは詳細へ）
      if (tabNav) tabNav.back(`/cheki/${cheki.id}`);
      else navigate(`/cheki/${cheki.id}`, { replace: true });
    } catch (e) {
      setError(userMessage(e, '保存できませんでした。もう一度お試しください。'));
      submitting.current = false;
    }
  };

  return (
    <>
      {draft.conflict && dirty && (
        <div style={{ margin: 'var(--sp-4) var(--gutter) 0' }}>
          <DraftConflict what="このチェキの情報" onTakeSaved={draft.takeSaved} onKeepDraft={draft.keepDraft} />
        </div>
      )}
      <InfoForm
        form={form}
        setForm={setForm}
        records={records.data}
        plan={plan}
        preview={<ChekiView cheki={cheki} colorOf={idx.colorOf} size="sm" alt="このチェキの画像" />}
        previewText={draft.restored && dirty ? '前に入力していた続きを表示しています。画像はそのままで、情報だけを編集します。' : '画像はそのままで、情報だけを編集します。'}
        defaultOpen
        error={error}
        pending={update.pending}
        submitLabel="保存する"
        onSubmit={submit}
      />
      {guard.element}
    </>
  );
}

/* ---------------- 入力欄（新しい／編集で共通） ---------------- */

function InfoForm({
  form,
  setForm,
  records,
  plan,
  preview,
  previewText,
  autoLinked,
  defaultOpen,
  error,
  pending,
  submitLabel,
  onSubmit,
}: {
  form: ChekiFormValues;
  setForm: SetForm;
  records: AttendanceRecord[] | undefined;
  /** 参戦記録のチェキ代への影響（読み込み中は undefined） */
  plan: ChekiMoneyPlan | undefined;
  preview: ReactNode;
  previewText: string;
  autoLinked?: boolean;
  defaultOpen: boolean;
  error: string | null;
  pending: boolean;
  submitLabel: string;
  onSubmit: () => void;
}) {
  const idx = useDirectoryIndex();
  const { region } = useRegion();
  const [open, setOpen] = useState(defaultOpen);
  const detailsId = useId();
  const venues = useQuery((r) => r.directory.listVenues({ regionId: region.id }), [region.id], ['directory']);
  const prime = idx.prime;
  useEffect(() => {
    if (venues.data?.length) prime({ venues: venues.data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venues.data]);

  const set = <K extends keyof ChekiFormValues>(k: K, v: ChekiFormValues[K]) => setForm((f) => ({ ...f, [k]: v }));
  const recordOf = (id: string) => (id ? records?.find((r) => r.id === id) : undefined);
  const linked = recordOf(form.recordId);
  const sameDay = validDate(form.takenOn) ? (records ?? []).filter((r) => r.date === form.takenOn) : [];

  const pickRecord = (id: string) =>
    setForm((f) => {
      const r = recordOf(id);
      return r ? linkRecord(f, r) : unlinkRecord(f, recordOf(f.recordId));
    });
  // 日付を変えたら、別の日の参戦記録とのつながりは外す
  const changeDate = (v: string) =>
    setForm((f) => {
      const cur = recordOf(f.recordId);
      const next = cur && cur.date !== v ? unlinkRecord(f, cur) : f;
      return { ...next, takenOn: v };
    });

  const suggested = linked ? linked.memberIds : [...new Set(sameDay.flatMap((r) => r.memberIds))];
  const recordOptions = (records ?? []).map((r) => ({ value: r.id, label: `${formatDateDot(r.date, false)} ${r.title}` }));
  const venueOptions = (venues.data ?? []).map((v) => ({ value: v.id, label: v.name }));
  const cur = idx.venue(form.venueId);
  if (cur && !venueOptions.some((o) => o.value === cur.id)) venueOptions.unshift({ value: cur.id, label: cur.name });
  const venueName = (r: AttendanceRecord) => idx.venue(r.venueId)?.name ?? r.venueName ?? '';
  // 兼任の人：撮った日にいたグループが2つ以上なら、どのグループとして撮ったかを人ごとに選べる
  const multiGroup = validDate(form.takenOn)
    ? form.memberIds
        .map((id) => idx.member(id))
        .filter((m): m is Member => !!m)
        .map((m) => ({ m, groups: groupsOn(m, form.takenOn) }))
        .filter((x) => x.groups.length >= 2)
    : [];
  const pickGroup = (memberId: ID, groupId: ID) => setForm((f) => ({ ...f, memberGroups: { ...(f.memberGroups ?? {}), [memberId]: groupId }, ...(memberId === f.memberIds[0] ? { groupId } : {}) }));

  const filled = [
    `種類：${kindLabel(form.kind)}`,
    form.eventName.trim() && 'イベント名',
    form.venueId && '会場',
    form.priceYen > 0 && `金額 ${yen(form.priceYen)}`,
    form.tags.trim() && 'タグ',
    form.memo.trim() && 'メモ',
  ].filter(Boolean);

  return (
    <FormBody onSubmit={onSubmit}>
      <div className={s.preview}>
        <div className={s.previewFrame}>{preview}</div>
        <p className={s.previewText}>{previewText}</p>
      </div>

      <FormGroup title="いつ・だれと">
        <TextInput label="撮った日" type="date" required value={form.takenOn} onValue={changeDate} error={error && !validDate(form.takenOn) ? error : undefined} />

        {linked ? (
          <div className={s.recordBox}>
            <p className={s.recordLabel}>{autoLinked && form.recordId === linked.id ? 'この日の参戦記録が1件なので、つなぎました' : '参戦記録とつながっています'}</p>
            <p className={s.recordTitle}>{linked.title}</p>
            <p className={s.recordMeta}>
              <span className="num">{formatDateDot(linked.date)}</span>
              {venueName(linked) && `・${venueName(linked)}`}
            </p>
            <Button variant="text" onClick={() => pickRecord('')}>
              つながりを外す
            </Button>
          </div>
        ) : sameDay.length > 0 ? (
          <div className={s.recordBox} role="group" aria-label="この日の参戦記録">
            <p className={s.recordLabel}>
              {sameDay.length > 1 ? `この日の参戦記録が${sameDay.length}件あります。このチェキを撮った公演を選んでください。` : 'この日の参戦記録があります。このチェキの公演なら選んでください。'}
            </p>
            <ul className={s.candidates}>
              {sameDay.map((r) => (
                <li key={r.id}>
                  <button type="button" className={s.candidate} onClick={() => pickRecord(r.id)}>
                    <span className={s.candidateText}>
                      <span className={s.recordTitle}>{r.title}</span>
                      {venueName(r) && <span className={s.recordMeta}>{venueName(r)}</span>}
                    </span>
                    <span className={s.candidateAction}>つなぐ</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <MemberPicker value={form.memberIds} onChange={(ids) => set('memberIds', ids)} suggestedIds={suggested} suggestedTitle={linked ? 'この参戦記録のメンバー' : 'この日の参戦記録のメンバー'} />
        {multiGroup.map(({ m, groups }) => (
          <Select
            key={m.id}
            label={`${m.name}のどのグループとして撮ったか`}
            hint="撮った日に、2つ以上のグループに所属していました。"
            options={groups.map((g) => ({ value: g, label: idx.group(g)?.name ?? 'グループ' }))}
            value={chekiGroupOf(m, form, linked)}
            onValue={(v) => pickGroup(m.id, v)}
          />
        ))}
      </FormGroup>

      <button type="button" className={s.disclosure} aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((o) => !o)}>
        <span className={s.disclosureText}>
          <span className={s.disclosureTitle}>詳しい情報（任意）</span>
          {!open && <span className={s.disclosureSummary}>{filled.join('・')}</span>}
        </span>
        <span className={s.disclosureIcon} data-open={open ? '' : undefined} aria-hidden>
          <Icon name="chevron" size={18} />
        </span>
      </button>
      <div id={detailsId} hidden={!open}>
        <Field label="種類">
          <ChipGroup label="チェキの種類" options={CHEKI_KINDS} value={form.kind} onChange={(v) => set('kind', v)} wrap />
        </Field>
        <FormGroup title="どこで">
          <Select label="参戦記録とつなぐ" hint="選ぶと、日付・イベント名・会場が入ります。" placeholder="つながない" options={recordOptions} value={form.recordId} onValue={pickRecord} />
          <TextInput label="イベント名" value={form.eventName} onValue={(v) => set('eventName', v)} placeholder="例：定期公演 vol.36" />
          <Select label="会場" placeholder="選ばない" options={venueOptions} value={form.venueId} onValue={(v) => set('venueId', v)} />
        </FormGroup>
        <FormGroup title="金額・メモ">
          <YenInput
            label="金額（1枚）"
            value={form.priceYen}
            onValue={(n) => set('priceYen', n)}
            hint={linked ? 'つないだ参戦記録のチェキ代に入っている分は、記録の金額で数えます。' : '支出（チェキ）として集計に入ります。'}
          />
          {plan && <MoneyToggles plan={plan} setForm={setForm} />}
          <TextInput label="タグ" value={form.tags} onValue={(v) => set('tags', v)} placeholder="例：冬衣装、生誕祭" hint="「、」で区切ると複数つけられます。アルバムでタグごとに絞り込めます。" />
          <TextArea label="メモ" value={form.memo} onValue={(v) => set('memo', v)} placeholder="話したこと、書いてもらった言葉など" />
        </FormGroup>
      </div>

      {error && validDate(form.takenOn) && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <SubmitBar>
        <Button type="submit" disabled={pending}>
          {pending ? '保存中…' : submitLabel}
        </Button>
      </SubmitBar>
    </FormBody>
  );
}

/** 参戦記録のチェキ代をどうするか（つなぐ・外す・金額を変えたとき）。中身は planChekiMoney */
function MoneyToggles({ plan, setForm }: { plan: ChekiMoneyPlan; setForm: SetForm }) {
  const { link, unlink, sync } = plan;
  return (
    <>
      {link && (
        <ToggleRow
          label="参戦記録のチェキ代に足す"
          description={
            link.add
              ? `記録「${link.record.title}」のチェキ代 ${yen(link.record.chekiYen)} に ${yen(link.price)} を足して ${yen(link.record.chekiYen + link.price)} にします。`
              : link.room >= link.price
                ? `記録「${link.record.title}」のチェキ代 ${yen(link.record.chekiYen)} のうち、ほかのチェキに入っていない ${yen(link.room)} に、この金額が入っているものとして数えます。`
                : link.room > 0
                  ? `記録「${link.record.title}」のチェキ代はそのまま。入りきらない ${yen(link.price - link.room)} は、このチェキの金額として別に数えます。`
                  : `記録「${link.record.title}」のチェキ代はそのまま。このチェキの金額 ${yen(link.price)} は、記録とは別に数えます。`
          }
          checked={link.add}
          onChange={(v) => setForm((f) => choose(f, { priceLink: v ? 'add' : 'keep' }))}
        />
      )}
      {unlink && (
        <ToggleRow
          label="前の参戦記録のチェキ代から引く"
          description={
            unlink.subtract
              ? `記録「${unlink.record.title}」のチェキ代 ${yen(unlink.record.chekiYen)} から、このチェキの分 ${yen(unlink.amount)} を引きます。`
              : `記録「${unlink.record.title}」のチェキ代はそのまま。このチェキの金額は別の支出としても数えるので、${yen(unlink.amount)} が二重になります。`
          }
          checked={unlink.subtract}
          onChange={(v) => setForm((f) => choose(f, { priceUnlink: v ? 'subtract' : 'keep' }))}
        />
      )}
      {sync && (
        <ToggleRow
          label="参戦記録のチェキ代も直す"
          description={
            sync.apply
              ? `このチェキの金額が ${yen(sync.before)} から ${yen(sync.after)} に変わるので、記録「${sync.record.title}」のチェキ代を ${yen(sync.record.chekiYen)} から ${yen(sync.record.chekiYen + sync.delta)} にします。`
              : sync.after > Math.min(sync.after, sync.room)
                ? `記録「${sync.record.title}」のチェキ代はそのまま。入りきらない ${yen(sync.after - Math.min(sync.after, sync.room))} は、このチェキの金額として別に数えます。`
                : `記録「${sync.record.title}」のチェキ代 ${yen(sync.record.chekiYen)} はそのまま。`
          }
          checked={sync.apply}
          onChange={(v) => setForm((f) => choose(f, { priceSync: v ? 'sync' : 'keep' }))}
        />
      )}
    </>
  );
}
