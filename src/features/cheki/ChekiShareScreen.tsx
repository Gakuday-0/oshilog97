import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonRow, ChipGroup, Loading, Notice, NotFound, Screen, Section, ToggleRow, chekiSrc, useToast } from '../../components';
import { useQuery } from '../../data/RepositoryProvider';
import { formatDateDot } from '../../domain/date';
import { yen } from '../../domain/format';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { downloadDataUrl, shareContent } from '../../lib/platform';
import { drawShareCard, type ShareCardOptions } from './imageTools';
import { kindLabel } from './labels';
import s from './cheki.module.css';

type Layout = 'photo' | 'card';

/** 共有の画面：共有用の画像を作り、保存・共有する */
export function ChekiShareScreen() {
  const { chekiId = '' } = useParams();
  const toast = useToast();
  const idx = useDirectoryIndex();
  const { data: c, loading } = useQuery((r) => r.cheki.get(chekiId), [chekiId]);
  const [layout, setLayout] = useState<Layout>('card');
  const [show, setShow] = useState({ members: true, date: true, event: true, price: false, memo: false });
  const [busy, setBusy] = useState(false);
  const [drawError, setDrawError] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  const members = c ? c.memberIds.map((id) => idx.member(id)).filter((m) => !!m) : [];
  const venue = idx.venue(c?.venueId);

  const opts: ShareCardOptions | null = c
    ? {
        image: chekiSrc(c, idx.colorOf),
        edit: c.edit,
        layout,
        frameCaption: show.members ? members.map((m) => m.name.split(/\s+/).pop()).join('・') : undefined,
        lines: [
          show.members && members.length ? { text: members.map((m) => `${m.name}（${idx.group(m.groupId)?.name ?? ''}）`).join('・'), strong: true } : null,
          show.date ? { text: `${formatDateDot(c.takenOn)}・${kindLabel(c.kind)}` } : null,
          show.event && c.eventName ? { text: c.eventName } : null,
          show.event && venue ? { text: venue.name } : null,
          show.price && c.priceYen ? { text: yen(c.priceYen) } : null,
          show.memo && c.memo ? { text: c.memo } : null,
        ].filter((x): x is { text: string; strong?: boolean } => !!x),
      }
    : null;
  const key = JSON.stringify(opts);

  useEffect(() => {
    if (!opts || !canvas.current || !idx.ready) return;
    let alive = true;
    drawShareCard(canvas.current, opts).then(
      () => alive && setDrawError(false),
      () => alive && setDrawError(true),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, idx.ready]);

  if (!c) {
    return (
      <Screen title="共有" back noTabBar>
        {loading ? <Loading /> : <NotFound what="チェキ" />}
      </Screen>
    );
  }

  const filename = `oshilog97-cheki-${c.takenOn}.png`;
  const toBlob = () => new Promise<Blob | null>((res) => canvas.current?.toBlob(res, 'image/png') ?? res(null));

  const save = () => {
    try {
      downloadDataUrl(canvas.current!.toDataURL('image/png'), filename);
      toast('画像を書き出しました（ブラウザーのダウンロード）');
    } catch {
      toast('画像を書き出せませんでした');
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      const blob = await toBlob();
      const file = blob ? new File([blob], filename, { type: 'image/png' }) : undefined;
      const names = members.map((m) => m.name).join('・');
      const result = await shareContent({ title: 'チェキ', text: `${formatDateDot(c.takenOn, false)} ${c.eventName}\n${names ? `${names}とのチェキ\n` : ''}#推しLOG97`, file });
      const msg = { shared: '共有しました', copied: '共有の画面が使えないため、文をコピーしました', cancelled: '共有をやめました', unsupported: 'この環境では共有できません' }[result];
      toast(msg);
    } catch {
      toast('共有できませんでした');
    } finally {
      setBusy(false);
    }
  };

  const tog = (k: keyof typeof show) => (v: boolean) => setShow((x) => ({ ...x, [k]: v }));

  return (
    <Screen title="共有" back noTabBar>
      <div style={{ margin: '0 var(--gutter)' }}>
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

      {layout === 'card' && (
        <Section title="入れる情報" label="INCLUDE">
          <ToggleRow label="メンバー名" checked={show.members} onChange={tog('members')} />
          <ToggleRow label="日付・種類" checked={show.date} onChange={tog('date')} />
          <ToggleRow label="イベント名・会場" checked={show.event} onChange={tog('event')} />
          <ToggleRow label="金額" description="ふだんは入れないのがおすすめです。" checked={show.price} onChange={tog('price')} />
          <ToggleRow label="メモ" checked={show.memo} onChange={tog('memo')} />
        </Section>
      )}

      <div style={{ margin: 'var(--sp-6) var(--gutter) 0' }}>
        <ButtonRow>
          <Button variant="secondary" icon="download" onClick={save} disabled={drawError}>
            画像を保存
          </Button>
          <Button icon="share" onClick={share} disabled={busy || drawError}>
            共有する
          </Button>
        </ButtonRow>
        <Notice title="共有の前に" kind="info">
          チェキを SNS に載せてよいかは、グループごとに決まりがあります。運営の案内を確かめてから共有してください。ほかのお客さんが写っていないかも見てください。
        </Notice>
        <Notice title="アプリとしての保存・共有はまだです">
          写真アプリへの保存（Capacitor Filesystem）と、アプリの共有画面（Capacitor Share）は未導入です。いまはブラウザーのダウンロードと、ブラウザーの共有機能（使えないときは文のコピー）で代用しています。X への自動投稿や X の API は使いません。
        </Notice>
      </div>
    </Screen>
  );
}
