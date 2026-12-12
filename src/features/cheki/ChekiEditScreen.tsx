import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button, ChipGroup, EmptyState, LinkButton, Loading, Notice, Screen, SubmitBar, useToast } from '../../components';
import type { ChekiEdit } from '../../domain/types';
import { DEFAULT_EDIT, saveDraftEdit, setDraft, useChekiDraft } from './draftStore';
import { useAddFlowGuard, useLeaveFinishedFlow } from './flowGuard';
import { bakeEdit, cropBox, filterCss, loadForCanvas, panOffset, pannable, renderEdited, supportsCanvasFilter, type Loaded } from './imageTools';
import { Pad, Steps } from './parts';
import s from './cheki.module.css';

const CROPS: { value: ChekiEdit['crop']; label: string }[] = [
  { value: 'cheki', label: 'チェキの写真部分' },
  { value: 'square', label: '正方形' },
  { value: 'original', label: '元のまま' },
];

/** 画像の編集：切り抜き（形と位置）・回転・明るさ・コントラスト */
export function ChekiEditScreen() {
  const repos=useRepos(), invalidate=useInvalidate();
  const navigate = useNavigate();
  const { draft, loading } = useChekiDraft();
  const guard = useAddFlowGuard(!!draft || loading);
  useLeaveFinishedFlow(!!draft || loading);
  const [edit, setEdit] = useState<ChekiEdit>(draft?.edit ?? DEFAULT_EDIT);
  // 開き直したあと：下書きを読み終えたら、その編集の値にする
  const loadedEdit = draft?.edit;
  useEffect(() => {
    if (loadedEdit) setEdit(loadedEdit);
  }, [loadedEdit]);
  // 編集の値は変えるたびに端末に残す（「次へ」の前にアプリを閉じても、ここから続けられる）。少し待ってまとめて書く
  useEffect(() => {
    if (!draft) return;
    const t = setTimeout(() => saveDraftEdit(edit), 300);
    return () => clearTimeout(t);
  }, [draft, edit]);
  const toast = useToast();
  const [src, setSrc] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: { x: number; y: number } } | null>(null);
  const canFilter = useMemo(() => supportsCanvasFilter(), []);

  useEffect(() => {
    if (!draft) return;
    loadForCanvas(draft.image).then(setSrc, () => setFailed(true));
  }, [draft]);

  useEffect(() => {
    if (!src || !canvas.current) return;
    const id = requestAnimationFrame(() => {
      const out = renderEdited(src, edit, 720, canFilter);
      const c = canvas.current;
      if (!c) return;
      c.width = out.width;
      c.height = out.height;
      c.getContext('2d')!.drawImage(out, 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [src, edit, canFilter]);

  if (loading) {
    return (
      <Screen title="画像の編集" back noTabBar>
        <Loading />
      </Screen>
    );
  }
  if (!draft) {
    return (
      <Screen title="画像の編集" back noTabBar>
        <EmptyState title="編集する画像がありません" body="最初から追加してください。" action={<LinkButton to="/cheki/new">チェキを追加</LinkButton>} />
      </Screen>
    );
  }

  const patch = (p: Partial<ChekiEdit>) => setEdit((e) => ({ ...e, ...p }));
  const box = src ? cropBox(src.w, src.h, edit) : null;
  const pan = box && edit.crop !== 'original' ? pannable(box) : { x: false, y: false };
  const canPan = pan.x || pan.y;
  const offset = edit.cropOffset ?? { x: 0, y: 0 };

  // 画像をドラッグして、切り抜く位置を動かす（スライダーでも同じことができる）
  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!canPan) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: offset };
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !box) return;
    const width = e.currentTarget.getBoundingClientRect().width;
    patch({ cropOffset: panOffset(box, d.start, { x: e.clientX - d.x, y: e.clientY - d.y }, width) });
  };
  const endDrag = () => {
    drag.current = null;
  };

  const next = async () => {
    setSaving(true);
    let result: Awaited<ReturnType<typeof bakeEdit>>;
    try {
      result = await bakeEdit(draft.image, edit);
    } catch {
      setSaving(false);
      setFailed(true);
      return;
    }
    // 画像を端末に残し終えてから進む（残せなくても、開いている間は続けられる。閉じると残らないことを知らせる）
    if(draft.replacing){
      try{
        await repos.cheki.replaceImage(draft.replacing.id,{full:result.image,thumb:await makeThumb(result.image),recipe:edit},result.edit,draft.replacing.version);
        guard.allowLeave(); await clearDraft(); invalidate(['cheki']);
        navigate('/cheki/'+draft.replacing.id,{replace:true});
      } catch { toast('保存できませんでした。最新のチェキを確認してください'); setSaving(false) }
      return;
    }
    const ok = await setDraft({ ...draft, edit, result });
    setSaving(false);
    if (!ok) toast('編集した画像を端末に一時保存できませんでした。登録するまでアプリを閉じないでください');
    navigate('/cheki/new/info');
  };

  return (
    <Screen title="画像の編集" back noTabBar>
      <Steps current={2} />
      <div className={s.stage}>
        {failed ? (
          <p className={s.error} role="alert">
            画像を扱えませんでした。別の画像でやり直してください。
          </p>
        ) : (
          <canvas
            ref={canvas}
            role="img"
            aria-label={canPan ? '編集中のチェキの画像（ドラッグで切り抜く位置を動かせます）' : '編集中のチェキの画像'}
            data-pannable={canPan ? '' : undefined}
            style={{ filter: canFilter ? undefined : filterCss(edit) }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          />
        )}
      </div>
      {canPan && <p className={s.stageHint}>画像をドラッグすると、切り抜く位置を動かせます。</p>}
      <Pad>
        <div className={s.ctrl}>
          <div className={s.ctrlHead}>切り抜き</div>
          <ChipGroup label="切り抜き" options={CROPS} value={edit.crop} onChange={(crop) => patch({ crop })} wrap />
        </div>
        {pan.x && (
          <Slider
            label="切り抜く位置（横）"
            min={-100}
            max={100}
            value={Math.round(offset.x * 100)}
            format={(v) => (v === 0 ? '中央' : v < 0 ? `左へ ${-v}` : `右へ ${v}`)}
            onChange={(v) => patch({ cropOffset: { ...offset, x: v / 100 } })}
          />
        )}
        {pan.y && (
          <Slider
            label="切り抜く位置（縦）"
            min={-100}
            max={100}
            value={Math.round(offset.y * 100)}
            format={(v) => (v === 0 ? '中央' : v < 0 ? `上へ ${-v}` : `下へ ${v}`)}
            onChange={(v) => patch({ cropOffset: { ...offset, y: v / 100 } })}
          />
        )}
        <div className={`${s.ctrl} ${s.rotateRow}`}>
          <div className={s.ctrlHead} style={{ marginBottom: 0 }}>
            向き <output className="num">{edit.rotation}°</output>
          </div>
          <Button variant="secondary" icon="rotate" onClick={() => patch({ rotation: (((edit.rotation + 90) % 360) as ChekiEdit['rotation']) })}>
            右に90°回す
          </Button>
        </div>
        <Slider label="明るさ" min={50} max={150} step={5} value={edit.brightness} format={signed100} onChange={(brightness) => patch({ brightness })} />
        <Slider label="コントラスト" min={50} max={150} step={5} value={edit.contrast} format={signed100} onChange={(contrast) => patch({ contrast })} />
        <div className={s.resetRow}>
          <Button variant="text" onClick={() => setEdit(DEFAULT_EDIT)}>
            編集を元に戻す
          </Button>
        </div>
        <Notice title="編集した画像を保存します" kind="info">
          取り込んだ画像も保存します。登録後はチェキの詳細から切り抜きや向きを変更できます。
        </Notice>
        <SubmitBar>
          <Button onClick={next} disabled={saving || failed || !src}>
            {saving ? '準備中…' : draft.replacing ? '画像を保存する' : '次へ（情報を入れる）'}
          </Button>
        </SubmitBar>
      </Pad>
      {guard.element}
    </Screen>
  );
}

const signed100 = (v: number) => (v - 100 > 0 ? `+${v - 100}` : String(v - 100));

function Slider({ label, value, onChange, min, max, step = 1, format }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format: (v: number) => string }) {
  const id = `slider-${label}`;
  return (
    <div className={s.ctrl}>
      <div className={s.ctrlHead}>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="num">
          {format(value)}
        </output>
      </div>
      <input id={id} className={s.range} type="range" min={min} max={max} step={step} value={value} aria-valuetext={format(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

import {useRepos,useInvalidate} from '../../data/RepositoryProvider';
import {makeThumb} from './imageTools';
import {clearDraft} from './draftStore';
