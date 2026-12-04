import { publicConfig } from '../../lib/config';

export function Footer() {
  return (
    <footer className="border-t border-stone-200 bg-[#F7F5F2]">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="space-y-1">
          <p className="font-serif text-sm text-stone-800">
            {publicConfig.appName}
          </p>
          <p>
            Architectural Furniture Catalogue · Interactive 3D &amp; 1:1 Scale
            Mobile AR (Scene Viewer &amp; Quick Look)
          </p>
        </div>
        <p className="text-stone-400">
          True-to-scale spatial placement for iOS Safari &amp; Android Chrome
        </p>
      </div>
    </footer>
  );
}
