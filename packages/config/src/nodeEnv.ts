import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Loads `.env.local` and `.env` from the monorepo root (or ancestor directories)
 * into `process.env` without overwriting variables already set in the environment.
 */
export function loadWorkspaceEnv(startDir: string = process.cwd()): void {
  let current = path.resolve(startDir);

  for (let depth = 0; depth < 6; depth++) {
    const candidates = [
      path.join(current, '.env'),
      path.join(current, '.env.local'),
    ];
    let foundAny = false;

    for (const filePath of candidates) {
      if (existsSync(filePath)) {
        process.loadEnvFile(filePath);
        foundAny = true;
      }
    }

    if (foundAny) {
      return;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      return;
    }
    current = parent;
  }
}
