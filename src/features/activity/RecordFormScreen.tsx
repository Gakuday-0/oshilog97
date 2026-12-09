import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Button,
  FormBody,
  FormGroup,
  Loading,
  MultiChips,
  NotFound,
  Screen,
  Select,
  Stepper,
  SubmitBar,
  TextArea,
  TextInput,
  YenInput,
  Field,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import type { NewRecord } from '../../data/repositories';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { todayISO } from '../../domain/date';
import { yen } from '../../domain/format';
import s from './activity.module.css';

const OTHER_VENUE = '__other__';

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
    chekiYen: 0,
    goodsYen: 0,
    transportYen: 0,
    otherYen: 0,
    memo: '',
  };
}

/** 参戦記録の入力（新しく記録する・直す） */
export function RecordFormScreen() {
  const { recordId } = useParams();
  const editing = !!recordId;
  const [params] = useSearchParams();
  const { data: existing, loading } = useQuery((r) => (recordId ? r.activity.getRecord(recordId) : Promise.resolve(undefined)), [recordId]);

  if (editing && loading && !existing)
    return (
      <Screen title="参戦記録を直す" back noTabBar>
        <Loading />
      </Screen>
    );
  if (editing && !existing)
    return (
      <Screen title="参戦記録を直す" back noTabBar>
        <NotFound what="参戦記録" />
      </Screen>
    );

  const dateParam = params.get('date');
  let initial: NewRecord;
  if (existing) {
    const { id: _id, createdAt: _c, ...rest } = existing;
    initial = rest;
  } else initial = emptyRecord(dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayISO());
  return <RecordForm key={recordId ?? 'new'} recordId={recordId} initial={initial} />;
}

function RecordForm({ recordId, initial }: { recordId?: string; initial: NewRecord }) {
  const navigate = useNavigate();
  const toast = useToast();
  const dir = useDirectoryIndex();
  const [v, setV] = useState<NewRecord>(initial);
  const [venueMode, setVenueMode] = useState<string>(initial.venueId ?? (initial.venueName ? OTHER_VENUE : ''));
  const [errors, setErrors] = useState<{ date?: string; title?: string }>({});
  const [tried, setTried] = useState(false);
  const save = useMutation((r, input: NewRecord) => (recordId ? r.activity.updateRecord(recordId, input) : r.activity.createRecord(input)));

  const set = <K extends keyof NewRecord>(k: K, val: NewRecord[K]) => setV((x) => ({ ...x, [k]: val }));
  const total = v.ticketYen + v.chekiYen + v.goodsYen + v.transportYen + v.otherYen;

  // 選んだグループのメンバー（卒業した人は出さない）
  const memberOptions = useMemo(
    () =>
      dir.members
        .filter((m) => v.groupIds.includes(m.groupId) && (m.status === 'active' || v.memberIds.includes(m.id)))
        .map((m) => ({ value: m.id, label: m.name.replace(/\s+/g, ''), swatch: m.color.hex })),
    [dir.members, v.groupIds, v.memberIds],
  );
  // グループを外したら、そのグループのメンバーも外す
  useEffect(() => {
    const ok = new Set(dir.members.filter((m) => v.groupIds.includes(m.groupId)).map((m) => m.id));
    if (dir.ready && v.memberIds.some((id) => !ok.has(id)))
      set(
        'memberIds',
        v.memberIds.filter((id) => ok.has(id)),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.groupIds, dir.ready]);

  const validate = (x: NewRecord) => {
    const e: typeof errors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date)) e.date = '日付を入れてください';
    if (!x.title.trim()) e.title = 'イベント名を入れてください';
    return e;
  };
  useEffect(() => {
    if (tried) setErrors(validate(v));
  }, [v, tried]);

  const submit = async () => {
    setTried(true);
    const e = validate(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    const input: NewRecord = {
      ...v,
      title: v.title.trim(),
      venueId: venueMode && venueMode !== OTHER_VENUE ? venueMode : undefined,
      venueName: venueMode === OTHER_VENUE ? v.venueName?.trim() || undefined : undefined,
    };
    try {
      const saved = await save.run(input);
      toast(recordId ? '記録を直しました' : '参戦を記録しました');
      navigate(`/activity/records/${saved.id}`, { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : '保存できませんでした');
    }
  };

  const venueOptions = [...dir.venues.map((x) => ({ value: x.id, label: x.name })), { value: OTHER_VENUE, label: '名鑑にない会場（手で入れる）' }];

  return (
    <Screen title={recordId ? '参戦記録を直す' : '参戦を記録'} back noTabBar>
      <FormBody onSubmit={submit}>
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
          <Select label="会場" value={venueMode} placeholder="選ばない" options={venueOptions} onValue={setVenueMode} />
          {venueMode === OTHER_VENUE && (
            <TextInput label="会場の名前" value={v.venueName ?? ''} onValue={(x) => set('venueName', x)} placeholder="例：〇〇ホール" />
          )}
        </FormGroup>

        <FormGroup title="出演・推したメンバー">
          <Field label="出演したグループ" hint="複数選べます">
            <MultiChips
              label="出演したグループ"
              options={dir.groups.map((g) => ({ value: g.id, label: g.name }))}
              values={v.groupIds}
              onChange={(ids) => set('groupIds', ids)}
            />
          </Field>
          <Field label="推したメンバー" hint="先頭に選んだ人に、集計のチェキ枚数が付きます">
            {memberOptions.length ? (
              <MultiChips label="推したメンバー" options={memberOptions} values={v.memberIds} onChange={(ids) => set('memberIds', ids)} />
            ) : (
              <p className={s.memberHint}>先にグループを選ぶと、メンバーが出ます。</p>
            )}
          </Field>
        </FormGroup>

        <FormGroup title="使ったお金・チェキ">
          <YenInput label="チケット" value={v.ticketYen} onValue={(n) => set('ticketYen', n)} />
          <Stepper label="チェキの枚数" value={v.chekiCount} onValue={(n) => set('chekiCount', n)} unit="枚" />
          <YenInput
            label="チェキ代（合計）"
            value={v.chekiYen}
            onValue={(n) => set('chekiYen', n)}
            hint={v.chekiCount > 0 && v.chekiYen > 0 ? `1枚あたり ${yen(v.chekiYen / v.chekiCount)}` : undefined}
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
          <Button variant="secondary" onClick={() => navigate(-1)}>
            やめる
          </Button>
          <Button type="submit" disabled={save.pending}>
            {recordId ? '保存する' : '記録する'}
          </Button>
        </SubmitBar>
      </FormBody>
    </Screen>
  );
}
