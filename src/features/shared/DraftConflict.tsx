import { Button, ButtonRow, Notice } from '../../components';

/**
 * 入力の途中（下書き）のあとで、保存した内容がほかの画面・端末で変わっていたときの知らせ。
 * どちらを使うかを選んでもらう（黙ってどちらかで上書きしない）。
 */
export function DraftConflict({ what, onTakeSaved, onKeepDraft }: { what: string; onTakeSaved: () => void; onKeepDraft: () => void }) {
  return (
    <Notice kind="info" title={`${what}が、入力の途中のあとで変わっています`}>
      ほかの画面か端末で保存されました。どちらを使うか選んでください。
      <ButtonRow>
        <Button variant="secondary" size="sm" onClick={onTakeSaved}>
          保存した内容を使う
        </Button>
        <Button variant="secondary" size="sm" onClick={onKeepDraft}>
          入力の途中を使う
        </Button>
      </ButtonRow>
    </Notice>
  );
}
