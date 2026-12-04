ALTER TABLE "product_assets" ADD COLUMN "releaseId" TEXT;

CREATE UNIQUE INDEX "product_assets_scope_release_format_key"
ON "product_assets" ("productId", COALESCE("variantId", ''), "releaseId", format)
WHERE "releaseId" IS NOT NULL;
