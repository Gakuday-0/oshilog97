import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Button,
  ChipGroup,
  EmptyState,
  Field,
  FormBody,
  FormGroup,
  LinkButton,
  Loading,
  NotFound,
  Screen,
  Select,
  SubmitBar,
  TextArea,
  TextInput,
  useToast,
  YenInput,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { NewCheki } from '../../data/repositories';
import { StorageFullError } from '../../data/errors';
import { formatDateDot, todayISO } from '../../domain/date';
import type { Cheki, ChekiKind } from '../../domain/types';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { clearDraft, getDraft } from './draftStore';
import { CHEKI_KINDS } from './labels';
import { MemberPicker } from './MemberPicker';
import { ChekiView, Steps } from './parts';
import s from './cheki.module.css';

interface FormState {
  memberIds: string[];
  takenOn: string;
  recordId: string;
  eventName: string;
  venueId: string;
  kind: ChekiKind;
  priceYen: number;
  tags: string;
  memo: string;
}

const EMPTY: FormState = { memberIds: [], takenOn: '', recordId: '', eventName: '', venueId: '', kind: 'two_shot', priceYen: 0, tags: '', memo: '' };

function fromCheki(c: Cheki): FormState {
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
  };
}

/** チェキの情報（新しく登録する／登録したものを直す） */
export function ChekiInfoFormScreen() {
  const { chekiId } = useParams();
  const isEdit = !!chekiId;
  const navigate = useNavigate();
  const toast = useToast();
  const idx = useDirectoryIndex();
  const draft = useMemo(() => (isEdit ? null : getDraft()), [isEdit]);
  const { data: existing, loading } = useQuery((r) => (chekiId ? r.cheki.get(chekiId) : Promise.resolve(undefined)), [chekiId]);
  const { data: records } = useQuery((r) => r.activity.listRecords(), []);
  const create = useMutation((r, input: NewCheki) => r.cheki.create(input));
  const update = useMutation((r, id: string, patch: Partial<NewCheki>) => r.cheki.update(id, patch));

  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 最初の値（直すとき：登録した内容／新しいとき：今日。今日の参戦記録があればつなぐ）
  useEffect(() => {
    if (form) return;
    if (isEdit) {
      if (existing) setForm(fromCheki(existing));
      return;
    }
    if (!records) return;
    const today = todayISO();
    const rec = records.find((r) => r.date === today);
    setForm({ ...EMPTY, takenOn: today, recordId: rec?.id ?? '', eventName: rec?.title ?? '', venueId: rec?.venueId ?? '', memberIds: rec?.memberIds.slice(0, 1) ?? [] });
  }, [form, isEdit, existing, records]);

  const title = isEdit ? 'チェキの情報を直す' : 'チェキの情報';

  if (!isEdit && !draft) {
    return (
      <Screen title={title} back noTabBar>
        <EmptyState title="登録する画像がありません" body="最初から追加してください。" action={<LinkButton to="/cheki/new">チェキを追加</LinkButton>} />
      </Screen>
    );
  }
  if (isEdit && !existing) {
    return (
      <Screen title={title} back noTabBar>
        {loading ? <Loading /> : <NotFound what="チェキ" />}
      </Screen>
    );
  }
  if (!form) {
    return (
      <Screen title={title} back noTabBar>
        <Loading />
      </Screen>
    );
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const pickRecord = (id: string) => {
    const r = records?.find((x) => x.id === id);
    setForm((f) =>
      f
        ? {
            ...f,
            recordId: id,
            ...(r ? { takenOn: r.date, eventName: r.title, venueId: r.venueId ?? '', memberIds: f.memberIds.length ? f.memberIds : r.memberIds.slice(0, 1) } : {}),
          }
        : f,
    );
  };

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.takenOn)) {
      setError('撮った日を入れてください。');
      return;
    }
    setError(null);
    const payload = {
      memberIds: form.memberIds,
      groupId: idx.member(form.memberIds[0])?.groupId,
      takenOn: form.takenOn,
      eventName: form.eventName.trim(),
      venueId: form.venueId || undefined,
      recordId: form.recordId || undefined,
      kind: form.kind,
      priceYen: form.priceYen || undefined,
      memo: form.memo.trim(),
      tags: form.tags.split(/[、,，\s]+/).map((t) => t.trim()).filter(Boolean),
    };
    try {
      if (isEdit && existing) {
        await update.run(existing.id, payload);
        toast('チェキの情報を保存しました');
        // 詳細から来たので1つ戻る（直接開いたときは詳細へ）
        if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
        else navigate(`/cheki/${existing.id}`, { replace: true });
      } else if (draft) {
        const image = draft.result?.image ?? draft.image;
        const edit = draft.result ? draft.result.edit : draft.edit;
        const c = await create.run({ ...payload, image, edit });
        clearDraft();
        toast('チェキを登録しました');
        navigate(`/cheki/${c.id}`, { replace: true, state: { created: true } });
      }
    } catch (e) {
      setError(e instanceof StorageFullError ? e.message : '保存できませんでした。もう一度お試しください。');
    }
  };

  const previewCheki: Cheki | undefined = isEdit
    ? existing
    : draft
      ? { id: 'draft', image: draft.result?.image ?? draft.image, edit: draft.result ? draft.result.edit : draft.edit, memberIds: form.memberIds, takenOn: form.takenOn, eventName: '', kind: form.kind, memo: '', tags: [], createdAt: '' }
      : undefined;

  const recordOptions = (records ?? []).map((r) => ({ value: r.id, label: `${formatDateDot(r.date, false)} ${r.title}` }));
  const venueOptions = idx.venues.map((v) => ({ value: v.id, label: v.name }));
  const pending = create.pending || update.pending;

  return (
    <Screen title={title} back noTabBar>
      {!isEdit && <Steps current={3} />}
      <FormBody onSubmit={submit}>
        {previewCheki && (
          <div className={s.preview}>
            <ChekiView cheki={previewCheki} colorOf={idx.colorOf} size="sm" alt="登録するチェキの画像" />
            <p className={s.previewText}>
              {isEdit ? '画像はそのままで、情報だけを直します。' : '日付とメンバーを入れておくと、アルバムの「メンバー別」や推し活の記録とつながります。'}
            </p>
          </div>
        )}
        <FormGroup title="だれと・いつ">
          <MemberPicker idx={idx} value={form.memberIds} onChange={(ids) => set('memberIds', ids)} />
          <TextInput label="撮った日" type="date" required value={form.takenOn} onValue={(v) => set('takenOn', v)} error={error && !form.takenOn ? error : undefined} />
          <Field label="種類">
            <ChipGroup label="チェキの種類" options={CHEKI_KINDS} value={form.kind} onChange={(v) => set('kind', v)} wrap />
          </Field>
        </FormGroup>
        <FormGroup title="どこで">
          <Select
            label="参戦記録とつなぐ"
            hint="選ぶと、日付・イベント名・会場が入ります。"
            placeholder="つながない"
            options={recordOptions}
            value={form.recordId}
            onValue={pickRecord}
          />
          <TextInput label="イベント名" value={form.eventName} onValue={(v) => set('eventName', v)} placeholder="例：定期公演 vol.36" />
          <Select label="会場" placeholder="選ばない" options={venueOptions} value={form.venueId} onValue={(v) => set('venueId', v)} />
        </FormGroup>
        <FormGroup title="メモ">
          <YenInput label="金額（1枚）" value={form.priceYen} onValue={(n) => set('priceYen', n)} hint="推し活の支出には、参戦記録のチェキ代で数えます（ここは記録用）。" />
          <TextInput label="タグ" value={form.tags} onValue={(v) => set('tags', v)} placeholder="例：冬衣装、生誕祭" hint="「、」で区切ると複数つけられます。" />
          <TextArea label="メモ" value={form.memo} onValue={(v) => set('memo', v)} placeholder="話したこと、書いてもらった言葉など" />
        </FormGroup>
        {error && form.takenOn && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <SubmitBar>
          <Button type="submit" disabled={pending}>
            {pending ? '保存中…' : isEdit ? '保存する' : '登録する'}
          </Button>
        </SubmitBar>
      </FormBody>
    </Screen>
  );
}
