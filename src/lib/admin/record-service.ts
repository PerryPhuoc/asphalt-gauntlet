import "server-only";

import { Prisma } from "../../../generated/prisma/client";
import {
  deduplicateTiePackageIdentities,
  getTiePackageReconciliationPlan,
} from "./tie-package-reconciliation";
import { prisma } from "@/lib/prisma";

export type SaveRecordInput = {
  trackId: string;
  configurationId: string;
  bestTimeMs: number;
  averageTimeMs: number;
  youtubeUrl: string | null;
};

export type UpdateRecordInput = SaveRecordInput & {
  id: string;
};

export type RecordIdentity = {
  trackId: string;
  bestTimeMs: number;
};

function requireId(value: string, label: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} is required.`);
  }
}

function validateTimes(bestTimeMs: number, averageTimeMs: number): void {
  if (!Number.isSafeInteger(bestTimeMs) || bestTimeMs <= 0) {
    throw new Error("Best time must be a positive integer number of milliseconds.");
  }

  if (!Number.isSafeInteger(averageTimeMs) || averageTimeMs <= 0) {
    throw new Error("Average time must be a positive integer number of milliseconds.");
  }

  if (averageTimeMs < bestTimeMs) {
    throw new Error("Average time must be greater than or equal to best time.");
  }
}

function normalizeYouTubeUrl(value: string | null): string | null {
  if (value === null || value.trim() === "") return null;

  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid YouTube URL or leave the field empty.");
  }

  const allowedHosts = new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtube-nocookie.com",
    "youtube-nocookie.com",
  ]);

  if (url.protocol !== "https:" || !allowedHosts.has(url.hostname.toLowerCase())) {
    throw new Error("The video link must be an HTTPS YouTube URL.");
  }

  return url.toString();
}

function validateInput(input: SaveRecordInput): string | null {
  requireId(input.trackId, "Track");
  requireId(input.configurationId, "Configuration");
  validateTimes(input.bestTimeMs, input.averageTimeMs);
  return normalizeYouTubeUrl(input.youtubeUrl);
}

async function validateActiveParents(
  tx: Prisma.TransactionClient,
  input: Pick<SaveRecordInput, "trackId" | "configurationId">,
): Promise<void> {
  const [track, configuration] = await Promise.all([
    tx.track.findUnique({
      where: { id: input.trackId },
      select: {
        id: true,
        isActive: true,
        map: { select: { isActive: true } },
      },
    }),
    tx.configuration.findUnique({
      where: { id: input.configurationId },
      select: {
        id: true,
        isActive: true,
        car: { select: { isActive: true } },
      },
    }),
  ]);

  if (!track) throw new Error("The selected Track does not exist.");
  if (!track.isActive || !track.map.isActive) {
    throw new Error("The selected Track or its Map is inactive.");
  }

  if (!configuration) {
    throw new Error("The selected Configuration does not exist.");
  }
  if (!configuration.isActive || !configuration.car.isActive) {
    throw new Error("The selected Configuration or its Car is inactive.");
  }
}

async function validateParentsExist(
  tx: Prisma.TransactionClient,
  input: Pick<SaveRecordInput, "trackId" | "configurationId">,
): Promise<void> {
  const [track, configuration] = await Promise.all([
    tx.track.findUnique({
      where: { id: input.trackId },
      select: { id: true },
    }),
    tx.configuration.findUnique({
      where: { id: input.configurationId },
      select: { id: true },
    }),
  ]);

  if (!track) throw new Error("The selected Track does not exist.");
  if (!configuration) {
    throw new Error("The selected Configuration does not exist.");
  }
}

async function findDuplicateRecord(
  tx: Prisma.TransactionClient,
  trackId: string,
  configurationId: string,
  excludeId?: string,
) {
  return tx.record.findFirst({
    where: {
      trackId,
      configurationId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
}

async function reconcileTiePackage(
  tx: Prisma.TransactionClient,
  identity: RecordIdentity,
): Promise<void> {
  const matchingActiveRecords = await tx.record.findMany({
    where: {
      trackId: identity.trackId,
      bestTimeMs: identity.bestTimeMs,
      isActive: true,
      track: {
        is: {
          isActive: true,
          map: { is: { isActive: true } },
        },
      },
      configuration: {
        is: {
          isActive: true,
          car: { is: { isActive: true } },
        },
      },
    },
    select: { id: true },
  });

  const memberRecordIds = matchingActiveRecords.map((record) => record.id);
  const existingPackage = await tx.tiePackage.findFirst({
    where: {
      trackId: identity.trackId,
      bestTimeMs: identity.bestTimeMs,
    },
    select: {
      id: true,
      defaultRecordId: true,
      needsDefault: true,
    },
  });

  const plan = getTiePackageReconciliationPlan(
    existingPackage,
    memberRecordIds,
  );

  if (plan.kind === "delete") {
    if (existingPackage) {
      await tx.tiePackageMember.deleteMany({
        where: { tiePackageId: existingPackage.id },
      });
      await tx.tiePackage.delete({
        where: { id: existingPackage.id },
      });
    }
    return;
  }

  const tiePackage = existingPackage
    ? await tx.tiePackage.update({
        where: { id: existingPackage.id },
        data: {
          defaultRecordId: plan.defaultRecordId,
          needsDefault: plan.needsDefault,
        },
        select: { id: true },
      })
    : await tx.tiePackage.create({
        data: {
          trackId: identity.trackId,
          bestTimeMs: identity.bestTimeMs,
          defaultRecordId: plan.defaultRecordId,
          needsDefault: plan.needsDefault,
        },
        select: { id: true },
      });

  await tx.tiePackageMember.deleteMany({
    where: { tiePackageId: tiePackage.id },
  });

  await tx.tiePackageMember.createMany({
    data: plan.memberRecordIds.map((recordId) => ({
      tiePackageId: tiePackage.id,
      recordId,
    })),
  });
}

export async function reconcileIdentities(
  tx: Prisma.TransactionClient,
  identities: RecordIdentity[],
): Promise<void> {
  for (const identity of deduplicateTiePackageIdentities(identities)) {
    await reconcileTiePackage(tx, identity);
  }
}

/**
 * Create a Record for one Track + Configuration pair.
 * A duplicate pair must be edited instead of creating a second Record.
 * Tie Package formation and membership are part of the same transaction.
 */
export async function createRecord(input: SaveRecordInput) {
  const youtubeUrl = validateInput(input);

  return prisma.$transaction(
    async (tx) => {
      await validateActiveParents(tx, input);

      const duplicate = await findDuplicateRecord(
        tx,
        input.trackId,
        input.configurationId,
      );

      if (duplicate) {
        throw new Error(
          "A Record already exists for this Track and Configuration. Edit the existing Record instead.",
        );
      }

      const record = await tx.record.create({
        data: {
          trackId: input.trackId,
          configurationId: input.configurationId,
          bestTimeMs: input.bestTimeMs,
          averageTimeMs: input.averageTimeMs,
          youtubeUrl,
          isActive: true,
        },
      });

      await reconcileTiePackage(tx, {
        trackId: record.trackId,
        bestTimeMs: record.bestTimeMs,
      });

      return record;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Update a Record. Any old and new tie identities are reconciled atomically.
 */
export async function updateRecord(input: UpdateRecordInput) {
  requireId(input.id, "Record");
  const youtubeUrl = validateInput(input);

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.record.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          trackId: true,
          bestTimeMs: true,
          isActive: true,
        },
      });

      if (!existing) throw new Error("Record not found.");

      if (existing.isActive) {
        await validateActiveParents(tx, input);
      } else {
        await validateParentsExist(tx, input);
      }

      const duplicate = await findDuplicateRecord(
        tx,
        input.trackId,
        input.configurationId,
        input.id,
      );

      if (duplicate) {
        throw new Error(
          "A Record already exists for this Track and Configuration. Edit the existing Record instead.",
        );
      }

      const updated = await tx.record.update({
        where: { id: input.id },
        data: {
          trackId: input.trackId,
          configurationId: input.configurationId,
          bestTimeMs: input.bestTimeMs,
          averageTimeMs: input.averageTimeMs,
          youtubeUrl,
        },
      });

      await reconcileIdentities(tx, [
        { trackId: existing.trackId, bestTimeMs: existing.bestTimeMs },
        { trackId: updated.trackId, bestTimeMs: updated.bestTimeMs },
      ]);

      return updated;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Record soft deletion / reactivation.
 * Reactivation is allowed only while its Track, Map, Configuration and Car
 * are active. Tie membership is recalculated in the same transaction.
 */
export async function setRecordActive(recordId: string, isActive: boolean) {
  requireId(recordId, "Record");

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.record.findUnique({
        where: { id: recordId },
        select: {
          id: true,
          trackId: true,
          configurationId: true,
          bestTimeMs: true,
          isActive: true,
        },
      });

      if (!existing) throw new Error("Record not found.");
      if (existing.isActive === isActive) return existing;

      if (isActive) {
        await validateActiveParents(tx, {
          trackId: existing.trackId,
          configurationId: existing.configurationId,
        });
      }

      const updated = await tx.record.update({
        where: { id: recordId },
        data: { isActive },
      });

      await reconcileTiePackage(tx, {
        trackId: existing.trackId,
        bestTimeMs: existing.bestTimeMs,
      });

      return updated;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Permanently delete a Record only after it has been deactivated.
 * Tie Package membership is reconciled before the Record is removed.
 */
export async function hardDeleteRecord(recordId: string): Promise<void> {
  requireId(recordId, "Record");

  await prisma.$transaction(
    async (tx) => {
      const existing = await tx.record.findUnique({
        where: { id: recordId },
        select: {
          id: true,
          trackId: true,
          bestTimeMs: true,
          isActive: true,
          tiePackageMember: {
            select: {
              tiePackage: {
                select: {
                  trackId: true,
                  bestTimeMs: true,
                },
              },
            },
          },
          defaultForPackages: {
            select: {
              id: true,
              trackId: true,
              bestTimeMs: true,
            },
          },
        },
      });

      if (!existing) throw new Error("Record not found.");
      if (existing.isActive) {
        throw new Error("Deactivate the Record before permanently deleting it.");
      }

      const affectedIdentities: RecordIdentity[] = [
        {
          trackId: existing.trackId,
          bestTimeMs: existing.bestTimeMs,
        },
        ...existing.defaultForPackages.map(({ trackId, bestTimeMs }) => ({
          trackId,
          bestTimeMs,
        })),
      ];

      if (existing.tiePackageMember) {
        affectedIdentities.push({
          trackId: existing.tiePackageMember.tiePackage.trackId,
          bestTimeMs: existing.tiePackageMember.tiePackage.bestTimeMs,
        });
      }

      if (existing.defaultForPackages.length > 0) {
        await tx.tiePackage.updateMany({
          where: {
            id: { in: existing.defaultForPackages.map(({ id }) => id) },
          },
          data: {
            defaultRecordId: null,
            needsDefault: true,
          },
        });
      }

      await tx.tiePackageMember.deleteMany({
        where: { recordId },
      });

      await tx.record.delete({
        where: { id: recordId },
      });

      await reconcileIdentities(tx, affectedIdentities);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Select the explicit default member for an existing Tie Package.
 * No automatic fallback is performed by the lifecycle service.
 */
export async function setTiePackageDefault(
  tiePackageId: string,
  recordId: string,
) {
  requireId(tiePackageId, "Tie Package");
  requireId(recordId, "Default Record");

  return prisma.$transaction(
    async (tx) => {
      const tiePackage = await tx.tiePackage.findUnique({
        where: { id: tiePackageId },
        select: { id: true },
      });

      if (!tiePackage) throw new Error("Tie Package not found.");

      const member = await tx.tiePackageMember.findFirst({
        where: {
          tiePackageId,
          recordId,
          record: {
            is: {
              isActive: true,
              track: {
                is: {
                  isActive: true,
                  map: { is: { isActive: true } },
                },
              },
              configuration: {
                is: {
                  isActive: true,
                  car: { is: { isActive: true } },
                },
              },
            },
          },
        },
        select: { id: true },
      });

      if (!member) {
        throw new Error("The default must be an active member of this Tie Package.");
      }

      return tx.tiePackage.update({
        where: { id: tiePackageId },
        data: {
          defaultRecordId: recordId,
          needsDefault: false,
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/** Admin read model: include inactive Records and unresolved Tie Packages. */
export async function listAdminRecords() {
  const [records, tiePackages] = await Promise.all([
    prisma.record.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        trackId: true,
        configurationId: true,
        bestTimeMs: true,
        averageTimeMs: true,
        youtubeUrl: true,
        isActive: true,
        track: {
          select: {
            id: true,
            name: true,
            isActive: true,
            map: { select: { id: true, name: true, isActive: true } },
          },
        },
        configuration: {
          select: {
            id: true,
            carId: true,
            fixedProgression: true,
            starLevel: true,
            nonFixedProgression: true,
            evoWeight: true,
            isActive: true,
            car: {
              select: {
                id: true,
                brand: true,
                name: true,
                isActive: true,
              },
            },
          },
        },
      },
    }),
    prisma.tiePackage.findMany({
      where: { needsDefault: true },
      orderBy: [{ trackId: "asc" }, { bestTimeMs: "asc" }],
      select: {
        id: true,
        trackId: true,
        bestTimeMs: true,
        defaultRecordId: true,
        needsDefault: true,
        track: {
          select: {
            id: true,
            name: true,
            map: { select: { name: true } },
          },
        },
        members: {
          orderBy: { recordId: "asc" },
          select: {
            recordId: true,
            record: {
              select: {
                id: true,
                configuration: {
                  select: {
                    car: { select: { brand: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  return { records, tiePackages };
}
