import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from './Icon';
import s from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'accent' | 'text' | 'danger';
interface Common {
  variant?: Variant;
  icon?: IconName;
  block?: boolean;
  size?: 'md' | 'sm';
  children: ReactNode;
}

export function Button({ variant = 'primary', icon, block, size = 'md', children, className, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={[s.btn, className].filter(Boolean).join(' ')} data-variant={variant} data-block={block ? '' : undefined} data-size={size} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 18 : 20} />}
      <span>{children}</span>
    </button>
  );
}

export function LinkButton({ to, variant = 'primary', icon, block, size = 'md', children }: Common & { to: string }) {
  return (
    <Link to={to} className={s.btn} data-variant={variant} data-block={block ? '' : undefined} data-size={size}>
      {icon && <Icon name={icon} size={size === 'sm' ? 18 : 20} />}
      <span>{children}</span>
    </Link>
  );
}

/** ボタンを横に並べる／縦に積む */
export function ButtonRow({ children, stack }: { children: ReactNode; stack?: boolean }) {
  return (
    <div className={s.row} data-stack={stack ? '' : undefined}>
      {children}
    </div>
  );
}
