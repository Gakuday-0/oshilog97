import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Button,
  ButtonRow,
  ChipGroup,
  Field,
  FormBody,
  FormGroup,
  Loading,
  NotFound,
  Screen,
  Select,
  Sheet,
  SubmitBar,
  TextArea,
  TextInput,
  YenInput,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { NewExpense } from '../../data/repositories';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { todayISO } from '../../domain/date';
import { EXPENSE_CATEGORIES } from '../../domain/aggregate';
import type { ExpenseCategory } from '../../domain/types';
import s from './activity.module.css';

/** 支出の入力（新しく記録する・直す・削除） */
export function ExpenseFormScreen() {
  const { expenseId } = useParams();
  const { data: existing, loading } = useQuery((r) => (expenseId ? r.activity.getExpense(expenseId) : Promise.resolve(undefined)), [expenseId]);
  if (expenseId && loading && !existing)
    return (
      <Screen title="支出を直す" back noTabBar>
        <Loading />
      </Screen>
    );
  if (expenseId && !existing)
    return (
      <Screen title="支出を直す" back noTabBar>
        <NotFound what="支出" />
      </Screen>
    );

  let initial: NewExpense;
  if (existing) {
    const { id: _id, createdAt: _c, ...rest } = existing;
    initial = rest;
  } else initial = { date: todayISO(), category: 'online', title: '', amountYen: 0, memo: '' };
  return <ExpenseForm key={expenseId ?? 'new'} expenseId={expenseId} initial={initial} />;
}

function ExpenseForm({ expenseId, initial }: { expenseId?: string; initial: NewExpense }) {
  const navigate = useNavigate();
  const toast = useToast();
  const dir = useDirectoryIndex();
  const [v, setV] = useState<NewExpense>(initial);
  const [tried, setTried] = useState(false);
  const [errors, setErrors] = useState<{ date?: string; title?: string; amount?: string }>({});
  const [confirm, setConfirm] = useState(false);
  const save = useMutation((r, input: NewExpense) => (expenseId ? r.activity.updateExpense(expenseId, input) : r.activity.createExpense(input)));
  const remove = useMutation((r, id: string) => r.activity.removeExpense(id));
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
  }, [v, tried]);

  const memberOptions = useMemo(
    () =>
      dir.members
        .filter((m) => (!v.groupId || m.groupId === v.groupId) && (m.status === 'active' || m.id === v.memberId))
        .map((m) => ({ value: m.id, label: `${m.name}（${dir.group(m.groupId)?.name ?? ''}）` })),
    [dir, v.groupId, v.memberId],
  );

  const submit = async () => {
    setTried(true);
    const e = validate(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await save.run({ ...v, title: v.title.trim() });
      toast(expenseId ? '支出を直しました' : '支出を記録しました');
      // 記録した月の支出管理へ（入力画面は履歴に残さない）
      navigate(`/activity/expenses?ym=${v.date.slice(0, 7)}`, { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : '保存できませんでした');
    }
  };

  return (
    <Screen title={expenseId ? '支出を直す' : '支出を記録'} back noTabBar>
      <FormBody onSubmit={submit}>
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
          <TextInput label="内容" required value={v.title} onValue={(x) => set('title', x)} error={errors.title} placeholder="例：通販：缶バッジ" />
          <YenInput label="金額" value={v.amountYen} onValue={(n) => set('amountYen', n)} />
          {errors.amount && (
            <p role="alert" className={s.fieldError}>
              {errors.amount}
            </p>
          )}
        </FormGroup>

        <FormGroup title="だれのため（任意）">
          <Select
            label="グループ"
            value={v.groupId ?? ''}
            placeholder="選ばない"
            options={dir.groups.map((g) => ({ value: g.id, label: g.name }))}
            onValue={(x) =>
              setV((cur) => ({
                ...cur,
                groupId: x || undefined,
                memberId: x && cur.memberId && dir.member(cur.memberId)?.groupId !== x ? undefined : cur.memberId,
              }))
            }
          />
          <Select label="メンバー" value={v.memberId ?? ''} placeholder="選ばない" options={memberOptions} onValue={(x) => set('memberId', x || undefined)} />
        </FormGroup>

        <FormGroup title="メモ">
          <TextArea label="メモ" value={v.memo} onValue={(x) => set('memo', x)} />
        </FormGroup>

        {expenseId && (
          <div style={{ marginTop: 'var(--sp-6)' }}>
            <Button variant="danger" icon="trash" block onClick={() => setConfirm(true)}>
              この支出を削除
            </Button>
          </div>
        )}

        <SubmitBar>
          <Button variant="secondary" onClick={() => navigate(-1)}>
            やめる
          </Button>
          <Button type="submit" disabled={save.pending}>
            {expenseId ? '保存する' : '記録する'}
          </Button>
        </SubmitBar>
      </FormBody>

      <Sheet open={confirm} title="支出を削除しますか" onClose={() => setConfirm(false)}>
        <p className={s.memo}>「{v.title || '（内容なし）'}」を削除します。</p>
        <div style={{ marginTop: 'var(--sp-4)' }}>
          <ButtonRow>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              やめる
            </Button>
            <Button
              variant="danger"
              disabled={remove.pending}
              onClick={async () => {
                if (!expenseId) return;
                await remove.run(expenseId);
                toast('支出を削除しました');
                navigate('/activity/expenses', { replace: true });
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
