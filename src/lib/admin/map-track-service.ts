import "server-only";

import { Prisma } from "../../../generated/prisma/client";
import { reconcileIdentities } from "./record-service";
import { prisma } from "@/lib/prisma";

export type SaveMapInput = {
  name: string;
  imageUrl: string | null;
  logoUrl: string | null;
};

export type SaveTrackInput = {
  mapId: string;
  name: string;
  imageUrl: string | null;
};

function requireId(value: string, label: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} is required.`);
  }
}

function normalizeRequiredText(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
}

function normalizeOptionalUrl(value: string | null, label: string): string | null {
  if (value === null || value.trim() === "") return null;

  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(`${label} must be a valid URL or empty.`);
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`${label} must use HTTP or HTTPS.`);
  }

  return url.toString();
}

function normalizeMapInput(input: SaveMapInput) {
  return {
    name: normalizeRequiredText(input.name, "Map name"),
    imageUrl: normalizeOptionalUrl(input.imageUrl, "Map image URL"),
    logoUrl: normalizeOptionalUrl(input.logoUrl, "Map logo URL"),
  };
}

function normalizeTrackInput(input: SaveTrackInput) {
  return {
    mapId: input.mapId,
    name: normalizeRequiredText(input.name, "Track name"),
    imageUrl: normalizeOptionalUrl(input.imageUrl, "Track image URL"),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function listMapsForAdmin() {
  return prisma.map.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      imageUrl: true,
      isActive: true,
      tracks: {
        orderBy: { name: "asc" },
        select: {
          id: true,
          mapId: true,
          name: true,
          imageUrl: true,
          isActive: true,
        },
      },
    },
  });
}

/** Create a Map. Map names are unique. */
export async function createMap(input: SaveMapInput) {
  const data = normalizeMapInput(input);

  try {
    return await prisma.map.create({ data });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new Error("A Map with this name already exists.");
    }
    throw error;
  }
}

/** Update a Map without changing or deleting its Tracks. */
export async function updateMap(
  mapId: string,
  input: SaveMapInput,
) {
  requireId(mapId, "Map");
  const data = normalizeMapInput(input);

  try {
    return await prisma.map.update({
      where: { id: mapId },
      data,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new Error("A Map with this name already exists.");
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new Error("Map not found.");
    }
    throw error;
  }
}

/** Create a Track under an existing active Map. */
export async function createTrack(input: SaveTrackInput) {
  const data = normalizeTrackInput(input);
  requireId(data.mapId, "Map");

  const map = await prisma.map.findUnique({
    where: { id: data.mapId },
    select: { id: true, isActive: true },
  });

  if (!map) throw new Error("The selected Map does not exist.");
  if (!map.isActive) throw new Error("Cannot add a Track to an inactive Map.");

  return prisma.track.create({ data });
}

/** Update a Track's Map, name or image. Existing Records remain attached. */
export async function updateTrack(
  trackId: string,
  input: SaveTrackInput,
) {
  requireId(trackId, "Track");
  const data = normalizeTrackInput(input);
  requireId(data.mapId, "Map");

  const [track, map] = await Promise.all([
    prisma.track.findUnique({
      where: { id: trackId },
      select: { id: true, mapId: true },
    }),
    prisma.map.findUnique({
      where: { id: data.mapId },
      select: { id: true, isActive: true },
    }),
  ]);

  if (!track) throw new Error("Track not found.");
  if (!map) throw new Error("The selected Map does not exist.");
  if (track.mapId !== map.id && !map.isActive) {
    throw new Error("A Track cannot be moved to an inactive Map.");
  }

  try {
    return await prisma.track.update({
      where: { id: trackId },
      data,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new Error("Track not found.");
    }
    throw error;
  }
}

/**
 * Deactivate a Track and all its Records in one transaction.
 * The parent Map remains active.
 */
export async function deactivateTrack(trackId: string) {
  requireId(trackId, "Track");

  return prisma.$transaction(
    async (tx) => {
      const track = await tx.track.findUnique({
        where: { id: trackId },
        select: { id: true, isActive: true },
      });

      if (!track) throw new Error("Track not found.");

      const affectedRecords = await tx.record.findMany({
        where: { trackId },
        select: { trackId: true, bestTimeMs: true },
      });

      await tx.track.update({
        where: { id: trackId },
        data: { isActive: false },
      });

      await tx.record.updateMany({
        where: { trackId, isActive: true },
        data: { isActive: false },
      });

      await reconcileIdentities(tx, affectedRecords);

      return tx.track.findUniqueOrThrow({
        where: { id: trackId },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Reactivate a Track only when its parent Map is active.
 * Records are intentionally not reactivated automatically.
 */
export async function reactivateTrack(trackId: string) {
  requireId(trackId, "Track");

  return prisma.$transaction(
    async (tx) => {
      const track = await tx.track.findUnique({
        where: { id: trackId },
        select: {
          id: true,
          map: { select: { isActive: true } },
        },
      });

      if (!track) throw new Error("Track not found.");
      if (!track.map.isActive) {
        throw new Error("Reactivate the parent Map before reactivating this Track.");
      }

      return tx.track.update({
        where: { id: trackId },
        data: { isActive: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Deactivate a Map, its Tracks and all Records on those Tracks atomically.
 */
export async function deactivateMap(mapId: string) {
  requireId(mapId, "Map");

  return prisma.$transaction(
    async (tx) => {
      const map = await tx.map.findUnique({
        where: { id: mapId },
        select: {
          id: true,
          isActive: true,
          tracks: { select: { id: true } },
        },
      });

      if (!map) throw new Error("Map not found.");

      const trackIds = map.tracks.map((track) => track.id);
      const affectedRecords =
        trackIds.length > 0
          ? await tx.record.findMany({
              where: {
                trackId: { in: trackIds },
              },
              select: { trackId: true, bestTimeMs: true },
            })
          : [];

      await tx.map.update({
        where: { id: mapId },
        data: { isActive: false },
      });

      if (trackIds.length > 0) {
        await tx.track.updateMany({
          where: { id: { in: trackIds } },
          data: { isActive: false },
        });

        await tx.record.updateMany({
          where: { trackId: { in: trackIds }, isActive: true },
          data: { isActive: false },
        });
      }

      await reconcileIdentities(tx, affectedRecords);

      return tx.map.findUniqueOrThrow({
        where: { id: mapId },
        include: { tracks: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Reactivate a Map only. Tracks and Records stay inactive until explicitly
 * reactivated by the administrator.
 */
export async function reactivateMap(mapId: string) {
  requireId(mapId, "Map");

  try {
    return await prisma.map.update({
      where: { id: mapId },
      data: { isActive: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new Error("Map not found.");
    }
    throw error;
  }
}

/** Hard-delete a Track only after deactivation and removal of all Records. */
export async function hardDeleteTrack(trackId: string): Promise<void> {
  requireId(trackId, "Track");

  await prisma.$transaction(
    async (tx) => {
      const track = await tx.track.findUnique({
        where: { id: trackId },
        select: { id: true, isActive: true },
      });

      if (!track) throw new Error("Track not found.");
      if (track.isActive) {
        throw new Error("Deactivate the Track before permanently deleting it.");
      }

      const recordCount = await tx.record.count({
        where: { trackId },
      });

      if (recordCount > 0) {
        throw new Error(
          `Cannot delete this Track while ${recordCount} Record(s) remain. Delete the Records first.`,
        );
      }

      const tiePackageCount = await tx.tiePackage.count({
        where: { trackId },
      });

      if (tiePackageCount > 0) {
        throw new Error(
          "Cannot delete this Track while Tie Packages remain. Resolve them first.",
        );
      }

      await tx.track.delete({ where: { id: trackId } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/** Hard-delete a Map only after deactivation and removal of all Tracks. */
export async function hardDeleteMap(mapId: string): Promise<void> {
  requireId(mapId, "Map");

  await prisma.$transaction(
    async (tx) => {
      const map = await tx.map.findUnique({
        where: { id: mapId },
        select: { id: true, isActive: true },
      });

      if (!map) throw new Error("Map not found.");
      if (map.isActive) {
        throw new Error("Deactivate the Map before permanently deleting it.");
      }

      const trackCount = await tx.track.count({
        where: { mapId },
      });

      if (trackCount > 0) {
        throw new Error(
          `Cannot delete this Map while ${trackCount} Track(s) remain. Delete the Tracks first.`,
        );
      }

      await tx.map.delete({ where: { id: mapId } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
