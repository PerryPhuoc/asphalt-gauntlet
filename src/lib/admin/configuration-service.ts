import "server-only";

import { Prisma } from "../../../generated/prisma/client";
import {
  reconcileIdentities,
  type RecordIdentity,
} from "./record-service";
import { prisma } from "@/lib/prisma";

type FixedProgression = "STOCK" | "STAR" | "MAX" | "GOLD";
type NonFixedProgression = "NONE" | "EVO" | "OC";
type EvoWeight = "LIGHT" | "NEUTRAL" | "HEAVY" | "OVERLOAD";
type EvoPartCategory =
  | "ENGINE"
  | "DRIVETRAIN"
  | "NITRO_SYSTEM"
  | "NITRO_GAIN_KIT"
  | "SPECIAL_PACK";

export type ConfigurationEvoPartInput = {
  evoPartId: string;
  slot: EvoPartCategory;
  isKeyPart: boolean;
};

export type SaveConfigurationInput = {
  carId: string;
  fixedProgression: FixedProgression;
  starLevel: number | null;
  nonFixedProgression: NonFixedProgression;
  evoWeight: EvoWeight | null;
  evoParts: ConfigurationEvoPartInput[];
};

export type UpdateConfigurationInput = SaveConfigurationInput & {
  id: string;
  /** Must be true when the current Record count is greater than zero. */
  confirmAffectedRecords?: boolean;
  /** Count returned by getConfigurationRecordCount; prevents stale confirmation. */
  expectedRecordCount?: number;
};

const FIXED_PROGRESSIONS = new Set<FixedProgression>([
  "STOCK",
  "STAR",
  "MAX",
  "GOLD",
]);

const NON_FIXED_PROGRESSIONS = new Set<NonFixedProgression>([
  "NONE",
  "EVO",
  "OC",
]);

const EVO_WEIGHTS = new Set<EvoWeight>([
  "LIGHT",
  "NEUTRAL",
  "HEAVY",
  "OVERLOAD",
]);

const EVO_PART_CATEGORIES = new Set<EvoPartCategory>([
  "ENGINE",
  "DRIVETRAIN",
  "NITRO_SYSTEM",
  "NITRO_GAIN_KIT",
  "SPECIAL_PACK",
]);

function requireId(value: string, label: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} is required.`);
  }
}

function validateConfigurationInput(input: SaveConfigurationInput): void {
  if (!FIXED_PROGRESSIONS.has(input.fixedProgression)) {
    throw new Error("Invalid fixed progression.");
  }

  if (!NON_FIXED_PROGRESSIONS.has(input.nonFixedProgression)) {
    throw new Error("Invalid non-fixed progression.");
  }

  if (input.fixedProgression === "STAR") {
    if (
      !Number.isInteger(input.starLevel) ||
      input.starLevel === null ||
      input.starLevel < 1
    ) {
      throw new Error("STAR progression requires a positive integer star level.");
    }
  } else if (input.starLevel !== null) {
    throw new Error("Star level must be null unless fixed progression is STAR.");
  }

  if (input.nonFixedProgression === "EVO") {
    if (input.fixedProgression !== "GOLD") {
      throw new Error("EVO progression requires GOLD fixed progression.");
    }

    if (input.evoWeight === null || !EVO_WEIGHTS.has(input.evoWeight)) {
      throw new Error("EVO progression requires a manually selected Evo Weight.");
    }

    if (input.evoParts.length === 0) {
      throw new Error("An EVO Configuration requires at least one Evo Part.");
    }
  } else {
    if (input.evoWeight !== null) {
      throw new Error("Evo Weight must be null unless progression is EVO.");
    }

    if (input.evoParts.length !== 0) {
      throw new Error("Only EVO Configurations can have Evo Part assignments.");
    }
  }
}

async function validateCar(
  tx: Prisma.TransactionClient,
  input: SaveConfigurationInput,
): Promise<void> {
  requireId(input.carId, "Car");

  const car = await tx.car.findUnique({
    where: { id: input.carId },
    select: { id: true, maxStarLevel: true },
  });

  if (!car) {
    throw new Error("The selected Car does not exist.");
  }

  if (
    input.fixedProgression === "STAR" &&
    input.starLevel !== null &&
    input.starLevel > car.maxStarLevel
  ) {
    throw new Error(
      `Star level cannot exceed the Car's maximum of ${car.maxStarLevel}.`,
    );
  }
}

