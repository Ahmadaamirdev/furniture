import type { ReactNode } from 'react';

export interface SurfaceProps {
  readonly children: ReactNode;
  readonly className?: string;
}

export function Surface({ children, className = '' }: SurfaceProps) {
  return (
    <div
      className={`border border-stone-200 bg-white ${className}`.trim()}
    >
      {children}
    </div>
  );
}
