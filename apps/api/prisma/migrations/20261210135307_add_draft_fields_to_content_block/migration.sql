-- AlterTable
ALTER TABLE "asset" ADD COLUMN     "draft" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "content_block" ADD COLUMN     "draft" JSONB,
ADD COLUMN     "hasDraft" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publishedAt" TIMESTAMP(3);