async function validateEvoParts(
  tx: Prisma.TransactionClient,
  carId: string,
  assignments: ConfigurationEvoPartInput[],
): Promise<void> {
  if (assignments.length === 0) return;

  const usedSlots = new Set<EvoPartCategory>();
  const usedPartIds = new Set<string>();

  for (const assignment of assignments) {
    requireId(assignment.evoPartId, "Evo Part");

    if (!EVO_PART_CATEGORIES.has(assignment.slot)) {
      throw new Error("An Evo Part assignment has an invalid slot.");
    }

    if (usedSlots.has(assignment.slot)) {
      throw new Error(`Only one Evo Part may be assigned to ${assignment.slot}.`);
    }

    if (usedPartIds.has(assignment.evoPartId)) {
      throw new Error("The same Evo Part cannot be assigned more than once.");
    }

    usedSlots.add(assignment.slot);
    usedPartIds.add(assignment.evoPartId);
  }

  const parts = await tx.evoPart.findMany({
    where: { id: { in: [...usedPartIds] } },
    select: {
      id: true,
      carId: true,
      category: true,
      isActive: true,
    },
  });

  if (parts.length !== usedPartIds.size) {
    throw new Error("One or more selected Evo Parts do not exist.");
  }

  const partsById = new Map(parts.map((part) => [part.id, part]));

  for (const assignment of assignments) {
    const part = partsById.get(assignment.evoPartId);

    if (!part) {
      throw new Error("A selected Evo Part could not be found.");
    }

    if (part.carId !== carId) {
      throw new Error("Every Evo Part must belong to the Configuration's Car.");
    }

    if (part.category !== assignment.slot) {
      throw new Error("Each Evo Part category must match its assigned slot.");
    }

    if (!part.isActive) {
      throw new Error("Inactive Evo Parts cannot be assigned.");
    }
  }
}

async function createInTransaction(
  tx: Prisma.TransactionClient,
  input: SaveConfigurationInput,
) {
  validateConfigurationInput(input);
  await validateCar(tx, input);
  await validateEvoParts(tx, input.carId, input.evoParts);

  const configuration = await tx.configuration.create({
    data: {
      carId: input.carId,
      fixedProgression: input.fixedProgression,
      starLevel: input.starLevel,
      nonFixedProgression: input.nonFixedProgression,
      evoWeight: input.evoWeight,
    },
  });

  if (input.evoParts.length > 0) {
    await tx.configurationEvoPart.createMany({
      data: input.evoParts.map((part) => ({
        configurationId: configuration.id,
        evoPartId: part.evoPartId,
        slot: part.slot,
        isKeyPart: part.isKeyPart,
      })),
    });
  }

  return configuration;
}

/**
 * Create a Configuration from the Records workflow.
 * The Configuration and its Evo assignments are committed atomically.
 */
