import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { BACKUP_SOURCE_DATABASE_URL: source, ISOLATED_DATABASE_URL: recovery,
  RECOVERY_MEDIA_BASE_URL: mediaBase, RECOVERY_IMAGE_BASE_URL: imageBase = mediaBase } = process.env;

if (!process.argv.includes('--execute')) {
  console.info('Dry run. Set BACKUP_SOURCE_DATABASE_URL, ISOLATED_DATABASE_URL and RECOVERY_MEDIA_BASE_URL, then pass --execute. Use an empty, disposable recovery database.');
  process.exit(0);
}
if (!source || !recovery || !mediaBase) throw new Error('Explicit source, recovery database and recovery media destination are required.');

const tables = ['categories', 'products', 'product_dimensions', 'product_variants', 'product_images', 'product_assets'];
const psql = (database, sql) => execFileSync('psql', [
  '-X', '-v', 'ON_ERROR_STOP=1', '-At', '--dbname', database, '-c', sql,
], { encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const identity = url => new URL(url).pathname;
if (identity(source) === identity(recovery)) {
  throw new Error('Use a distinct recovery database name.');
}
const publicObjects = psql(recovery, `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'`);
if (publicObjects !== '0') throw new Error('Recovery database public schema must be empty.');
const mediaOrigins = [mediaBase, imageBase].map(value => {
  const url = new URL(value);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) {
    throw new Error('Recovery delivery must use HTTPS or a loopback fixture.');
  }
  return url.href.replace(/\/+$/, '');
});

const records = database => tables.map(table => psql(database, `
  SELECT '${table}', count(*), md5(COALESCE(string_agg(md5(row_to_json(r)::text), ',' ORDER BY id), ''))
  FROM "${table}" r`));
const dir = mkdtempSync(path.join(os.tmpdir(), 'furniture-restore-'));
try {
  const dump = path.join(dir, 'catalogue.dump');
  const before = records(source);
  if (before[1]?.split('|')[1] === '0') throw new Error('Source catalogue is empty.');
  execFileSync('pg_dump', [source, '--format=custom', '--no-owner', '--no-acl', '-f', dump], { stdio: 'inherit', timeout: 120_000 });
  if (!statSync(dump).size) throw new Error('Backup file is empty.');
  execFileSync('pg_restore', ['--exit-on-error', '--single-transaction', '--no-owner', '--no-acl', '-d', recovery, dump], { stdio: 'inherit', timeout: 120_000 });
  const after = records(recovery);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Restored catalogue differs from source.');
  console.info(after.join('\n'));

  const refs = JSON.parse(psql(recovery, `
    SELECT COALESCE(json_agg(r), '[]') FROM (
      SELECT "storageKey" AS key, true AS image, NULL::text AS checksum FROM product_images
      UNION SELECT "storageKey", false, checksum FROM product_assets
      WHERE "isPublic" AND status = 'ready' AND stage = 'ar_ready' AND format <> 'blender_source'
    ) r`));
  if (!refs.length) throw new Error('Restore fixture must include verifiable media.');
  const { createHash } = await import('node:crypto');
  for (const { key, image, checksum } of refs) {
    if (!key || key.split('/').some(segment => !segment || segment === '..' || segment === '.')) {
      throw new Error('Invalid restored media key.');
    }
    const url = mediaOrigins[image ? 1 : 0] + '/' + key.split('/').map(encodeURIComponent).join('/');
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.body) throw new Error(`Recovery media request failed for ${key}.`);
    const hash = createHash('sha256');
    let size = 0;
    for await (const bytes of response.body) {
      size += bytes.length;
      if (size > 64 * 1024 * 1024) throw new Error(`Recovery media exceeds maximum size for ${key}.`);
      hash.update(bytes);
    }
    if (!size || (checksum && hash.digest('hex') !== checksum)) throw new Error(`Recovery media mismatch for ${key}.`);
  }
  console.info(`Restored catalogue and verified ${refs.length} public media references.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
