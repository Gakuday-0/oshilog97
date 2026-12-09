import s from './Chips.module.css';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  /** 見本の色（メンバーカラーなど） */
  swatch?: string;
}

/** 絞り込みの選択肢（1つだけ選ぶ）。横に流す */
export function ChipGroup<T extends string>({ options, value, onChange, label, wrap }: { options: ChipOption<T>[]; value: T; onChange: (v: T) => void; label: string; wrap?: boolean }) {
  return (
    <div className={s.group} role="radiogroup" aria-label={label} data-wrap={wrap ? '' : undefined}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={s.chip}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
        >
          {o.swatch && <span className={s.sw} style={{ background: o.swatch }} aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 複数選ぶ選択肢 */
export function MultiChips<T extends string>({ options, values, onChange, label }: { options: ChipOption<T>[]; values: T[]; onChange: (v: T[]) => void; label: string }) {
  const toggle = (v: T) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  return (
    <div className={s.group} data-wrap="" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={values.includes(o.value)} className={s.chip} disabled={o.disabled} onClick={() => toggle(o.value)}>
          {o.swatch && <span className={s.sw} style={{ background: o.swatch }} aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
