import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonRow, ChipGroup, Notice, NotFound, QueryView, Screen, Section, ToggleRow, useToast } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import type { Cheki } from '../../domain/types';
import { useChekiImage } from '../../hooks/useChekiImage';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { buildSharePayload, SHARE_DEFAULT, shareFileName, type ShareFacts, type ShareLayout, type ShareVisibility } from '../../lib/chekiShare';
import { chekiMemberGroup, nameOn } from '../../domain/member';
import { downloadDataUrl, shareContent } from '../../lib/platform';
import { drawShareCard } from './imageTools';
import { kindLabel } from './labels';
import s from './cheki.module.css';

/** 共有の画面：共有用の画像を作り、保存・共有する */
export function ChekiShareScreen() {
  const { chekiId = '' } = useParams();
  const q = useQuery(async (r) => (await r.cheki.get(chekiId)) ?? null, [chekiId], ['cheki']);
  return (
    <Screen title="共有" back noTabBar>
      <QueryView state={q} what="チェキ">
        {(c) => (c ? <ShareBody c={c} /> : <NotFound what="チェキ" />)}
      </QueryView>
    </Screen>
  );
}

function ShareBody({ c }: { c: Cheki }) {
  const toast = useToast();
  const idx = useDirectoryIndex();
  const image = useChekiImage(c, idx.colorOf, 'full');
  const [layout, setLayout] = useState<ShareLayout>('card');
  const [show, setShow] = useState<ShareVisibility>(SHARE_DEFAULT);
  const [busy, setBusy] = useState(false);
  const [drawError, setDrawError] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** 描き終えた画像（いまの設定のもの）。保存・共有はこれを使う */
  /** いちばん新しい描画の結果と、そのときの設定（drawKey）。設定と合わないものは保存・共有に使わない */
  const result = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  /** 描く順番の番号。古い設定の描画があとから終わっても使わない */
  const drawSeq = useRef(0);
  // ファイル名に日付などを入れない（隠した情報がファイル名から分からないように）
  const filename = useMemo(() => shareFileName(), []);

  const members = c.memberIds.map((id) => idx.member(id)).filter((m) => !!m);
  const venue = idx.venue(c.venueId);
  // 撮った日の活動名・所属（改名・移籍のあとでも、当時の名前で出す）
  const facts: ShareFacts = {
    members: members.map((m) => ({ name: nameOn(m, c.takenOn), group: idx.group(chekiMemberGroup(m, c))?.name })),
    dateText: formatDateDot(c.takenOn),
    kindText: kindLabel(c.kind),
    eventName: c.eventName,
    venueName: venue?.name,
    priceText: c.priceYen ? yen(c.priceYen) : undefined,
    memo: c.memo,
  };
  const factsKey = JSON.stringify(facts);
  // 画像の行と共有の文は、同じ公開設定から作る（画像で隠したものは文にも入らない）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const payload = useMemo(() => buildSharePayload(facts, layout, show), [factsKey, layout, show]);
  const drawKey = JSON.stringify([image, c.edit, layout, payload.frameCaption, payload.lines]);

  const keyNow = useRef(drawKey);
  keyNow.current = drawKey;
  useEffect(() => {
    // 設定が変わったら、描き始める前でも前の結果は使えなくする（描けないまま抜けても、古い画像を共有しない）
    const seq = ++drawSeq.current;
    setDrawn(false);
    result.current = null;
    if (!image || !canvas.current || !idx.ready) return;
    // 描くたびに見えない画用紙に描き、いちばん新しい描画のときだけ画面に写す
    const off = document.createElement('canvas');
    drawShareCard(off, { image, edit: c.edit, layout, frameCaption: payload.frameCaption, lines: payload.lines }).then(
      () => {
        if (seq !== drawSeq.current || !canvas.current) return;
        const view = canvas.current;
        view.width = off.width;
        view.height = off.height;
        view.getContext('2d')?.drawImage(off, 0, 0);
        result.current = { key: drawKey, canvas: off };
        setDrawError(false);
        setDrawn(true);
      },
      () => seq === drawSeq.current && setDrawError(true),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawKey, idx.ready]);

  /** いまの設定で描いた結果（無ければ null） */
  const current = () => (result.current && result.current.key === keyNow.current ? result.current.canvas : null);
  const toBlob = (cv: HTMLCanvasElement) => new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
  const ready = drawn && !drawError && result.current?.key === drawKey;

  const save = () => {
    try {
      const cv = current();
      if (!cv) return;
      downloadDataUrl(cv.toDataURL('image/png'), filename);
      toast('画像を保存しました（ダウンロード）');
    } catch {
      toast('画像を保存できませんでした');
    }
  };
  const share = async () => {
    const cv = current();
    if (!cv) return;
    // 画像と文は、同じ設定（このときの drawKey）のものだけを一緒に渡す
    const key = keyNow.current;
    const text = payload.text;
    setBusy(true);
    try {
      const blob = await toBlob(cv);
      if (keyNow.current !== key) {
        toast('共有の内容が変わったので、やめました。もう一度押してください');
        return;
      }
      const file = blob ? new File([blob], filename, { type: 'image/png' }) : undefined;
      const result = await shareContent({ title: 'チェキ', text, file });
      const msg = { shared: '共有しました', copied: '共有の画面が使えないため、文をコピーしました', cancelled: '共有をやめました', unsupported: 'この端末では共有できません' }[result];
      toast(msg);
    } catch {
      toast('共有できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const tog = (k: keyof ShareVisibility) => (v: boolean) => setShow((x) => ({ ...x, [k]: v }));

  return (
    <>
      <div className={s.shareLayout}>
        <ChipGroup
          label="レイアウト"
          value={layout}
          onChange={setLayout}
          wrap
          options={[
            { value: 'card', label: '情報つき' },
            { value: 'photo', label: '画像だけ' },
          ]}
        />
      </div>
      <div className={s.shareStage}>
        <canvas ref={canvas} role="img" aria-label="共有する画像の見本" />
      </div>
      {drawError && (
        <p className={s.error} role="alert" style={{ margin: 'var(--sp-2) var(--gutter) 0' }}>
          画像を作れませんでした。
        </p>
      )}

      {layout === 'card' ? (
        <Section title="入れる情報" note="ここで選んだ情報だけが、画像と、一緒に送る文の両方に入ります。">
          <ToggleRow label="メンバー名" checked={show.members} onChange={tog('members')} />
          <ToggleRow label="日付・種類" checked={show.date} onChange={tog('date')} />
          <ToggleRow label="イベント名・会場" checked={show.event} onChange={tog('event')} />
          <ToggleRow label="金額" description="ふだんは入れないのがおすすめです。" checked={show.price} onChange={tog('price')} />
          <ToggleRow label="メモ" checked={show.memo} onChange={tog('memo')} />
        </Section>
      ) : (
        <p className={s.shareNote}>画像だけのときは、メンバー名・日付などの情報を、画像にも一緒に送る文にも入れません。</p>
      )}

      <Section title="一緒に送る文">
        <p className={s.shareText}>{payload.text}</p>
      </Section>

      <div className={s.shareActions}>
        <ButtonRow>
          <Button variant="secondary" icon="download" onClick={save} disabled={!ready}>
            画像を保存
          </Button>
          <Button icon="share" onClick={share} disabled={busy || !ready}>
            共有する
          </Button>
        </ButtonRow>
        <Notice title="共有の前に" kind="info">
          チェキを SNS に載せてよいかは、グループごとに決まりがあります。運営の案内を確かめてから共有してください。ほかのお客さんが写っていないかも見てください。
        </Notice>
        <Notice title="写真アプリへの保存はまだできません">
          「画像を保存」は、ダウンロードとして保存されます。共有の画面が使えない端末では、一緒に送る文をコピーします。
        </Notice>
      </div>
    </>
  );
}
