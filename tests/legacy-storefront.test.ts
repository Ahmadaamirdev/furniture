import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Prisma, type PrismaClient } from '@prisma/client';
import { PrismaProductRepository } from '../packages/database/src/prismaRepositories';

function missingColumn(column: string) {
  return new Prisma.PrismaClientKnownRequestError('Unknown column', {
    code: 'P2022',
    clientVersion: 'test',
    meta: { column },
  });
}

void it('retries public detail without review columns on a legacy schema', async () => {
  const queries: Prisma.ProductFindFirstArgs[] = [];
  const prisma = {
    product: {
      findFirst(query: Prisma.ProductFindFirstArgs) {
        queries.push(query);
        return queries.length === 1
          ? Promise.reject(missingColumn('product_assets.inspectionReport'))
          : Promise.resolve(null);
      },
    },
  } as unknown as PrismaClient;

  assert.equal(await new PrismaProductRepository(prisma).findBySlug('soren-oak-bench'), null);
  assert.equal(queries.length, 2);
  assert.deepEqual(queries[1]?.where, { slug: 'soren-oak-bench', status: 'active' });
  const assets = queries[1]?.include?.assets;
  assert.ok(assets && typeof assets === 'object');
  assert.equal(assets.omit?.releaseId, true);
  assert.equal(assets.omit?.inspectionReport, true);
  assert.equal(assets.where?.isPublic, true);
  assert.ok(assets.where?.NOT);
});

void it('treats a missing release column as an empty AR filter and propagates unrelated schema errors', async () => {
  for (const column of ['t0.releaseId', 'products.categoryId']) {
    const error = missingColumn(column);
    const prisma = {
      $transaction: () => Promise.reject(error),
      product: { count: () => undefined, findMany: () => undefined },
    } as unknown as PrismaClient;
    const result = new PrismaProductRepository(prisma).findMany({ arOnly: true });

    if (column === 't0.releaseId') {
      assert.deepEqual(await result, { items: [], total: 0, page: 1, pageSize: 12, totalPages: 1 });
    } else {
      await assert.rejects(result, error);
    }
  }
});
