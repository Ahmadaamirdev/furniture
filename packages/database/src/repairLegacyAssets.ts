import { loadWorkspaceEnv } from '@furniture/config/node';
import { getPrismaClient } from './client';

import { LEGACY_MISMATCHED_ASSETS } from './legacyAssetMismatches';

async function main() {
  loadWorkspaceEnv(import.meta.dirname);
  const prisma = getPrismaClient();

  let repairedCount = 0;
  for (const target of LEGACY_MISMATCHED_ASSETS) {
    const result = await prisma.productAsset.updateMany({
      where: {
        productId: target.productId,
        storageKey: target.storageKey,
        status: { in: ['ready', 'processing'] },
      },
      data: {
        status: 'deprecated',
        stage: 'blender_optimized',
        isPublic: false,
        reviewNotes: target.reason,
      },
    });
    repairedCount += result.count;
  }

  console.info(`Legacy asset repair complete. Updated ${repairedCount} rows.`);
  await prisma.$disconnect();
}

const isEntry =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isEntry) {
  main().catch((err) => {
    console.error('Legacy asset repair failed:', err);
    process.exit(1);
  });
}
