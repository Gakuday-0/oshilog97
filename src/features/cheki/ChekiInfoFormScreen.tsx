import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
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
import { linkPriceChange } from '../../domain/aggregate';
import type { AttendanceRecord, Cheki, ChekiEdit, ID, Member } from '../../domain/types';
import { useDirectoryIndex, type DirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useDraft } from '../../hooks/useDraft';
import { clearDraft, EMPTY_FORM, getDraftForm, markFlowDone, setDraftForm, useChekiDraft, type ChekiFormValues } from './draftStore';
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
 * このチェキのグループ。選んであればそれ（撮った日にそのグループにいた場合だけ）。
 * なければ撮った日の所属から（兼任なら、つないだ参戦記録の出演グループを先に）。
 */
function chekiGroupOf(m: Member, form: ChekiFormValues, linked: AttendanceRecord | undefined): ID {
  const on = groupsOn(m, form.takenOn);
  if (form.groupId && on.includes(form.groupId)) return form.groupId;
  return groupOn(m, form.takenOn, linked?.groupIds ?? []);
}

/** 保存する中身（メンバーのグループは、撮った日の所属にする） */
async function toPayload(form: ChekiFormValues, idx: DirectoryIndex, getMember: (id: ID) => Promise<Member | undefined>, linked?: AttendanceRecord): Promise<NewCheki> {
  const first = form.memberIds[0];
  const m = first ? (idx.member(first) ?? (await getMember(first).catch(() => undefined))) : undefined;
  return {
    memberIds: form.memberIds,
    groupId: m ? chekiGroupOf(m, form, linked) : undefined,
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
interface Original {
  recordId?: string;
  priceYen?: number;
}
/**
 * つなぐ・外すときの、記録のチェキ代への影響と、いまの選択（決まりどおりなら既定の値）。
 * - つなぐ：記録のチェキ代が0円なら足す（足さないと、この金額が集計から消えるため）
 * - 外す：記録のチェキ代が金額以上なら引く（引かないと、記録とチェキの両方で数えるため）
 */
function priceChoices(form: ChekiFormValues, original: Original | undefined, records: AttendanceRecord[] | undefined) {
  const recordOf = (id?: string) => (id ? records?.find((r) => r.id === id) : undefined);
  const from = recordOf(original?.recordId);
  const to = recordOf(form.recordId);
  const link = linkPriceChange(form.priceYen, from, to)?.link;
  const unlink = linkPriceChange(original?.priceYen, from, to)?.unlink;
  const add = link ? (form.priceLink === '' ? link.record.chekiYen === 0 : form.priceLink === 'add') : false;
  const subtract = unlink ? (form.priceUnlink === '' ? unlink.record.chekiYen >= unlink.price : form.priceUnlink === 'subtract') : false;
  return { link, unlink, add, subtract };
}
function adjustmentsOf(form: ChekiFormValues, original: Original | undefined, records: AttendanceRecord[] | undefined): ChekiSaveOptions {
  const c = priceChoices(form, original, records);
  const adj: { recordId: ID; deltaYen: number }[] = [];
  if (c.link && c.add) adj.push({ recordId: c.link.record.id, deltaYen: c.link.price });
  if (c.unlink && c.subtract) adj.push({ recordId: c.unlink.record.id, deltaYen: -c.unlink.price });
  return adj.length ? { adjustRecordYen: adj } : {};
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
  // 途中の入力（編集の画面に戻ってきたとき）があればそれを使う
  const [form, setFormState] = useState<ChekiFormValues | null>(() => (draft ? getDraftForm() : null));
  const [autoLinked, setAutoLinked] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    if (!form) return;
    if (!validDate(form.takenOn)) {
      setError('撮った日を入れてください。');
      return;
    }
    setError(null);
    try {
      const linked = records.data?.find((r) => r.id === form.recordId);
      const payload = await toPayload(form, idx, (id) => repos.directory.getMember(id), linked);
      const thumb = await makeThumb(image);
      const c = await create.run({ ...payload, edit }, { full: image, thumb }, adjustmentsOf(form, undefined, records.data));
      guard.allowLeave();
      clearDraft();
      markFlowDone(true);
      toast('チェキを登録しました');
      navigate(`/cheki/${c.id}`, { replace: true, state: { created: true } });
    } catch (e) {
      setError(userMessage(e, '保存できませんでした。もう一度お試しください。'));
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
          defaultOpen={false}
          error={error}
          pending={create.pending}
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
  // 最初に読んだ内容（保存のあとに読み直しても、比べる元は変えない）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo(() => fromCheki(cheki), [cheki.id]);
  const draft = useDraft<ChekiFormValues>(`cheki-edit:${cheki.id}`, initial);
  const form = draft.value ?? initial;
  const dirty = !sameForm(form, initial);
  const guard = useLeaveGuard(dirty, { onDiscard: draft.clear });
  const records = useQuery((r) => r.activity.listRecords(), [], ['activity']);
  const update = useMutation((r, id: string, patch: Partial<NewCheki>, o: ChekiSaveOptions) => r.cheki.update(id, patch, o), ['cheki', 'activity']);
  const original: Original = { recordId: cheki.recordId, priceYen: cheki.priceYen };
  const [error, setError] = useState<string | null>(null);
  const setForm: SetForm = (fn) => draft.setValue((f) => fn(f ?? initial));

  const submit = async () => {
    if (!validDate(form.takenOn)) {
      setError('撮った日を入れてください。');
      return;
    }
    setError(null);
    try {
      const linked = records.data?.find((r) => r.id === form.recordId);
      const payload = await toPayload(form, idx, (id) => repos.directory.getMember(id), linked);
      await update.run(cheki.id, payload, adjustmentsOf(form, original, records.data));
      draft.clear();
      guard.allowLeave();
      toast('チェキの情報を保存しました');
      // 詳細から来たので1つ戻る（直接開いたときは詳細へ）
      if (tabNav) tabNav.back(`/cheki/${cheki.id}`);
      else navigate(`/cheki/${cheki.id}`, { replace: true });
    } catch (e) {
      setError(userMessage(e, '保存できませんでした。もう一度お試しください。'));
    }
  };

  return (
    <>
      <InfoForm
        form={form}
        setForm={setForm}
        records={records.data}
        original={original}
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
  original,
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
  /** 編集のとき、前に保存していたつながりと金額 */
  original?: Original;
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
  const price = priceChoices(form, original, records);
  // 兼任の人：撮った日にいたグループが2つ以上なら、どのグループのチェキかを選べる
  const firstMember = idx.member(form.memberIds[0]);
  const groupsThatDay = firstMember && validDate(form.takenOn) ? groupsOn(firstMember, form.takenOn) : [];
  const autoGroup = firstMember && validDate(form.takenOn) ? chekiGroupOf(firstMember, { ...form, groupId: '' }, linked) : '';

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
        {groupsThatDay.length >= 2 && firstMember && (
          <Select
            label={`${firstMember.name}のどのグループのチェキか`}
            hint="撮った日に、2つ以上のグループに所属していました。"
            options={groupsThatDay.map((g) => ({ value: g, label: idx.group(g)?.name ?? 'グループ' }))}
            value={form.groupId && groupsThatDay.includes(form.groupId) ? form.groupId : autoGroup}
            onValue={(v) => set('groupId', v)}
          />
        )}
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
            hint={linked ? '参戦記録につないだチェキの金額は、記録のチェキ代で数えます。' : '支出（チェキ）として集計に入ります。'}
          />
          {price.link && (
            <ToggleRow
              label="参戦記録のチェキ代に足す"
              description={
                price.add
                  ? `記録「${price.link.record.title}」のチェキ代 ${yen(price.link.record.chekiYen)} に ${yen(price.link.price)} を足して ${yen(price.link.record.chekiYen + price.link.price)} にします。`
                  : `記録「${price.link.record.title}」のチェキ代 ${yen(price.link.record.chekiYen)} に、この金額が入っているものとして数えます。${price.link.record.chekiYen === 0 ? '足さないと、この金額は集計に入りません。' : ''}`
              }
              checked={price.add}
              onChange={(v) => set('priceLink', v ? 'add' : 'keep')}
            />
          )}
          {price.unlink && (
            <ToggleRow
              label="前の参戦記録のチェキ代から引く"
              description={
                price.subtract
                  ? `記録「${price.unlink.record.title}」のチェキ代 ${yen(price.unlink.record.chekiYen)} から ${yen(price.unlink.price)} を引きます。`
                  : `記録「${price.unlink.record.title}」のチェキ代はそのまま。このチェキの金額は別の支出として数えるので、二重になることがあります。`
              }
              checked={price.subtract}
              onChange={(v) => set('priceUnlink', v ? 'subtract' : 'keep')}
            />
          )}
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
