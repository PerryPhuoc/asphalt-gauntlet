/*
  Warnings:

  - A unique constraint covering the columns `[brand,name]` on the table `cars` will be added. If there are existing duplicate values, this will fail.
  - Made the column `brand` on table `cars` required. This step will fail if there are existing NULL values in that column.

*/
-- DropIndex
DROP INDEX "cars_name_key";

-- AlterTable
ALTER TABLE "cars" ALTER COLUMN "brand" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "cars_brand_name_key" ON "cars"("brand", "name");
