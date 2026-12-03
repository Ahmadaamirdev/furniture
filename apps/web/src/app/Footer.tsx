import { publicConfig } from '../lib/config';

export function Footer() {
  return (
    <footer className="border-t border-stone-200 bg-[#F7F5F2]">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="space-y-1">
          <p className="font-serif text-sm text-stone-800">
            {publicConfig.appName}
          </p>
          <p>
            Modular Furniture Catalogue &amp; 3D/AR Foundation · GLB (Web/Android)
            &amp; USDZ (iOS Quick Look)
          </p>
        </div>
        <p className="text-stone-400">
          Prototype Foundation — Checkout &amp; Storage Integrations Pending
        </p>
      </div>
    </footer>
  );
}
