import type { ReactNode } from 'react';

export interface LoadingSpinnerProps {
  readonly label?: string;
  readonly className?: string;
}

export function LoadingSpinner({
  label = 'Loading',
  className = '',
}: LoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center gap-3 text-sm text-stone-500 ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-stone-900"
      />
      <span>{label}</span>
    </div>
  );
}

export interface ErrorStateProps {
  readonly title?: string;
  readonly message: string;
  readonly action?: ReactNode;
  readonly className?: string;
}

export function ErrorState({
  title = 'Unable to load content',
  message,
  action,
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`border border-stone-300 bg-stone-50 px-6 py-8 text-center ${className}`.trim()}
    >
      <p className="text-sm font-medium text-stone-900">{title}</p>
      <p className="mt-1.5 text-sm text-stone-600">{message}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export interface EmptyStateProps {
  readonly title: string;
  readonly message: string;
  readonly action?: ReactNode;
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className="border border-dashed border-stone-300 px-6 py-14 text-center">
      <p className="font-serif text-lg text-stone-900">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">{message}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}
