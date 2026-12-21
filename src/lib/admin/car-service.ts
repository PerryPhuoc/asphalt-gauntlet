import "server-only";

import { Prisma } from "../../../generated/prisma/client";
import {
  reconcileIdentities,
  type RecordIdentity,
} from "./record-service";
import { prisma } from "@/lib/prisma";

function requireId(value: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Car is required.");
  }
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
