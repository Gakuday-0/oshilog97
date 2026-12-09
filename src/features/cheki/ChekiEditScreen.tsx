import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, ChipGroup, EmptyState, LinkButton, Notice, Screen, SubmitBar } from '../../components';
import type { ChekiEdit } from '../../domain/types';
import { DEFAULT_EDIT, getDraft, setDraft } from './draftStore';
import { bakeEdit, filterCss, loadForCanvas, renderEdited, supportsCanvasFilter, type Loaded } from './imageTools';
import { Pad, Steps } from './parts';
import s from './cheki.module.css';

const CROPS: { value: ChekiEdit['crop']; label: string }[] = [
  { value: 'cheki', label: 'チェキの写真部分' },
  { value: 'square', label: '正方形' },
  { value: 'original', label: '元のまま' },
];

/** 画像の編集：切り抜き・回転・明るさ・コントラスト */
export function ChekiEditScreen() {
  const navigate = useNavigate();
  const draft = useMemo(() => getDraft(), []);
  const [edit, setEdit] = useState<ChekiEdit>(draft?.edit ?? DEFAULT_EDIT);
  const [src, setSrc] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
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

  if (!draft) {
    return (
      <Screen title="画像の編集" back noTabBar>
        <EmptyState title="編集する画像がありません" body="最初から追加してください。" action={<LinkButton to="/cheki/new">チェキを追加</LinkButton>} />
      </Screen>
    );
  }

  const patch = (p: Partial<ChekiEdit>) => setEdit((e) => ({ ...e, ...p }));
  const next = async () => {
    setSaving(true);
    const result = await bakeEdit(draft.image, edit);
    const ok = setDraft({ ...draft, edit, result });
    setSaving(false);
    if (ok) navigate('/cheki/new/info');
    else setFailed(true);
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
          <canvas ref={canvas} role="img" aria-label="編集中のチェキの画像" style={{ filter: canFilter ? undefined : filterCss(edit) }} />
        )}
      </div>
      <Pad>
        <div className={s.ctrl}>
          <div className={s.ctrlHead}>切り抜き</div>
          <ChipGroup label="切り抜き" options={CROPS} value={edit.crop} onChange={(crop) => patch({ crop })} wrap />
        </div>
        <div className={`${s.ctrl} ${s.rotateRow}`}>
          <div className={s.ctrlHead} style={{ marginBottom: 0 }}>
            向き <output className="num">{edit.rotation}°</output>
          </div>
          <Button variant="secondary" size="sm" icon="rotate" onClick={() => patch({ rotation: (((edit.rotation + 90) % 360) as ChekiEdit['rotation']) })}>
            右に90°回す
          </Button>
        </div>
        <Slider label="明るさ" value={edit.brightness} onChange={(brightness) => patch({ brightness })} />
        <Slider label="コントラスト" value={edit.contrast} onChange={(contrast) => patch({ contrast })} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--sp-2)' }}>
          <Button variant="text" size="sm" onClick={() => setEdit(DEFAULT_EDIT)}>
            編集を元に戻す
          </Button>
        </div>
        <Notice title="画像の編集はブラウザーでだけ確かめています">
          編集は端末の中（canvas）で行い、元の画像は残しません。iPhone の Safari では明るさ・コントラストを画像に焼き込めない版があり、その場合は表示のときに当てます。実機での確認はまだです。
        </Notice>
        <SubmitBar>
          <Button onClick={next} disabled={saving || failed || !src}>
            {saving ? '準備中…' : '次へ（情報を入れる）'}
          </Button>
        </SubmitBar>
      </Pad>
    </Screen>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = `slider-${label}`;
  return (
    <div className={s.ctrl}>
      <div className={s.ctrlHead}>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="num">
          {value - 100 > 0 ? `+${value - 100}` : value - 100}
        </output>
      </div>
      <input id={id} className={s.range} type="range" min={50} max={150} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
