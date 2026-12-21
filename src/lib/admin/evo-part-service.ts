import { prisma } from "../prisma";
import { AdminDomainError } from "./errors";
import {
  EVO_PART_CATEGORIES,
  validateEvoPartCount,
  type EvoPartCategoryValue,
} from "./domain";
import {
  requireEnumValue,
  requireNonEmptyString,
  requireOptionalString,
  requireUuid,
  requireValidUrl,
} from "./validation";

export interface SaveEvoPartInput {
  id?: string | null;
  carId: string;
  category: unknown;
  name: string;
  imageUrl?: unknown;
}

export interface EvoPartSummary {
  id: string;
  carId: string;
  category: EvoPartCategoryValue;
  name: string;
  imageUrl: string | null;
  isActive: boolean;
}

export interface EvoPartListItem extends EvoPartSummary {
  configurationAssignmentCount: number;
}

/**
 * Creates or updates an Evo Part.
 *
 * The count check and insert run in a serializable transaction so concurrent
 * admin requests cannot silently exceed the 24-parts-per-Car limit.
 * No database operation is executed until this function is called by a
 * server-side action.
 */
export async function saveEvoPart(
  input: SaveEvoPartInput,
): Promise<EvoPartSummary> {
  const carId = requireUuid(input.carId, "Car");
  const name = requireNonEmptyString(input.name, "Evo Part name");
  const category = requireEnumValue(
    input.category,
    EVO_PART_CATEGORIES,
    "Evo Part category",
  );
  const imageUrlInput =
    input.imageUrl === undefined
      ? undefined
      : requireOptionalString(input.imageUrl, "Evo Part image URL");
  const imageUrl =
    imageUrlInput == null
      ? imageUrlInput
      : requireValidUrl(imageUrlInput, "Evo Part image URL", [
          "http:",
          "https:",
        ]);

  if (input.id) {
    const id = requireUuid(input.id, "Evo Part");

    return prisma.$transaction(
      async (tx) => {
        const existing = await tx.evoPart.findUnique({
          where: { id },
          select: { id: true, carId: true, category: true },
        });

        if (!existing) {
          throw new AdminDomainError("NOT_FOUND", "Evo Part was not found.");
        }

        if (existing.carId !== carId) {
          throw new AdminDomainError(
            "VALIDATION",
            "An Evo Part cannot be moved to another Car.",
          );
        }

        if (existing.category !== category) {
          const assignment = await tx.configurationEvoPart.findFirst({
            where: { evoPartId: id },
            select: { id: true },
          });

          if (assignment) {
            throw new AdminDomainError(
              "DEPENDENCY",
              "The category cannot be changed while this Evo Part is assigned to a Configuration.",
            );
          }
        }

        return tx.evoPart.update({
          where: { id },
          data: {
            name,
            category,
            ...(imageUrl !== undefined ? { imageUrl } : {}),
          },
          select: {
            id: true,
            carId: true,
            category: true,
            name: true,
            imageUrl: true,
            isActive: true,
          },
        }) as Promise<EvoPartSummary>;
      },
      { isolationLevel: "Serializable" },
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const car = await tx.car.findUnique({
        where: { id: carId },
        select: { id: true },
      });

      if (!car) {
        throw new AdminDomainError("NOT_FOUND", "Car was not found.");
      }

      const currentCount = await tx.evoPart.count({ where: { carId } });
      validateEvoPartCount(currentCount);

      return tx.evoPart.create({
        data: { carId, category, name, imageUrl: imageUrl ?? null },
        select: {
          id: true,
          carId: true,
          category: true,
          name: true,
          imageUrl: true,
          isActive: true,
        },
      }) as Promise<EvoPartSummary>;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function listEvoPartsForCar(
  carIdInput: string,
): Promise<EvoPartListItem[]> {
  const carId = requireUuid(carIdInput, "Car");
  const car = await prisma.car.findUnique({
    where: { id: carId },
    select: { id: true },
  });

  if (!car) {
    throw new AdminDomainError("NOT_FOUND", "Car was not found.");
  }

  const parts = await prisma.evoPart.findMany({
    where: { carId },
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
  });

  return parts.map(({ _count, ...part }) => ({
    ...part,
    configurationAssignmentCount: _count.configurationAssignments,
  }));
}

/**
 * An Evo Part cannot be deactivated while any active Configuration references
 * it. Inactive Configurations do not block deactivation.
 */
export async function setEvoPartActive(
  idInput: string,
  isActive: boolean,
): Promise<void> {
  const id = requireUuid(idInput, "Evo Part");

  await prisma.$transaction(
    async (tx) => {
      const part = await tx.evoPart.findUnique({
        where: { id },
        select: { id: true, isActive: true },
      });

      if (!part) {
        throw new AdminDomainError("NOT_FOUND", "Evo Part was not found.");
      }

      if (part.isActive === isActive) return;

      if (!isActive) {
        const activeAssignment = await tx.configurationEvoPart.findFirst({
          where: {
            evoPartId: id,
            configuration: { isActive: true },
          },
          select: { id: true },
        });

        if (activeAssignment) {
          throw new AdminDomainError(
            "DEPENDENCY",
            "This Evo Part is used by an active Configuration and cannot be deactivated.",
          );
        }
      }

      await tx.evoPart.update({
        where: { id },
        data: { isActive },
        select: { id: true },
      });
    },
    { isolationLevel: "Serializable" },
  );
}

export async function hardDeleteEvoPart(idInput: string): Promise<void> {
  const id = requireUuid(idInput, "Evo Part");

  await prisma.$transaction(
    async (tx) => {
      const part = await tx.evoPart.findUnique({
        where: { id },
        select: { id: true, isActive: true },
      });

      if (!part) {
        throw new AdminDomainError("NOT_FOUND", "Evo Part was not found.");
      }

      if (part.isActive) {
        throw new AdminDomainError(
          "CONFLICT",
          "Deactivate this Evo Part before deleting it.",
        );
      }

      const assignment = await tx.configurationEvoPart.findFirst({
        where: { evoPartId: id },
        select: { id: true },
      });

      if (assignment) {
        throw new AdminDomainError(
          "DEPENDENCY",
          "This Evo Part is assigned to a Configuration and cannot be deleted.",
        );
      }

      await tx.evoPart.delete({ where: { id } });
    },
    { isolationLevel: "Serializable" },
  );
}
