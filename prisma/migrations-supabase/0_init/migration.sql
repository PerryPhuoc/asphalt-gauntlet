-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "car_class" AS ENUM ('D', 'C', 'B', 'A', 'S');

-- CreateEnum
CREATE TYPE "fixed_progression" AS ENUM ('STOCK', 'STAR', 'MAX', 'GOLD');

-- CreateEnum
CREATE TYPE "non_fixed_progression" AS ENUM ('NONE', 'EVO', 'OC');

-- CreateEnum
CREATE TYPE "evo_weight" AS ENUM ('LIGHT', 'NEUTRAL', 'HEAVY', 'OVERLOAD');

-- CreateEnum
CREATE TYPE "evo_part_category" AS ENUM ('ENGINE', 'DRIVETRAIN', 'NITRO_SYSTEM', 'NITRO_GAIN_KIT', 'SPECIAL_PACK');

-- CreateTable
CREATE TABLE "cars" (
    "id" UUID NOT NULL,
    "brand" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "class" "car_class" NOT NULL,
    "max_star_level" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configurations" (
    "id" UUID NOT NULL,
    "car_id" UUID NOT NULL,
    "fixed_progression" "fixed_progression" NOT NULL,
    "star_level" INTEGER,
    "non_fixed_progression" "non_fixed_progression" NOT NULL DEFAULT 'NONE',
    "evo_weight" "evo_weight",
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evo_parts" (
    "id" UUID NOT NULL,
    "car_id" UUID NOT NULL,
    "category" "evo_part_category" NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "evo_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuration_evo_parts" (
    "id" UUID NOT NULL,
    "configuration_id" UUID NOT NULL,
    "evo_part_id" UUID NOT NULL,
    "slot" "evo_part_category" NOT NULL,
    "is_key_part" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuration_evo_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maps" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "logo_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "maps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracks" (
    "id" UUID NOT NULL,
    "map_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tracks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "records" (
    "id" UUID NOT NULL,
    "track_id" UUID NOT NULL,
    "configuration_id" UUID NOT NULL,
    "best_time_ms" INTEGER NOT NULL,
    "average_time_ms" INTEGER NOT NULL,
    "youtube_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tie_packages" (
    "id" UUID NOT NULL,
    "track_id" UUID NOT NULL,
    "best_time_ms" INTEGER NOT NULL,
    "default_record_id" UUID,
    "needs_default" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tie_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tie_package_members" (
    "id" UUID NOT NULL,
    "tie_package_id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tie_package_members_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cars_brand_name_key" ON "cars"("brand", "name");

-- CreateIndex
CREATE INDEX "configurations_car_id_idx" ON "configurations"("car_id");

-- CreateIndex
CREATE INDEX "evo_parts_car_id_category_idx" ON "evo_parts"("car_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "evo_parts_id_category_key" ON "evo_parts"("id", "category");

-- CreateIndex
CREATE INDEX "configuration_evo_parts_evo_part_id_idx" ON "configuration_evo_parts"("evo_part_id");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_evo_parts_configuration_id_slot_key" ON "configuration_evo_parts"("configuration_id", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "configuration_evo_parts_configuration_id_evo_part_id_key" ON "configuration_evo_parts"("configuration_id", "evo_part_id");

-- CreateIndex
CREATE UNIQUE INDEX "maps_name_key" ON "maps"("name");

-- CreateIndex
CREATE INDEX "tracks_map_id_idx" ON "tracks"("map_id");

-- CreateIndex
CREATE INDEX "records_track_id_best_time_ms_idx" ON "records"("track_id", "best_time_ms");

-- CreateIndex
CREATE INDEX "records_configuration_id_idx" ON "records"("configuration_id");

-- CreateIndex
CREATE UNIQUE INDEX "records_track_id_configuration_id_key" ON "records"("track_id", "configuration_id");

-- CreateIndex
CREATE INDEX "tie_packages_default_record_id_idx" ON "tie_packages"("default_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "tie_packages_track_id_best_time_ms_key" ON "tie_packages"("track_id", "best_time_ms");

-- CreateIndex
CREATE UNIQUE INDEX "tie_package_members_record_id_key" ON "tie_package_members"("record_id");

-- CreateIndex
CREATE UNIQUE INDEX "tie_package_members_tie_package_id_record_id_key" ON "tie_package_members"("tie_package_id", "record_id");

-- AddForeignKey
ALTER TABLE "configurations" ADD CONSTRAINT "configurations_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "cars"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evo_parts" ADD CONSTRAINT "evo_parts_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "cars"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "configuration_evo_parts" ADD CONSTRAINT "configuration_evo_parts_configuration_id_fkey" FOREIGN KEY ("configuration_id") REFERENCES "configurations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "configuration_evo_parts" ADD CONSTRAINT "configuration_evo_parts_evo_part_id_slot_fkey" FOREIGN KEY ("evo_part_id", "slot") REFERENCES "evo_parts"("id", "category") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracks" ADD CONSTRAINT "tracks_map_id_fkey" FOREIGN KEY ("map_id") REFERENCES "maps"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_configuration_id_fkey" FOREIGN KEY ("configuration_id") REFERENCES "configurations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tie_packages" ADD CONSTRAINT "tie_packages_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tie_packages" ADD CONSTRAINT "tie_packages_default_record_id_fkey" FOREIGN KEY ("default_record_id") REFERENCES "records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tie_package_members" ADD CONSTRAINT "tie_package_members_tie_package_id_fkey" FOREIGN KEY ("tie_package_id") REFERENCES "tie_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tie_package_members" ADD CONSTRAINT "tie_package_members_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "cars"
ADD CONSTRAINT "cars_max_star_level_positive_check"
CHECK ("max_star_level" > 0);

-- AddCheckConstraint
ALTER TABLE "configurations"
ADD CONSTRAINT "configurations_star_level_consistency_check"
CHECK (
    (
        "fixed_progression" = 'STAR'
        AND "star_level" IS NOT NULL
        AND "star_level" > 0
    )
    OR
    (
        "fixed_progression" <> 'STAR'
        AND "star_level" IS NULL
    )
);

-- AddCheckConstraint
ALTER TABLE "configurations"
ADD CONSTRAINT "configurations_evo_consistency_check"
CHECK (
    (
        "non_fixed_progression" = 'EVO'
        AND "fixed_progression" = 'GOLD'
        AND "evo_weight" IS NOT NULL
    )
    OR
    (
        "non_fixed_progression" IN ('NONE', 'OC')
        AND "evo_weight" IS NULL
    )
);

-- AddCheckConstraint
ALTER TABLE "records"
ADD CONSTRAINT "records_best_time_positive_check"
CHECK ("best_time_ms" > 0);

-- AddCheckConstraint
ALTER TABLE "records"
ADD CONSTRAINT "records_average_time_gte_best_time_check"
CHECK ("average_time_ms" >= "best_time_ms");

-- AddCheckConstraint
ALTER TABLE "tie_packages"
ADD CONSTRAINT "tie_packages_best_time_positive_check"
CHECK ("best_time_ms" > 0);

-- AddCheckConstraint
ALTER TABLE "tie_packages"
ADD CONSTRAINT "tie_packages_default_state_check"
CHECK (
    (
        "needs_default" = true
        AND "default_record_id" IS NULL
    )
    OR
    (
        "needs_default" = false
        AND "default_record_id" IS NOT NULL
    )
);