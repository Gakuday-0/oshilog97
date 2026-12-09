import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  Button,
  ButtonRow,
  ChipGroup,
  ErrorState,
  Field,
  FormBody,
  FormGroup,
  Icon,
  Loading,
  Notice,
  NotFound,
  Screen,
  Select,
  Sheet,
  SubmitBar,
  TextArea,
  TextInput,
  YenInput,
  useLeaveGuard,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { NewExpense } from '../../data/repositories';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { useDraft } from '../../hooks/useDraft';
import { DraftConflict } from '../shared/DraftConflict';
import { userMessage } from '../../data/errors';
import { useTabNav } from '../../app/TabNav';
import { todayISO } from '../../domain/date';
import { EXPENSE_CATEGORIES, overlapsRecord } from '../../domain/aggregate';
import { isCurrentMemberOf, wasMemberOf } from '../../domain/member';
import type { ExpenseCategory } from '../../domain/types';
import { GroupPicker } from './pickers';
import s from './activity.module.css';

/** 支出の入力（新しく記録する・編集する・削除） */
export function ExpenseFormScreen() {
  const { expenseId } = useParams();
  const [gen, setGen] = useState(0);
  const existing = useQuery((r) => (expenseId ? r.activity.getExpense(expenseId) : Promise.resolve(undefined)), [expenseId], ['activity']);
  const title = expenseId ? '支出を編集' : '支出を記録';
  if (expenseId && !existing.data)
    return (
      <Screen title={title} back noTabBar>
        {existing.loading ? <Loading /> : existing.error ? <ErrorState what="支出" error={existing.error} onRetry={existing.reload} /> : <NotFound what="支出" />}
      </Screen>
    );

  let initial: NewExpense;
  if (existing.data) {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = existing.data;
    initial = rest;
  } else initial = { date: todayISO(), category: 'online', title: '', amountYen: 0, memo: '' };
  const base = existing.data ? (existing.data.updatedAt ?? existing.data.createdAt) : undefined;
  return <ExpenseForm key={`${expenseId ?? 'new'}:${gen}`} expenseId={expenseId} title={title} initial={initial} base={base} onReset={() => setGen((n) => n + 1)} />;
}

/** 参戦記録と重なりそうなときの言い方 */
const OVERLAP_WORD: Partial<Record<ExpenseCategory, string>> = { ticket: 'チケット代', cheki: 'チェキ代', goods: '物販の金額', transport: '交通費' };

