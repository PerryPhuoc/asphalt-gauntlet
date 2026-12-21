import "server-only";

import { Prisma } from "../../../generated/prisma/client";
import {
  reconcileIdentities,
  type RecordIdentity,
} from "./record-service";
import { prisma } from "@/lib/prisma";

const CAR_CLASSES = ["D", "C", "B", "A", "S"] as const;

export type SaveCarInput = {
  id?: string | null;
  brand: string;
  name: string;
  carClass: (typeof CAR_CLASSES)[number];
  imageUrl: string | null;
  maxStarLevel: number;
};

function requireId(value: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Car is required.");
  }
}

export async function listAdminCars() {
  return prisma.car.findMany({
    orderBy: [{ brand: "asc" }, { name: "asc" }],
    select: {
      id: true,
      brand: true,
      name: true,
      class: true,
      imageUrl: true,
      maxStarLevel: true,
      isActive: true,
      configurations: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          carId: true,
          fixedProgression: true,
          starLevel: true,
          nonFixedProgression: true,
          evoWeight: true,
          isActive: true,
          evoAssignments: {
            orderBy: { slot: "asc" },
            select: {
              evoPartId: true,
              slot: true,
              isKeyPart: true,
              part: {
                select: {
                  id: true,
                  name: true,
                  category: true,
                  imageUrl: true,
                  isActive: true,
                },
              },
            },
          },
          _count: { select: { records: true } },
        },
      },
      evoParts: {
        orderBy: [{ category: "asc" }, { name: "asc" }],
        select: {
          id: true,
          carId: true,
          category: true,
          name: true,
          imageUrl: true,
          isActive: true,
          _count: { select: { configurationAssignments: true } },
        },
      },
      _count: { select: { configurations: true, evoParts: true } },
    },
  });
}

export async function saveCar(input: SaveCarInput) {
  const brand = input.brand.trim();
  const name = input.name.trim();

  if (!brand || !name) throw new Error("Car brand and name are required.");
  if (brand.length > 100 || name.length > 100) {
    throw new Error("Car brand and name must not exceed 100 characters.");
  }
  if (!CAR_CLASSES.includes(input.carClass)) {
    throw new Error("Please select a valid car class.");
  }
  if (
    !Number.isSafeInteger(input.maxStarLevel) ||
    input.maxStarLevel < 1 ||
    input.maxStarLevel > 6
  ) {
    throw new Error("Maximum star level must be between 1 and 6.");
  }

  const data = {
    brand,
    name,
    class: input.carClass,
    imageUrl: input.imageUrl,
    maxStarLevel: input.maxStarLevel,
  };

  if (input.id) {
    requireId(input.id);
    return prisma.car.update({ where: { id: input.id }, data });
  }

  return prisma.car.create({ data });
}

/**
 * Deactivate a Car and its dependent Configurations, Evo Parts and Records
 * atomically, then reconcile all affected Tie Package identities.
 */
export async function deactivateCar(carId: string) {
  requireId(carId);

  return prisma.$transaction(
    async (tx) => {
      const car = await tx.car.findUnique({
        where: { id: carId },
        select: {
          id: true,
          configurations: { select: { id: true } },
          evoParts: { select: { id: true } },
        },
      });

      if (!car) {
        throw new Error("Car not found.");
      }

      const configurationIds = car.configurations.map(({ id }) => id);
      const evoPartIds = car.evoParts.map(({ id }) => id);
      const identities: RecordIdentity[] =
        configurationIds.length > 0
          ? await tx.record.findMany({
              where: { configurationId: { in: configurationIds } },
              select: { trackId: true, bestTimeMs: true },
            })
          : [];

      await tx.car.update({
        where: { id: carId },
        data: { isActive: false },
      });

      if (configurationIds.length > 0) {
        await tx.configuration.updateMany({
          where: { id: { in: configurationIds }, isActive: true },
          data: { isActive: false },
        });
      }

      if (evoPartIds.length > 0) {
        const activeAssignment = await tx.configurationEvoPart.findFirst({
          where: {
            evoPartId: { in: evoPartIds },
            configuration: { isActive: true },
          },
          select: { id: true },
        });

        if (activeAssignment) {
          throw new Error(
            "Cannot deactivate this Car while an active Configuration references one of its Evo Parts.",
          );
        }

        await tx.evoPart.updateMany({
          where: { id: { in: evoPartIds }, isActive: true },
          data: { isActive: false },
        });
      }

      if (configurationIds.length > 0) {
        await tx.record.updateMany({
          where: {
            configurationId: { in: configurationIds },
            isActive: true,
          },
          data: { isActive: false },
        });
      }

      await reconcileIdentities(tx, identities);

      return tx.car.findUniqueOrThrow({
        where: { id: carId },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Reactivate only the Car. Dependent Configurations, Evo Parts and Records
 * remain inactive until explicitly restored.
 */
export async function reactivateCar(carId: string) {
  requireId(carId);

  return prisma.$transaction(
    async (tx) => {
      const car = await tx.car.findUnique({
        where: { id: carId },
        select: { id: true },
      });

      if (!car) {
        throw new Error("Car not found.");
      }

      return tx.car.update({
        where: { id: carId },
        data: { isActive: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/** Hard-delete an inactive Car only after all dependent entities are removed. */
export async function hardDeleteCar(carId: string): Promise<void> {
  requireId(carId);

  await prisma.$transaction(
    async (tx) => {
      const car = await tx.car.findUnique({
        where: { id: carId },
        select: { id: true, isActive: true },
      });

      if (!car) throw new Error("Car not found.");
      if (car.isActive) {
        throw new Error("Deactivate the Car before permanently deleting it.");
      }

      const [configurationCount, evoPartCount, recordCount] =
        await Promise.all([
          tx.configuration.count({ where: { carId } }),
          tx.evoPart.count({ where: { carId } }),
          tx.record.count({ where: { configuration: { carId } } }),
        ]);

      if (configurationCount > 0 || evoPartCount > 0 || recordCount > 0) {
        throw new Error(
          "Remove this Car's Records, Configurations, and Evo Parts before permanently deleting it.",
        );
      }

      await tx.car.delete({ where: { id: carId } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
