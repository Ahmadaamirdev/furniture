import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-stone-900 text-stone-50 hover:bg-stone-800 border border-stone-900',
  secondary:
    'bg-stone-200/80 text-stone-900 hover:bg-stone-200 border border-transparent',
  outline:
    'bg-transparent text-stone-900 border border-stone-300 hover:border-stone-900',
  ghost:
    'bg-transparent text-stone-700 hover:text-stone-900 hover:bg-stone-100 border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs tracking-wide',
  md: 'h-11 px-5 text-sm tracking-wide',
  lg: 'h-12 px-7 text-sm tracking-wide',
};

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900',
        'disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
