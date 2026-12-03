import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'accent' | 'subtle';

export interface BadgeProps {
  readonly tone?: BadgeTone;
  readonly className?: string;
  readonly children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-stone-300 bg-stone-50 text-stone-700',
  accent: 'border-stone-900 bg-stone-900 text-stone-50',
  subtle: 'border-transparent bg-stone-100 text-stone-600',
};

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.12em]',
        TONE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </span>
  );
}
