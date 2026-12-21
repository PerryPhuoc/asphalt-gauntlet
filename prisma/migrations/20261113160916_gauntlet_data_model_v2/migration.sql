/*
  Warnings:

  - You are about to drop the column `rank` on the `setups` table. All the data in the column will be lost.
  - You are about to drop the `evo_setup_parts` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[car_id,stage,star_level,configuration_key]` on the table `setups` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `max_star_level` to the `cars` table without a default value. This is not possible if the table is not empty.
  - Added the required column `stage` to the `setups` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "car_class" AS ENUM ('D', 'C', 'B', 'A', 'S');

-- CreateEnum
CREATE TYPE "setup_stage" AS ENUM ('stock', 'star', 'max', 'gold', 'evo');

-- CreateEnum
CREATE TYPE "evo_part_category" AS ENUM ('engine', 'drivetrain', 'nitro_system', 'nitro_gain_kit', 'special_part');

-- CreateEnum
CREATE TYPE "evo_part_archetype" AS ENUM ('light', 'neutral', 'heavy', 'overload');

-- DropForeignKey
ALTER TABLE "evo_setup_parts" DROP CONSTRAINT "evo_setup_parts_setup_id_fkey";

-- DropIndex
DROP INDEX "setups_car_id_rank_configuration_key_key";

-- AlterTable
ALTER TABLE "cars" ADD COLUMN     "class" "car_class",
ADD COLUMN     "max_star_level" INTEGER NOT NULL,
ADD COLUMN     "supports_evo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "setups" DROP COLUMN "rank",
ADD COLUMN     "eip_acceleration" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "eip_handling" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "eip_nitro" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "eip_top_speed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "stage" "setup_stage" NOT NULL,
ADD COLUMN     "star_level" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "track_performances" ADD COLUMN     "is_default_for_tie" BOOLEAN NOT NULL DEFAULT false;

-- DropTable
DROP TABLE "evo_setup_parts";

-- DropEnum
DROP TYPE "setup_rank";

-- CreateTable
CREATE TABLE "evo_parts" (
    "id" TEXT NOT NULL,
    "car_id" TEXT NOT NULL,
    "category" "evo_part_category" NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "archetype" "evo_part_archetype" NOT NULL,

    CONSTRAINT "evo_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "setup_evo_parts" (
    "id" TEXT NOT NULL,
    "setup_id" TEXT NOT NULL,
    "part_id" TEXT NOT NULL,
    "category" "evo_part_category" NOT NULL,

    CONSTRAINT "setup_evo_parts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "evo_parts_car_id_category_idx" ON "evo_parts"("car_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "setup_evo_parts_setup_id_category_key" ON "setup_evo_parts"("setup_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "setup_evo_parts_setup_id_part_id_key" ON "setup_evo_parts"("setup_id", "part_id");

-- CreateIndex
CREATE UNIQUE INDEX "setups_car_id_stage_star_level_configuration_key_key" ON "setups"("car_id", "stage", "star_level", "configuration_key");

-- CreateIndex
CREATE INDEX "track_performances_track_id_best_time_ms_idx" ON "track_performances"("track_id", "best_time_ms");

-- AddForeignKey
ALTER TABLE "evo_parts" ADD CONSTRAINT "evo_parts_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "cars"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "setup_evo_parts" ADD CONSTRAINT "setup_evo_parts_setup_id_fkey" FOREIGN KEY ("setup_id") REFERENCES "setups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "setup_evo_parts" ADD CONSTRAINT "setup_evo_parts_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "evo_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

TRUNCATE TABLE "cars", "setups", "tracks" CASCADE;