import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { publicConfig } from '../src/lib/config';
import '../src/styles/globals.css';
import { Footer } from '../src/components/layout/Footer';
import { NavigationHeader } from '../src/components/layout/NavigationHeader';

export const metadata: Metadata = {
  metadataBase: new URL(publicConfig.appUrl),
  title: {
    default: `${publicConfig.appName} — Architectural Furniture & AR Studio`,
    template: `%s | ${publicConfig.appName}`,
  },
  description: 'Explore the furniture catalogue, compare finishes and preview pieces in your room.',
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-[#F7F5F2] text-stone-900 antialiased selection:bg-stone-900 selection:text-stone-50">
        <NavigationHeader />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
