-- CreateEnum
CREATE TYPE "setup_rank" AS ENUM ('stock', 'maxed', 'gold', 'evo');

-- CreateTable
CREATE TABLE "tracks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "map_name" TEXT,
    "variant_name" TEXT,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tracks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cars" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "setups" (
    "id" TEXT NOT NULL,
    "car_id" TEXT NOT NULL,
    "rank" "setup_rank" NOT NULL,
    "configuration_key" TEXT NOT NULL DEFAULT 'default',
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "setups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evo_setup_parts" (
    "id" TEXT NOT NULL,
    "setup_id" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "part_name" TEXT NOT NULL,
    "part_image_url" TEXT,

    CONSTRAINT "evo_setup_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "track_performances" (
    "id" TEXT NOT NULL,
    "track_id" TEXT NOT NULL,
    "setup_id" TEXT NOT NULL,
    "best_time_ms" INTEGER NOT NULL,
    "average_time_ms" INTEGER,
    "tutorial_url" TEXT,
    "source_url" TEXT,
    "notes" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "track_performances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cars_name_key" ON "cars"("name");

-- CreateIndex
CREATE INDEX "setups_car_id_idx" ON "setups"("car_id");

-- CreateIndex
CREATE UNIQUE INDEX "setups_car_id_rank_configuration_key_key" ON "setups"("car_id", "rank", "configuration_key");

-- CreateIndex
CREATE UNIQUE INDEX "evo_setup_parts_setup_id_slot_key" ON "evo_setup_parts"("setup_id", "slot");

-- CreateIndex
CREATE INDEX "track_performances_setup_id_idx" ON "track_performances"("setup_id");

-- CreateIndex
CREATE UNIQUE INDEX "track_performances_track_id_setup_id_key" ON "track_performances"("track_id", "setup_id");

-- AddForeignKey
ALTER TABLE "setups" ADD CONSTRAINT "setups_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "cars"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evo_setup_parts" ADD CONSTRAINT "evo_setup_parts_setup_id_fkey" FOREIGN KEY ("setup_id") REFERENCES "setups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "track_performances" ADD CONSTRAINT "track_performances_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "track_performances" ADD CONSTRAINT "track_performances_setup_id_fkey" FOREIGN KEY ("setup_id") REFERENCES "setups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
