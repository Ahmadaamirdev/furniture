import { publicConfig } from '../lib/config';

export interface NavigationHeaderProps {
  readonly onNavigateHome: () => void;
}

export function NavigationHeader({ onNavigateHome }: NavigationHeaderProps) {
  return (
    <header className="border-b border-stone-200 bg-[#F7F5F2]/95 backdrop-blur-xs sticky top-0 z-30">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-baseline gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
        >
          <span className="font-serif text-xl tracking-tight text-stone-900">
            {publicConfig.appName}
          </span>
          <span className="hidden text-[11px] uppercase tracking-[0.2em] text-stone-400 sm:inline">
            Furniture &amp; Spatial Studio
          </span>
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-6 text-xs font-medium uppercase tracking-[0.14em] text-stone-600"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className="hover:text-stone-900 transition-colors cursor-pointer"
          >
            Collection
          </button>
          <span className="hidden text-stone-300 sm:inline">|</span>
          <span className="hidden text-stone-500 sm:inline">
            1:1 Scale AR Enabled
          </span>
        </nav>
      </div>
    </header>
  );
}