export async function createConfiguration(input: SaveConfigurationInput) {
  return prisma.$transaction(
    async (tx) => {
      const car = await tx.car.findUnique({
        where: { id: input.carId },
        select: { isActive: true },
      });
      if (!car) throw new Error("The selected Car does not exist.");
      if (!car.isActive) {
        throw new Error("Create a Configuration only for an active Car.");
      }
      return createInTransaction(tx, input);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Return all referencing Records, including inactive Records.
 * In-place edits affect every Record that references this Configuration.
 */
export async function getConfigurationRecordCount(
  configurationId: string,
): Promise<number> {
  requireId(configurationId, "Configuration");

  const exists = await prisma.configuration.findUnique({
    where: { id: configurationId },
    select: { id: true },
  });

  if (!exists) {
    throw new Error("Configuration not found.");
  }

  return prisma.record.count({
    where: { configurationId },
  });
}

/**
 * Update a Configuration in place.
 * If Records reference it, the caller must confirm the current count returned
 * by getConfigurationRecordCount before this operation can proceed.
 */
export async function updateConfiguration(input: UpdateConfigurationInput) {
  requireId(input.id, "Configuration");

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.configuration.findUnique({
        where: { id: input.id },
        select: { id: true, carId: true },
      });

      if (!existing) {
        throw new Error("Configuration not found.");
      }

      if (existing.carId !== input.carId) {
        throw new Error("A Configuration cannot be moved to another Car.");
      }

      const currentRecordCount = await tx.record.count({
        where: { configurationId: input.id },
      });

      if (currentRecordCount > 0) {
        if (
          input.confirmAffectedRecords !== true ||
          input.expectedRecordCount !== currentRecordCount
        ) {
          throw new Error(
            `This edit affects ${currentRecordCount} Record(s). ` +
              "Refresh the count and confirm the impact before saving.",
          );
        }
      }

      validateConfigurationInput(input);
      await validateCar(tx, input);
      await validateEvoParts(tx, input.carId, input.evoParts);

      await tx.configuration.update({
        where: { id: input.id },
        data: {
          fixedProgression: input.fixedProgression,
          starLevel: input.starLevel,
          nonFixedProgression: input.nonFixedProgression,
          evoWeight: input.evoWeight,
        },
      });

      await tx.configurationEvoPart.deleteMany({
        where: { configurationId: input.id },
      });

      if (input.evoParts.length > 0) {
        await tx.configurationEvoPart.createMany({
          data: input.evoParts.map((part) => ({
            configurationId: input.id,
            evoPartId: part.evoPartId,
            slot: part.slot,
            isKeyPart: part.isKeyPart,
          })),
        });
      }

      return tx.configuration.findUniqueOrThrow({
        where: { id: input.id },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Duplicate a Configuration for editing.
 * The original and all its Records remain unchanged.
 */
export async function duplicateConfiguration(configurationId: string) {
  requireId(configurationId, "Configuration");

  return prisma.$transaction(
    async (tx) => {
      const original = await tx.configuration.findUnique({
        where: { id: configurationId },
        select: {
          isActive: true,
          carId: true,
          car: { select: { isActive: true } },
          fixedProgression: true,
          starLevel: true,
          nonFixedProgression: true,
          evoWeight: true,
        },
      });

      if (!original) {
        throw new Error("Configuration not found.");
      }
      if (!original.isActive || !original.car.isActive) {
        throw new Error(
          "Only an active Configuration on an active Car can be duplicated.",
        );
      }

      const evoParts = await tx.configurationEvoPart.findMany({
        where: { configurationId },
        select: {
          evoPartId: true,
          slot: true,
          isKeyPart: true,
        },
      });

      return createInTransaction(tx, {
        carId: original.carId,
        fixedProgression: original.fixedProgression,
        starLevel: original.starLevel,
        nonFixedProgression: original.nonFixedProgression,
        evoWeight: original.evoWeight,
        evoParts,
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Deactivate a Configuration and its Records atomically, then reconcile every
 * affected Tie Package identity.
 */
export async function deactivateConfiguration(configurationId: string) {
  requireId(configurationId, "Configuration");

  return prisma.$transaction(
    async (tx) => {
      const configuration = await tx.configuration.findUnique({
        where: { id: configurationId },
        select: { id: true },
      });

      if (!configuration) {
        throw new Error("Configuration not found.");
      }

      const identities: RecordIdentity[] = await tx.record.findMany({
        where: { configurationId },
        select: { trackId: true, bestTimeMs: true },
      });

      await tx.configuration.update({
        where: { id: configurationId },
        data: { isActive: false },
      });

      await tx.record.updateMany({
        where: { configurationId, isActive: true },
        data: { isActive: false },
      });

      await reconcileIdentities(tx, identities);

      return tx.configuration.findUniqueOrThrow({
        where: { id: configurationId },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Reactivate only the Configuration. Its parent Car and assigned Evo Parts
 * must be active; its Records remain inactive until explicitly restored.
 */
export async function reactivateConfiguration(configurationId: string) {
  requireId(configurationId, "Configuration");

  return prisma.$transaction(
    async (tx) => {
      const configuration = await tx.configuration.findUnique({
        where: { id: configurationId },
        select: {
          id: true,
          car: { select: { isActive: true } },
          evoAssignments: {
            select: { part: { select: { isActive: true } } },
          },
        },
      });

      if (!configuration) {
        throw new Error("Configuration not found.");
      }
      if (!configuration.car.isActive) {
        throw new Error("Reactivate the owning Car before this Configuration.");
      }
      if (configuration.evoAssignments.some(({ part }) => !part.isActive)) {
        throw new Error("Reactivate assigned Evo Parts before this Configuration.");
      }

      return tx.configuration.update({
        where: { id: configurationId },
        data: { isActive: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/** Hard-delete an inactive Configuration with no Records or Evo assignments. */
export async function hardDeleteConfiguration(
  configurationId: string,
): Promise<void> {
  requireId(configurationId, "Configuration");

  await prisma.$transaction(
    async (tx) => {
      const configuration = await tx.configuration.findUnique({
        where: { id: configurationId },
        select: { id: true, isActive: true },
      });

      if (!configuration) throw new Error("Configuration not found.");
      if (configuration.isActive) {
        throw new Error(
          "Deactivate the owning Car before permanently deleting this Configuration.",
        );
      }

      const [recordCount, assignmentCount] = await Promise.all([
        tx.record.count({ where: { configurationId } }),
        tx.configurationEvoPart.count({ where: { configurationId } }),
      ]);

      if (recordCount > 0) {
        throw new Error(
          `Cannot delete this Configuration while ${recordCount} Record(s) reference it.`,
        );
      }
      if (assignmentCount > 0) {
        throw new Error(
          "Remove this Configuration's Evo Part assignments before deleting it.",
        );
      }

      await tx.configuration.delete({ where: { id: configurationId } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
