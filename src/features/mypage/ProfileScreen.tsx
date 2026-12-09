import { useEffect, useState } from 'react';
import {
  Button,
  ButtonRow,
  Field,
  FormBody,
  FormGroup,
  KeyValueList,
  Loading,
  Monogram,
  Notice,
  Screen,
  Section,
  Select,
  SubmitBar,
  TextArea,
  TextInput,
  useToast,
} from '../../components';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { PREFECTURES, prefectureName } from '../../domain/area';
import { formatDateDot, todayISO } from '../../domain/date';
import type { UserProfile } from '../../domain/types';
import { AVATAR_COLORS, otakuHistory } from './shared';
import s from './mypage.module.css';

export function ProfileScreen() {
  const { data: profile } = useQuery((r) => r.user.getProfile(), []);
  const [editing, setEditing] = useState(false);

  return (
    <Screen
      title="プロフィール"
      back
      noTabBar={editing}
      actions={
        !editing && profile ? (
          <Button variant="text" size="sm" onClick={() => setEditing(true)}>
            編集
          </Button>
        ) : undefined
      }
    >
      {!profile ? <Loading /> : editing ? <ProfileForm profile={profile} onDone={() => setEditing(false)} /> : <ProfileView profile={profile} onEdit={() => setEditing(true)} />}
    </Screen>
  );
}

function ProfileView({ profile, onEdit }: { profile: UserProfile; onEdit: () => void }) {
  const today = todayISO();
  const history = otakuHistory(profile.otakuSince, today);
  return (
    <>
      <div className={s.profile}>
        <Monogram name={profile.nickname || '？'} color={profile.avatarColor} size="xl" />
        <div className={s.profileText}>
          <p className={s.nickname}>{profile.nickname || '名前なし'}</p>
          {profile.handle && <p className={s.handle}>@{profile.handle}</p>}
        </div>
      </div>
      <Section title="基本情報" label="PROFILE">
        <KeyValueList
          items={[
            { k: 'ニックネーム', v: profile.nickname || '—' },
            { k: 'ユーザーID', v: profile.handle ? `@${profile.handle}` : '—' },
            { k: 'よく行く地域', v: profile.prefectureId ? prefectureName(profile.prefectureId) : '—' },
            { k: '推し活を始めた日', v: profile.otakuSince ? `${formatDateDot(profile.otakuSince, false)}${history ? `（${history}）` : ''}` : '—' },
            { k: 'ひとこと', v: profile.bio || '—' },
          ]}
        />
        <div className={s.actions}>
          <Button variant="secondary" icon="edit" block onClick={onEdit}>
            プロフィールを編集
          </Button>
        </div>
        <Notice title="プロフィールはこの端末の中だけに保存されます" kind="info">
          ほかの人に公開する機能はありません。アカウントを作ってほかの端末と同期する機能は未実装です。
        </Notice>
      </Section>
    </>
  );
}

function ProfileForm({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<UserProfile>(profile);
  const [error, setError] = useState<string>();
  const save = useMutation((r, p: UserProfile) => r.user.saveProfile(p));
  useEffect(() => setForm(profile), [profile]);
  const set = <K extends keyof UserProfile>(k: K, v: UserProfile[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const nickname = form.nickname.trim();
    if (!nickname) {
      setError('ニックネームを入れてください');
      return;
    }
    const handle = form.handle.trim().replace(/^@/, '');
    if (handle && !/^[a-zA-Z0-9_]{1,20}$/.test(handle)) {
      setError(undefined);
      toast('ユーザーIDは半角の英数字と _ で20字までです');
      return;
    }
    await save.run({ ...form, nickname, handle, bio: form.bio.trim() });
    toast('プロフィールを保存しました');
    onDone();
  };

  return (
    <FormBody onSubmit={submit}>
      <FormGroup title="名前">
        <TextInput label="ニックネーム" required value={form.nickname} maxLength={20} error={error} onValue={(v) => set('nickname', v)} autoComplete="nickname" />
        <TextInput label="ユーザーID" value={form.handle} maxLength={21} hint="半角の英数字と _（20字まで）" onValue={(v) => set('handle', v)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        <Field label="アイコンの色">
          <div className={s.colorGrid} role="radiogroup" aria-label="アイコンの色">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={form.avatarColor === c.value}
                aria-label={c.label}
                className={s.colorBtn}
                style={{ background: c.value, color: c.value === '#111111' ? '#fff' : '#111' }}
                onClick={() => set('avatarColor', c.value)}
              />
            ))}
          </div>
        </Field>
      </FormGroup>
      <FormGroup title="推し活">
        <Select
          label="よく行く地域"
          value={form.prefectureId ?? ''}
          placeholder="選ばない"
          options={PREFECTURES.map((p) => ({ value: p.id, label: p.name }))}
          onValue={(v) => set('prefectureId', v || undefined)}
        />
        <TextInput label="推し活を始めた日" type="date" value={form.otakuSince ?? ''} max={todayISO()} onValue={(v) => set('otakuSince', v || undefined)} />
        <TextArea label="ひとこと" value={form.bio} maxLength={100} hint="100字まで" onValue={(v) => set('bio', v)} />
      </FormGroup>
      <SubmitBar>
        <ButtonRow>
          <Button variant="secondary" onClick={onDone}>
            やめる
          </Button>
          <Button type="submit" disabled={save.pending}>
            保存する
          </Button>
        </ButtonRow>
      </SubmitBar>
    </FormBody>
  );
}
