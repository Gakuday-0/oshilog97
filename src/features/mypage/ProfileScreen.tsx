import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTabNav } from '../../app/TabNav';
import {
  Badge,
  Button,
  Field,
  FormBody,
  FormGroup,
  KeyValueList,
  Monogram,
  Notice,
  QueryView,
  Screen,
  Section,
  Select,
  SubmitBar,
  TextArea,
  TextInput,
  useLeaveGuard,
  useToast,
} from '../../components';
import { useRegion } from '../../app/region';
import { useMutation, useQuery } from '../../data/RepositoryProvider';
import { readableOn } from '../../design/themes';
import { prefectureName } from '../../domain/area';
import { formatDateDot, todayISO } from '../../domain/date';
import type { UserProfile } from '../../domain/types';
import { hasDraft as hasDraftOf, useDraft } from '../../hooks/useDraft';
import { AVATAR_COLORS, otakuHistory } from './shared';
import s from './mypage.module.css';

/** 入力途中のプロフィールの保存場所（useDraft のキー） */
const DRAFT_KEY = 'profile';
/** 保存していない入力の続きがあるか（あれば編集の画面から始める） */
const hasDraft = () => hasDraftOf(DRAFT_KEY);

export function ProfileScreen() {
  const q = useQuery((r) => r.user.getProfile(), [], ['profile']);
  const navigate = useNavigate();
  const edit = () => navigate('/mypage/profile/edit');
  const [resume] = useState(hasDraft);

  return (
    <Screen
      title="プロフィール"
      back
      actions={
        q.data ? (
          <Button variant="text" onClick={edit}>
            編集する
          </Button>
        ) : undefined
      }
    >
      {resume && (
        <Notice kind="info" title="保存していない入力の続きがあります">
          <Button variant="text" onClick={edit}>
            続きを入力する
          </Button>
        </Notice>
      )}
      <QueryView state={q} what="プロフィール">
        {(profile) => <ProfileView profile={profile} onEdit={edit} />}
      </QueryView>
    </Screen>
  );
}

/** プロフィールの編集（下のタブを出さない別の画面） */
export function ProfileEditScreen() {
  const q = useQuery((r) => r.user.getProfile(), [], ['profile']);
  const navigate = useNavigate();
  const tabNav = useTabNav();
  const leave = () => (tabNav ? tabNav.back('/mypage/profile') : navigate('/mypage/profile', { replace: true }));
  return (
    <Screen title="プロフィールを編集" back="/mypage/profile">
      <QueryView state={q} what="プロフィール">
        {(profile) => <ProfileForm profile={profile} onDone={leave} />}
      </QueryView>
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
          <p className={s.nameLine}>
            <span className={s.nickname}>{profile.nickname || '名前なし'}</span>
            {profile.isSample && <Badge tone="muted">見本</Badge>}
          </p>
          {profile.handle && <p className={s.handle}>@{profile.handle}</p>}
        </div>
      </div>
      {profile.isSample && (
        <div className={s.pad}>
          <Notice kind="info" title="見本のプロフィールです">
            あなたの情報ではありません。編集すると自分のプロフィールになります。
          </Notice>
        </div>
      )}
      <Section title="基本情報">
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
            プロフィールを編集する
          </Button>
        </div>
        <Notice title="プロフィールはこの端末の中だけに保存されます" kind="info">
          ほかの人には公開されません。ほかの端末との同期は、まだできません。
        </Notice>
      </Section>
    </>
  );
}

/** 比べる項目（入力の途中で変わったか） */
function sameProfile(a: UserProfile, b: UserProfile): boolean {
  return (
    a.nickname === b.nickname &&
    a.handle === b.handle &&
    a.bio === b.bio &&
    (a.prefectureId ?? '') === (b.prefectureId ?? '') &&
    (a.otakuSince ?? '') === (b.otakuSince ?? '') &&
    a.avatarColor === b.avatarColor
  );
}

function ProfileForm({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const toast = useToast();
  const { prefectures } = useRegion();
  const draft = useDraft<UserProfile>(DRAFT_KEY, profile);
  const form = draft.value ?? profile;
  const [nameError, setNameError] = useState<string>();
  const [handleError, setHandleError] = useState<string>();
  const save = useMutation((r, p: UserProfile) => r.user.saveProfile(p), ['profile']);
  const dirty = !sameProfile(form, profile);
  const guard = useLeaveGuard(dirty, { onDiscard: draft.clear });
  const set = <K extends keyof UserProfile>(k: K, v: UserProfile[K]) => draft.setValue((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const nickname = form.nickname.trim();
    const handle = form.handle.trim().replace(/^@/, '');
    const nErr = nickname ? undefined : 'ニックネームを入れてください';
    const hErr = !handle || /^[a-zA-Z0-9_]{1,20}$/.test(handle) ? undefined : '半角の英数字と _ で、20字までにしてください';
    setNameError(nErr);
    setHandleError(hErr);
    if (nErr || hErr) return;
    try {
      await save.run({ ...form, nickname, handle, bio: form.bio.trim() });
    } catch {
      toast('保存できませんでした。もう一度お試しください');
      return;
    }
    draft.clear();
    guard.allowLeave();
    toast('プロフィールを保存しました');
    onDone();
  };

  // やめる：変更があれば、離れる前の確認が出る（捨てると続きも消える）
  const cancel = onDone;

  return (
    <FormBody onSubmit={submit}>
      {guard.element}
      {draft.restored && <Notice kind="info" title="保存していない入力の続きです" />}
      {draft.saveFailed && <Notice kind="info" title="入力の続きを端末に覚えられません">端末の空きが足りません。このまま保存すれば記録は残ります。</Notice>}

      {profile.isSample && !draft.restored && (
        <Notice kind="info" title="見本のプロフィールを書きかえます">
          保存すると、あなたのプロフィールになります。
        </Notice>
      )}
      <FormGroup title="名前">
        <TextInput label="ニックネーム" required value={form.nickname} maxLength={20} error={nameError} onValue={(v) => set('nickname', v)} autoComplete="nickname" />
        <TextInput
          label="ユーザーID"
          value={form.handle}
          maxLength={21}
          hint="半角の英数字と _（20字まで）"
          error={handleError}
          onValue={(v) => set('handle', v)}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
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
                style={{ background: c.value, color: readableOn(c.value) }}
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
          options={prefectures.map((p) => ({ value: p.id, label: p.name }))}
          onValue={(v) => set('prefectureId', v || undefined)}
        />
        <TextInput label="推し活を始めた日" type="date" value={form.otakuSince ?? ''} max={todayISO()} onValue={(v) => set('otakuSince', v || undefined)} />
        <TextArea label="ひとこと" value={form.bio} maxLength={100} hint="100字まで" onValue={(v) => set('bio', v)} />
      </FormGroup>
      <SubmitBar>
        <Button variant="secondary" onClick={cancel}>
          やめる
        </Button>
        <Button type="submit" disabled={save.pending}>
          保存する
        </Button>
      </SubmitBar>
    </FormBody>
  );
}
