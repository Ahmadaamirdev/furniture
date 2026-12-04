import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const workers = new Set();
const useProcessGroups = process.platform !== 'win32';

function readEnv(file) {
  try {
    return parseEnv(readFileSync(path.join(root, file), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {};
  }
}

function start(workspace, args = []) {
  const child = spawn(process.execPath, [
    process.env.npm_execpath, '--workspace', workspace, 'run', 'dev', '--', ...args,
  ], { cwd: root, stdio: 'inherit', detached: useProcessGroups });

  workers.add(child);
  const done = new Promise(resolve => {
    child.once('error', error => {
      workers.delete(child);
      console.error(error.message);
      resolve(1);
    });
    child.once('exit', (code, signal) => {
      workers.delete(child);
      resolve(code ?? (signal === 'SIGINT' ? 130 : 1));
    });
  });
  return { child, done };
}

function stop(signal = 'SIGTERM') {
  for (const child of workers) {
    if (!child.pid) continue;
    try {
      if (useProcessGroups) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

async function apiIsLive(origin) {
  try {
    const response = await fetch(new URL('/health/live', origin), {
      signal: AbortSignal.timeout(800),
    });
    if (!response.ok) return false;
    return (await response.json()).service === 'furniture-api';
  } catch {
    return false;
  }
}

async function main() {
  const rootEnv = readEnv('.env');
  const rootLocalEnv = readEnv('.env.local');
  const webEnv = {
    ...rootEnv,
    ...rootLocalEnv,
    ...readEnv('apps/web/.env'),
    ...readEnv('apps/web/.env.development'),
    ...readEnv('apps/web/.env.local'),
    ...readEnv('apps/web/.env.development.local'),
    ...process.env,
  };
  const apiUrl = webEnv.STOREFRONT_API_URL ?? webEnv.VITE_API_BASE_URL;
  const configuredApi = apiUrl?.trim() ? new URL(apiUrl) : null;
  const apiPort = process.env.API_PORT ?? rootEnv.API_PORT ?? rootLocalEnv.API_PORT ?? '4000';
  const isLocalWorkspaceApi = configuredApi?.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(configuredApi.hostname) &&
    (configuredApi.port || '80') === apiPort;

  let api;
  if (isLocalWorkspaceApi && !(await apiIsLive(configuredApi))) {
    api = start('@furniture/api');
    const deadline = Date.now() + 20_000;
    while (!(await apiIsLive(configuredApi))) {
      if (!workers.has(api.child)) throw new Error('The API exited before it became ready. Check its startup log above.');
      if (Date.now() >= deadline) throw new Error(`The API did not become ready at ${configuredApi.origin}.`);
      await setTimeout(300);
    }
  }

  const web = start('@furniture/web', process.argv.slice(2));
  return await Promise.race(api ? [api.done, web.done] : [web.done]);
}

process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop());

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`[dev] ${error.message}`);
  process.exitCode = 1;
} finally {
  stop();
}
