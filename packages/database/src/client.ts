import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __furniturePrisma?: PrismaClient;
};

/**
 * Shared PrismaClient singleton for server runtimes (`apps/api`, `apps/worker`).
 * Reused across hot reloads in development to prevent connection-pool exhaustion.
 */
export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.__furniturePrisma) {
    globalForPrisma.__furniturePrisma = new PrismaClient({
      log:
        process.env.NODE_ENV === 'development'
          ? ['warn', 'error']
          : ['error'],
    });
  }
  return globalForPrisma.__furniturePrisma;
}
