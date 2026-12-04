import { cpSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Mirrors Vite's `dist/` output into `dist/admin/` so Vercel Services
 * (which preserves the `/admin` path prefix) serves `/admin/`, `/admin/index.html`,
 * and `/admin/assets/*` while keeping `dist/index.html` for build tests.
 */
function mirrorSubpathOutput(): Plugin {
  return {
    name: 'mirror-admin-subpath',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      const subpathDir = path.join(distDir, 'admin');
      mkdirSync(subpathDir, { recursive: true });
      cpSync(path.join(distDir, 'index.html'), path.join(subpathDir, 'index.html'));
      cpSync(path.join(distDir, 'assets'), path.join(subpathDir, 'assets'), {
        recursive: true,
        force: true,
      });
    },
  };
}

export default defineConfig({
  base: '/admin/',
  envDir: '../..',
  plugins: [react(), tailwindcss(), mirrorSubpathOutput()],
  server: {
    port: 5174,
    host: true,
  },
});
