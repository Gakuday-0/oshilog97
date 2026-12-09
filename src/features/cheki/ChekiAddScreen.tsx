import { useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router';
import { chekiSrc, Icon, Notice, Screen } from '../../components';
import { todayISO } from '../../domain/date';
import { fileToDataUrl } from '../../lib/platform';
import { DEFAULT_EDIT, setDraft, type ChekiDraft } from './draftStore';
import { Pad, Steps } from './parts';
import s from './cheki.module.css';

/** チェキを追加：撮影する／写真から選ぶ／見本の画像で試す */
export function ChekiAddScreen() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = (image: string, source: ChekiDraft['source']) => {
    if (!setDraft({ image, source, edit: { ...DEFAULT_EDIT } })) {
      setError('画像が大きすぎて一時保存できませんでした。別の画像を選んでください。');
      return;
    }
    navigate('/cheki/new/edit');
  };

  const onFile = (source: 'camera' | 'library') => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      start(await fileToDataUrl(file, 1600), source);
    } catch {
      setError('この画像は読み込めませんでした。HEIC など、一部の形式にはまだ対応していません。');
    } finally {
      setBusy(false);
    }
  };

  const useSample = () => {
    const seed = `placeholder:sample-${Date.now().toString(36)}`;
    const colors: Record<string, string> = { a: '#2A55D4', b: '#22A6D9' };
    start(chekiSrc({ id: 'sample', image: seed, memberIds: ['a', 'b'], takenOn: todayISO(), kind: 'two_shot' }, (id) => colors[id]), 'sample');
  };

  return (
    <Screen title="チェキを追加" back noTabBar>
      <Steps current={1} />
      <Pad>
        <p className={s.lead}>チェキを写真に撮るか、端末の写真から選んでください。次の画面で向きや明るさを直せます。</p>
        <ul className={s.sources}>
          <li>
            <label className={s.source}>
              <input className={s.fileInput} type="file" accept="image/*" capture="environment" onChange={onFile('camera')} disabled={busy} />
              <span className={s.sourceIcon}>
                <Icon name="camera" />
              </span>
              <span className={s.sourceText}>
                <span className={s.sourceTitle}>撮影する</span>
                <span className={s.sourceDesc}>カメラでチェキを撮ります。明るい場所で、真上から撮るときれいに残せます。</span>
              </span>
              <Icon name="chevron" size={18} />
            </label>
          </li>
          <li>
            <label className={s.source}>
              <input className={s.fileInput} type="file" accept="image/*" onChange={onFile('library')} disabled={busy} />
              <span className={s.sourceIcon}>
                <Icon name="image" />
              </span>
              <span className={s.sourceText}>
                <span className={s.sourceTitle}>写真から選ぶ</span>
                <span className={s.sourceDesc}>すでに撮ってある写真を取り込みます。</span>
              </span>
              <Icon name="chevron" size={18} />
            </label>
          </li>
          <li>
            <button type="button" className={s.source} onClick={useSample} disabled={busy}>
              <span className={s.sourceIcon}>
                <Icon name="cheki" />
              </span>
              <span className={s.sourceText}>
                <span className={s.sourceTitle}>見本の画像で試す</span>
                <span className={s.sourceDesc}>写真がなくても、登録の流れを最後まで試せます（架空の絵）。</span>
              </span>
              <Icon name="chevron" size={18} />
            </button>
          </li>
        </ul>
        {busy && (
          <p className={s.status} role="status">
            画像を読み込み中…
          </p>
        )}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <Notice title="カメラはブラウザーの機能で代用しています">
          アプリのカメラ（Capacitor Camera）はまだ入れていません。いまは端末の「ファイルを選ぶ」画面を使います。iPhone・Android の実機で、撮影の画面が開くか、HEIC の写真や写真の向き（EXIF）、大きな画像が正しく扱えるかは未確認です。
        </Notice>
      </Pad>
    </Screen>
  );
}
