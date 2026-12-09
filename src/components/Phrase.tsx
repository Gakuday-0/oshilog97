import { Fragment } from 'react';
import { splitPhrases } from '../lib/phrase';
import st from './Phrase.module.css';

/**
 * 見出し用：語のまとまりの間でだけ折り返す。
 * まとまりが1行より長いときは、はみ出さずに途中で折り返す。
 */
export function Phrase({ children }: { children: string }) {
  const parts = splitPhrases(children);
  return (
    <span className={st.phrase}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {p}
        </Fragment>
      ))}
    </span>
  );
}