function ExpenseForm({ expenseId, title, initial, base, onReset }: { expenseId?: string; title: string; initial: NewExpense; base?: string; onReset: () => void }) {
  const navigate = useNavigate();
  const tabNav = useTabNav();
  const toast = useToast();
  const dir = useDirectoryIndex();
  // 入力の途中で離れても、戻れば続きから（保存・破棄で消す）
  const draft = useDraft<NewExpense>(expenseId ? `expense:${expenseId}` : 'expense:new', initial, base);
  const v = draft.value ?? initial;
  const setV = draft.setValue;
  const initialJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = JSON.stringify(v) !== initialJson;
  const guard = useLeaveGuard(dirty, { onDiscard: draft.clear });
  const clearDraft = draft.clear;
  useEffect(() => {
    if (!dirty) clearDraft();
  }, [dirty, clearDraft]);

  const [tried, setTried] = useState(false);
  const [errors, setErrors] = useState<{ date?: string; title?: string; amount?: string }>({});
  const [confirm, setConfirm] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const closeConfirm = useCallback(() => setConfirm(false), []);
  const closeGroup = useCallback(() => setGroupOpen(false), []);
  const save = useMutation(
    (r, input: NewExpense, ifUpdatedAt?: string) => (expenseId ? r.activity.updateExpense(expenseId, input, { ifUpdatedAt }) : r.activity.createExpense(input)),
    ['activity'],
  );
  const remove = useMutation((r, id: string) => r.activity.removeExpense(id), ['activity']);
  const set = <K extends keyof NewExpense>(k: K, val: NewExpense[K]) => setV((x) => ({ ...x, [k]: val }));

  const validate = (x: NewExpense) => {
    const e: typeof errors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date)) e.date = '日付を入れてください';
    if (!x.title.trim()) e.title = '内容を入れてください';
    if (!(x.amountYen > 0)) e.amount = '金額を入れてください';
    return e;
  };
  useEffect(() => {
    if (tried) setErrors(validate(v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(v), tried]);

  /* ---- 同じ日の参戦記録・アルバムと二重にならないか ---- */
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(v.date);
  const sameDay = useQuery(
    async (r) => {
      if (!validDate) return { records: [], chekis: [] };
      const [records, chekis] = await Promise.all([r.activity.listRecords({ from: v.date, to: v.date }), r.cheki.list({ month: v.date.slice(0, 7), unlinked: true })]);
      return { records, chekis: chekis.filter((c) => c.takenOn === v.date && (c.priceYen ?? 0) > 0) };
    },
    [v.date, validDate],
    ['activity', 'cheki'],
  );
  const overlap = sameDay.data ? overlapsRecord(sameDay.data.records, v.date, v.category) : undefined;
  const albumOverlap = v.category === 'cheki' ? (sameDay.data?.chekis.length ?? 0) : 0;

  /* ---- だれのため ---- */
  const memberList = useQuery(
    async (r) => {
      if (!v.groupId) return [];
      const list = await r.directory.listMembers({ groupId: v.groupId, includeGraduated: true });
      dir.prime({ members: list });
      return list;
    },
    [v.groupId],
    ['directory'],
  );
  const memberOptions = useMemo(() => {
    const list = (memberList.data ?? []).filter((m) => (v.groupId && isCurrentMemberOf(m, v.groupId)) || m.id === v.memberId);
    const opts = list.map((m) => ({ value: m.id, label: m.name }));
    // グループを選ばずに入っていたメンバー（前の記録）も、外せるように出す
    const cur = dir.member(v.memberId);
    if (cur && !opts.some((o) => o.value === cur.id)) opts.unshift({ value: cur.id, label: cur.name });
    return opts;
  }, [memberList.data, v.groupId, v.memberId, dir]);
  const groupName = v.groupId ? (dir.group(v.groupId)?.name ?? 'グループ') : undefined;
  const setGroup = (ids: string[]) =>
    setV((cur) => {
      const gid = ids[0];
      const m = dir.member(cur.memberId);
      return { ...cur, groupId: gid, memberId: gid && m && !wasMemberOf(m, gid) ? undefined : cur.memberId };
    });

  const done = (ym: string) => {
    draft.clear();
    guard.allowLeave();
    // 記録した月の支出管理へ（入力画面は履歴に残さない）
    navigate(`/activity/expenses?ym=${ym}`, { replace: true });
  };
  // 保存を2回押しても、1件だけ作る
  const submitting = useRef(false);
  const submit = async () => {
    if (submitting.current) return;
    setTried(true);
    const e = validate(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    submitting.current = true;
    try {
      await save.run({ ...v, title: v.title.trim() }, draft.base);
      toast(expenseId ? '保存しました' : '支出を記録しました');
      done(v.date.slice(0, 7));
    } catch (err) {
      submitting.current = false;
      toast(userMessage(err, '保存できませんでした。もう一度お試しください'));
    }
  };
  const cancel = () => {
    if (tabNav) tabNav.back('/activity/expenses');
    else navigate('/activity/expenses');
  };

  return (
    <Screen title={title} back noTabBar>
      <FormBody onSubmit={submit}>
        {draft.saveFailed && <Notice kind="info" title="入力の続きを端末に覚えられません">端末の空きが足りません。このまま保存すれば記録は残ります。</Notice>}
        {draft.conflict && dirty && <DraftConflict what="この支出" onTakeSaved={draft.takeSaved} onKeepDraft={draft.keepDraft} />}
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

        <FormGroup title="支出">
          <TextInput label="日付" type="date" required value={v.date} onValue={(x) => set('date', x)} error={errors.date} />
          <Field label="分類">
            <ChipGroup<ExpenseCategory>
              wrap
              label="分類"
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
              value={v.category}
              onChange={(c) => set('category', c)}
            />
          </Field>
          {overlap && (
            <Notice kind="info" title="二重に記録していませんか">
              この日の参戦記録「<Link className={s.textLink} to={`/activity/records/${overlap.id}`}>
                {overlap.title}
              </Link>」に{OVERLAP_WORD[v.category]}が入っています。二重に記録しないでください。
            </Notice>
          )}
          {!overlap && albumOverlap > 0 && (
            <Notice kind="info" title="二重に記録していませんか">
              この日のアルバムのチェキ（{albumOverlap}枚）に金額が入っていて、支出に数えています。二重に記録しないでください。
            </Notice>
          )}
          <TextInput label="内容" required value={v.title} onValue={(x) => set('title', x)} error={errors.title} placeholder="例：通販：缶バッジ" />
          <YenInput label="金額" required value={v.amountYen} onValue={(n) => set('amountYen', n)} error={errors.amount} />
        </FormGroup>

        <FormGroup title="だれのため（任意）">
          <Field label="グループ">
            <button type="button" className={s.pickField} onClick={() => setGroupOpen(true)} aria-haspopup="dialog" aria-label={`グループ：${groupName ?? '選ばない'}`}>
              <span className={s.pickFieldValue} data-empty={groupName ? undefined : ''}>
                {groupName ?? '選ばない'}
              </span>
              <span className={s.pickFieldAction}>
                {groupName ? '変える' : '選ぶ'}
                <Icon name="chevron" size={16} />
              </span>
            </button>
          </Field>
          {v.groupId || v.memberId ? (
            <Select label="メンバー" value={v.memberId ?? ''} placeholder="選ばない" options={memberOptions} onValue={(x) => set('memberId', x || undefined)} />
          ) : (
            <p className={s.memberHint}>グループを選ぶと、メンバーも選べます。</p>
          )}
        </FormGroup>

        <FormGroup title="メモ">
          <TextArea label="メモ" value={v.memo} onValue={(x) => set('memo', x)} />
        </FormGroup>

        {expenseId && (
          <div className={s.deleteArea}>
            <Button variant="danger" icon="trash" block onClick={() => setConfirm(true)}>
              この支出を削除
            </Button>
          </div>
        )}

        <SubmitBar>
          <Button variant="secondary" onClick={cancel}>
            やめる
          </Button>
          <Button type="submit" disabled={save.pending}>
            {expenseId ? '保存する' : '記録する'}
          </Button>
        </SubmitBar>
      </FormBody>

      <GroupPicker open={groupOpen} onClose={closeGroup} title="グループを選ぶ" multi={false} value={v.groupId ? [v.groupId] : []} onChange={setGroup} />

      <Sheet open={confirm} title="支出を削除しますか" onClose={closeConfirm}>
        <p className={s.memo}>「{v.title || '（内容なし）'}」を削除します。</p>
        <div className={s.sheetActions}>
          <ButtonRow>
            <Button variant="secondary" onClick={closeConfirm}>
              やめる
            </Button>
            <Button
              variant="danger"
              disabled={remove.pending}
              onClick={async () => {
                if (!expenseId) return;
                try {
                  await remove.run(expenseId);
                  toast('支出を削除しました');
                  done(initial.date.slice(0, 7));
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
      {guard.element}
    </Screen>
  );
}
