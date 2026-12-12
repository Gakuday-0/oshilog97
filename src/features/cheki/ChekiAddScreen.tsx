import { useState, type ChangeEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Icon, Notice, Screen, placeholderSrc, useToast } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot, todayISO } from '../../domain/date';
import { fileToDataUrl } from '../../lib/platform';
import { DEFAULT_EDIT, markFlowDone, setDraft, setDraftForm, useChekiDraft, type ChekiCarry, type ChekiDraft } from './draftStore';
import { useAddFlowGuard } from './flowGuard';
import { Pad, Steps } from './parts';
import s from './cheki.module.css';

/** チェキを追加：撮影する／写真から選ぶ／見本の画像で試す */
export function ChekiAddScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  /** 「続けて追加」のときの、前のチェキの情報 */
  const carry = (location.state as { carry?: ChekiCarry } | null)?.carry;
  /** 参戦記録の詳細の「チェキをアルバムに追加」から来たとき：その記録につないで始める */
  const [params] = useSearchParams();
  const recordId = params.get('recordId') || undefined;
  const record = useQuery((r) => (recordId ? r.activity.getRecord(recordId) : Promise.resolve(undefined)), [recordId], ['activity']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 編集の画面から戻ってきたとき：前に選んだ画像がある
  const { draft: existing, loading: draftLoading } = useChekiDraft();
  const guard = useAddFlowGuard(!!existing || draftLoading);

  const toast = useToast();
  const start = async (image: string, source: ChekiDraft['source']) => {
    const next: ChekiDraft = { image, source, edit: { ...DEFAULT_EDIT } };
    // 続けて追加：前のチェキの情報で始める
    const keepCarry = carry ?? existing?.carry;
    if (keepCarry) next.carry = keepCarry;
    const fromRecord = recordId ?? existing?.recordId;
    if (fromRecord) next.recordId = fromRecord;
    // 新しく始めるときは、前の流れの入力欄を残さない（画像を選び直すだけなら入力は残す）
    if (!existing) setDraftForm(null);
    // 画像を端末に残し終えてから進む。残せないときも（容量など）、開いている間は続けられるので知らせて進む
    const ok = await setDraft(next);
    if (!ok) toast('画像を端末に一時保存できませんでした。登録するまでアプリを閉じないでください');
    markFlowDone(false);
    navigate('/cheki/new/edit');
  };

  const pickNative=async(source:'camera'|'library')=>{
    setBusy(true);setError(null);
    try{
      const {Camera,CameraSource,CameraResultType}=await import('@capacitor/camera');
      const image=await Camera.getPhoto({source:source==='camera'?CameraSource.Camera:CameraSource.Photos,resultType:CameraResultType.DataUrl,width:1600,height:1600,correctOrientation:true,quality:90});
      if(image.dataUrl)await start(image.dataUrl,source);
    }catch(e){if(!/cancel/i.test(String(e)))setError('写真を開けません。端末のアクセス許可を確認してください')}
    finally{setBusy(false)}
  };
  const onFile = (source: 'camera' | 'library') => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await start(await fileToDataUrl(file, 1600), source);
    } catch {
      setError('この画像は読み込めませんでした。別の写真を選んでください（iPhone の HEIC 形式など、読み込めない形式があります）。');
    } finally {
      setBusy(false);
    }
  };

  const trySample = () => {
    const seed = `placeholder:sample-${Date.now().toString(36)}`;
    const colors: Record<string, string> = { a: '#2A55D4', b: '#22A6D9' };
    const src = placeholderSrc({ imageKey: seed, memberIds: ['a', 'b'], takenOn: todayISO(), kind: 'two_shot' }, (id) => colors[id]);
    if(src)void fetch(src).then(r=>r.blob()).then(b=>fileToDataUrl(new File([b],'sample.svg',{type:b.type}),1600)).then(image=>start(image,'sample')).catch(()=>setError('見本を読み込めませんでした'));
  };

  return (
    <Screen title="チェキを追加" back noTabBar>
      <Steps current={1} />
      <Pad>
        <p className={s.lead}>チェキを写真に撮るか、端末の写真から選んでください。次の画面で向きや明るさ、切り抜く位置を調整できます。</p>
        {carry ? (
          <p className={s.carryNote} role="status">
            前のチェキの日付・会場・メンバー・参戦記録・イベント名を引き継ぎます。
          </p>
        ) : record.data ? (
          <p className={s.carryNote} role="status">
            この参戦記録につないで登録します。
            <span className={s.carryRecord}>
              <span className="num">{formatDateDot(record.data.date)}</span> {record.data.title}
            </span>
          </p>
        ) : null}
        <ul className={s.sources}>
          {existing && (
            <li>
              <button type="button" className={s.source} onClick={() => navigate('/cheki/new/edit')} disabled={busy}>
                <span className={s.sourceIcon}>
                  <Icon name="edit" />
                </span>
                <span className={s.sourceText}>
                  <span className={s.sourceTitle}>選んだ画像の編集に戻る</span>
                  <span className={s.sourceDesc}>前に選んだ画像で続けます。</span>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            </li>
          )}
          <li>
            <label className={s.source}>
              <input className={s.fileInput} type="file" accept="image/*" capture="environment" onClick={e=>{if(isNative()){e.preventDefault();void pickNative('camera')}}} onChange={onFile('camera')} disabled={busy} />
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
              <input className={s.fileInput} type="file" accept="image/*" onClick={e=>{if(isNative()){e.preventDefault();void pickNative('library')}}} onChange={onFile('library')} disabled={busy} />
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
            <button type="button" className={s.source} onClick={trySample} disabled={busy}>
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
        <Notice title="いまは端末の写真から登録できます" kind="info">
          撮影・写真の選択は、端末の標準の画面を使います。アプリのアルバムへ自動で取り込む機能はまだありません。
        </Notice>
      </Pad>
      {guard.element}
    </Screen>
  );
}

import {isNative} from '../../lib/platform';
