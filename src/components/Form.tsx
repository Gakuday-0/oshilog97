import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import s from './Form.module.css';

/** 入力欄の外枠（見出し・補足・エラー） */
export function Field({ label, hint, error, children, htmlFor, required }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string; required?: boolean }) {
  return (
    <div className={s.field} data-error={error ? '' : undefined}>
      <label className={s.label} htmlFor={htmlFor}>
        {label}
        {required && <span className={s.req}>必須</span>}
      </label>
      {children}
      {hint && !error && <p className={s.hint}>{hint}</p>}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { label: string; hint?: ReactNode; error?: string; onValue: (v: string) => void };
export function TextInput({ label, hint, error, onValue, required, ...rest }: InputProps) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} required={required}>
      <input id={id} className={s.input} aria-invalid={!!error} required={required} {...rest} onChange={(e) => onValue(e.target.value)} />
    </Field>
  );
}

/** 円の入力（数字だけ） */
export function YenInput({ label, value, onValue, hint, error, required }: { label: string; value: number; onValue: (n: number) => void; hint?: ReactNode; error?: string; required?: boolean }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} required={required}>
      <div className={s.affix}>
        <span className={s.prefix}>¥</span>
        <input
          id={id}
          className={`${s.input} num`}
          aria-invalid={!!error}
          inputMode="numeric"
          pattern="[0-9]*"
          value={value ? String(value) : ''}
          placeholder="0"
          onChange={(e) => onValue(Number(e.target.value.replace(/[^0-9]/g, '')) || 0)}
        />
      </div>
    </Field>
  );
}

/** 個数の入力。数字を直接入れることも、− と ＋ で1つずつ変えることもできる */
export function Stepper({
  label,
  value,
  onValue,
  min = 0,
  max = 999,
  unit,
  hint,
  compact,
}: {
  label: string;
  value: number;
  onValue: (n: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  hint?: ReactNode;
  /** 一覧の中で使う小さめの形（見出しを横に置く） */
  compact?: boolean;
}) {
  const id = useId();
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const control = (
    <div className={s.stepper} data-compact={compact ? '' : undefined}>
      <button type="button" aria-label={`${label}を1つ減らす`} onClick={() => onValue(clamp(value - 1))} disabled={value <= min}>
        −
      </button>
      <span className={s.stepperValue}>
        <input
          id={id}
          className="num"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={compact ? label : undefined}
          value={String(value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const digits = e.target.value.replace(/[^0-9]/g, '');
            onValue(clamp(digits ? Number(digits) : 0));
          }}
        />
        {unit && <small>{unit}</small>}
      </span>
      <button type="button" aria-label={`${label}を1つ増やす`} onClick={() => onValue(clamp(value + 1))} disabled={value >= max}>
        ＋
      </button>
    </div>
  );
  if (compact) return control;
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      {control}
    </Field>
  );
}

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & { label: string; hint?: ReactNode; options: { value: string; label: string }[]; onValue: (v: string) => void; placeholder?: string };
export function Select({ label, hint, options, onValue, placeholder, ...rest }: SelectProps) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className={s.selectWrap}>
        <select id={id} className={s.input} {...rest} onChange={(e) => onValue(e.target.value)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </Field>
  );
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & { label: string; hint?: ReactNode; onValue: (v: string) => void };
export function TextArea({ label, hint, onValue, ...rest }: AreaProps) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <textarea id={id} className={`${s.input} ${s.area}`} rows={3} {...rest} onChange={(e) => onValue(e.target.value)} />
    </Field>
  );
}

/** 入力画面の本文（左右の余白・項目の間隔） */
export function FormBody({ children, onSubmit }: { children: ReactNode; onSubmit?: () => void }) {
  return (
    <form
      className={s.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      {children}
    </form>
  );
}

/** 入力画面の区切りの見出し */
export function FormGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={s.group}>
      <legend className={s.legend}>{title}</legend>
      {children}
    </fieldset>
  );
}

/** 画面の下に固定する送信ボタンの帯 */
export function SubmitBar({ children }: { children: ReactNode }) {
  return <div className={s.submitBar}>{children}</div>;
}
