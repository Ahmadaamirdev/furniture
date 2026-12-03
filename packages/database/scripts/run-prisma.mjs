import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
for (const filename of ['.env', '.env.local']) {
  const fullPath = path.join(repoRoot, filename);
  if (existsSync(fullPath)) {
    process.loadEnvFile(fullPath);
  }
}

const args = process.argv.slice(2);
const result = spawnSync('npx', ['prisma', ...args], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: process.env,
});

process.exit(result.status ?? 1);
