import type { Prisma } from '@prisma/client';
import { loadWorkspaceEnv } from '@furniture/config/node';
import { getPrismaClient } from './client';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './seedData';

loadWorkspaceEnv(import.meta.dirname);

async function main() {
  const prisma = getPrismaClient();

  for (const category of SEED_CATEGORIES) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: {
        slug: category.slug,
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
        parentId: category.parentId ?? null,
      },
      create: {
        id: category.id,
        slug: category.slug,
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
        parentId: category.parentId ?? null,
      },
    });
  }

  for (const product of SEED_PRODUCTS) {
    const metadataJson = product.metadata as unknown as Prisma.InputJsonValue;

    await prisma.product.upsert({
      where: { id: product.id },
      update: {
        sku: product.sku,
        slug: product.slug,
        name: product.name,
        subtitle: product.subtitle,
        description: product.description,
        categoryId: product.categoryId,
        priceCents: product.priceCents,
        currency: product.currency,
        status: product.status,
        metadata: metadataJson,
      },
      create: {
        id: product.id,
        sku: product.sku,
        slug: product.slug,
        name: product.name,
        subtitle: product.subtitle,
        description: product.description,
        categoryId: product.categoryId,
        priceCents: product.priceCents,
        currency: product.currency,
        status: product.status,
        metadata: metadataJson,
      },
    });

    await prisma.productDimension.upsert({
      where: { productId: product.id },
      update: {
        width: product.dimensions.width,
        depth: product.dimensions.depth,
        height: product.dimensions.height,
        seatHeight: product.dimensions.seatHeight ?? null,
        unit: product.dimensions.unit,
        weight: product.dimensions.weight ?? null,
        weightUnit: product.dimensions.weightUnit ?? null,
      },
      create: {
        productId: product.id,
        width: product.dimensions.width,
        depth: product.dimensions.depth,
        height: product.dimensions.height,
        seatHeight: product.dimensions.seatHeight ?? null,
        unit: product.dimensions.unit,
        weight: product.dimensions.weight ?? null,
        weightUnit: product.dimensions.weightUnit ?? null,
      },
    });

    for (const variant of product.variants) {
      const overrideJson = variant.dimensionsOverride
        ? (variant.dimensionsOverride as unknown as Prisma.InputJsonValue)
        : undefined;

      await prisma.productVariant.upsert({
        where: { id: variant.id },
        update: {
          productId: product.id,
          sku: variant.sku,
          name: variant.name,
          material: variant.material,
          finish: variant.finish,
          colorHex: variant.colorHex,
          priceCents: variant.priceCents,
          currency: variant.currency,
          isDefault: variant.isDefault,
          dimensionsOverride: overrideJson,
          imageIds: [...variant.imageIds],
        },
        create: {
          id: variant.id,
          productId: product.id,
          sku: variant.sku,
          name: variant.name,
          material: variant.material,
          finish: variant.finish,
          colorHex: variant.colorHex,
          priceCents: variant.priceCents,
          currency: variant.currency,
          isDefault: variant.isDefault,
          dimensionsOverride: overrideJson,
          imageIds: [...variant.imageIds],
        },
      });
    }

    for (const image of product.images) {
      await prisma.productImage.upsert({
        where: { id: image.id },
        update: {
          productId: product.id,
          variantId: image.variantId ?? null,
          role: image.role,
          storageKey: image.storageKey,
          url: image.url,
          alt: image.alt,
          width: image.width,
          height: image.height,
          sortOrder: image.sortOrder,
        },
        create: {
          id: image.id,
          productId: product.id,
          variantId: image.variantId ?? null,
          role: image.role,
          storageKey: image.storageKey,
          url: image.url,
          alt: image.alt,
          width: image.width,
          height: image.height,
          sortOrder: image.sortOrder,
        },
      });
    }

    for (const asset of product.assets) {
      const inspectionJson = asset.inspection
        ? (asset.inspection as unknown as Prisma.InputJsonValue)
        : undefined;

      await prisma.productAsset.upsert({
        where: { id: asset.id },
        update: {
          productId: product.id,
          variantId: asset.variantId ?? null,
          format: asset.format,
          storageKey: asset.storageKey,
          url: asset.url,
          version: asset.version,
          fileSizeBytes: asset.fileSizeBytes,
          status: asset.status,
          stage: asset.stage,
          isPublic: asset.isPublic,
          checksum: asset.checksum ?? null,
          inspectionReport: inspectionJson,
          reviewedBy: asset.reviewedBy ?? null,
          reviewedAt: asset.reviewedAt ? new Date(asset.reviewedAt) : null,
          reviewNotes: asset.reviewNotes ?? null,
        },
        create: {
          id: asset.id,
          productId: product.id,
          variantId: asset.variantId ?? null,
          format: asset.format,
          storageKey: asset.storageKey,
          url: asset.url,
          version: asset.version,
          fileSizeBytes: asset.fileSizeBytes,
          status: asset.status,
          stage: asset.stage,
          isPublic: asset.isPublic,
          checksum: asset.checksum ?? null,
          inspectionReport: inspectionJson,
          reviewedBy: asset.reviewedBy ?? null,
          reviewedAt: asset.reviewedAt ? new Date(asset.reviewedAt) : null,
          reviewNotes: asset.reviewNotes ?? null,
        },
      });
    }
  }

  console.info(
    `Seeded ${SEED_CATEGORIES.length} categories and ${SEED_PRODUCTS.length} products.`,
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('Database seed failed:', err);
  process.exit(1);
});
