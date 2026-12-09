import { Icon } from './Icon';
import s from './SearchField.module.css';

export function SearchField({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className={s.wrap} role="search">
      <span className={s.icon}>
        <Icon name="search" size={20} />
      </span>
      <input
        className={s.input}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button type="button" className={s.clear} aria-label="検索の文字を消す" onClick={() => onChange('')}>
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
