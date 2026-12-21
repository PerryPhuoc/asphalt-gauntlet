-- Create Maps table
CREATE TABLE "maps" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "maps_pkey" PRIMARY KEY ("id")
);

-- Create one Map for each distinct existing map name.
-- Null or empty map names are grouped under "Unassigned Map".
INSERT INTO "maps" ("id", "name", "image_url", "is_active")
SELECT
    'map_' || md5(normalized_name),
    normalized_name,
    NULL,
    true
FROM (
    SELECT DISTINCT
        CASE
            WHEN "map_name" IS NULL OR BTRIM("map_name") = ''
                THEN 'Unassigned Map'
            ELSE "map_name"
        END AS normalized_name
    FROM "tracks"
) AS existing_maps;

-- Add map_id as nullable first so existing rows can be migrated.
ALTER TABLE "tracks"
ADD COLUMN "map_id" TEXT;

-- Associate each existing Track with its corresponding Map.
UPDATE "tracks"
SET "map_id" = maps."id"
FROM "maps"
WHERE maps."name" = CASE
    WHEN "tracks"."map_name" IS NULL
         OR BTRIM("tracks"."map_name") = ''
        THEN 'Unassigned Map'
    ELSE "tracks"."map_name"
END;

-- Make the relationship required after all existing rows are assigned.
ALTER TABLE "tracks"
ALTER COLUMN "map_id" SET NOT NULL;

-- Remove the old map_name column.
ALTER TABLE "tracks"
DROP COLUMN "map_name";

-- Create indexes and relationship constraint.
CREATE UNIQUE INDEX "maps_name_key" ON "maps"("name");

CREATE INDEX "tracks_map_id_idx" ON "tracks"("map_id");

ALTER TABLE "tracks"
ADD CONSTRAINT "tracks_map_id_fkey"
FOREIGN KEY ("map_id")
REFERENCES "maps"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;