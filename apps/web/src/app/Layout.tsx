import type { ReactNode } from 'react';
import { Footer } from './Footer';
import { NavigationHeader } from './NavigationHeader';

export interface LayoutProps {
  readonly onNavigateHome: () => void;
  readonly children: ReactNode;
}

export function Layout({ onNavigateHome, children }: LayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F2] text-stone-900">
      <NavigationHeader onNavigateHome={onNavigateHome} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {children}
      </main>
      <Footer />
    </div>
  );
}
