import Link from 'next/link';
import { publicConfig } from '../../lib/config';

export function NavigationHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-[#F7F5F2]/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-baseline gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
        >
          <span className="font-serif text-xl tracking-tight text-stone-900">
            {publicConfig.appName}
          </span>
          <span className="hidden text-[11px] uppercase tracking-[0.2em] text-stone-400 sm:inline">
            Furniture &amp; Spatial Studio
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-3 text-xs md:gap-6 font-medium uppercase tracking-[0.14em] text-stone-600"
        >
          <Link
            href="/"
            className="transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
          >
            Collection
          </Link>
          <Link
            href="/demo-models"
            prefetch={false}
            className="whitespace-nowrap transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
          >
            3D demos
          </Link>
          {publicConfig.enableAr ? (
            <>
              <span className="hidden text-stone-300 sm:inline">|</span>
              <span className="hidden text-stone-500 sm:inline">
                1:1 Scale AR Enabled
              </span>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
