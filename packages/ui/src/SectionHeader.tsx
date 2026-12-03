import type { ReactNode } from 'react';

export interface SectionHeaderProps {
  readonly eyebrow?: string;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  className = '',
}: SectionHeaderProps) {
  return (
    <div
      className={`flex flex-col gap-4 border-b border-stone-200 pb-6 md:flex-row md:items-end md:justify-between ${className}`.trim()}
    >
      <div className="max-w-2xl space-y-2">
        {eyebrow ? (
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="font-serif text-2xl font-normal tracking-tight text-stone-900 sm:text-3xl">
          {title}
        </h2>
        {description ? (
          <p className="text-sm leading-relaxed text-stone-600">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
