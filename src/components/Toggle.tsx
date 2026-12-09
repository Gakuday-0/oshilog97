import { useId, type ReactNode } from 'react';
import s from './Toggle.module.css';

/** 入／切の切り替え（設定の1行） */
export function ToggleRow({ label, description, checked, onChange, disabled }: { label: string; description?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={s.row}>
      <label htmlFor={id} className={s.text}>
        <span className={s.label}>{label}</span>
        {description && <span className={s.desc}>{description}</span>}
      </label>
      <button id={id} type="button" role="switch" aria-checked={checked} className={s.toggle} disabled={disabled} onClick={() => onChange(!checked)}>
        <span className={s.track}>
          <span className={s.knob} />
          <span className={s.state} aria-hidden>
            {checked ? '入' : '切'}
          </span>
        </span>
      </button>
    </div>
  );
}
