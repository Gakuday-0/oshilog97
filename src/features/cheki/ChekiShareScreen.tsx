import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonRow, ChipGroup, Notice, NotFound, QueryView, Screen, Section, ToggleRow, useToast } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import type { Cheki } from '../../domain/types';
import { useChekiImage } from '../../hooks/useChekiImage';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { buildSharePayload, SHARE_DEFAULT, type ShareFacts, type ShareLayout, type ShareVisibility } from '../../lib/chekiShare';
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

  const members = c.memberIds.map((id) => idx.member(id)).filter((m) => !!m);
  const venue = idx.venue(c.venueId);
  const facts: ShareFacts = {
    members: members.map((m) => ({ name: m.name, group: idx.group(m.groupId)?.name })),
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

  useEffect(() => {
    if (!image || !canvas.current || !idx.ready) return;
    let alive = true;
    setDrawn(false);
    drawShareCard(canvas.current, { image, edit: c.edit, layout, frameCaption: payload.frameCaption, lines: payload.lines }).then(
      () => {
        if (!alive) return;
        setDrawError(false);
        setDrawn(true);
      },
      () => alive && setDrawError(true),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawKey, idx.ready]);

  const filename = `oshilog97-cheki-${c.takenOn}.png`;
  const toBlob = () => new Promise<Blob | null>((res) => (canvas.current ? canvas.current.toBlob(res, 'image/png') : res(null)));
  const ready = drawn && !drawError;

  const save = () => {
    try {
      downloadDataUrl(canvas.current!.toDataURL('image/png'), filename);
      toast('画像を保存しました（ダウンロード）');
    } catch {
      toast('画像を保存できませんでした');
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      const blob = await toBlob();
      const file = blob ? new File([blob], filename, { type: 'image/png' }) : undefined;
      const result = await shareContent({ title: 'チェキ', text: payload.text, file });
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
