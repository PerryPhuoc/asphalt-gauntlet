"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  verifyAdminSession,
  destroyAdminSession,
} from "@/lib/admin-auth";
import {
  createTrack,
  deactivateMap,
  deactivateTrack,
  reactivateMap,
  reactivateTrack,
  updateTrack,
} from "@/lib/admin/map-track-service";
import { deactivateCar, reactivateCar } from "@/lib/admin/car-service";
import {
  deactivateConfiguration,
  reactivateConfiguration,
} from "@/lib/admin/configuration-service";
import {
  hardDeleteEvoPart as hardDeleteEvoPartService,
  listEvoPartsForCar,
  saveEvoPart as saveEvoPartService,
  setEvoPartActive as setEvoPartActiveService,
  type EvoPartListItem,
} from "@/lib/admin/evo-part-service";
import {
  EVO_PART_CATEGORIES,
  type EvoPartCategoryValue,
} from "@/lib/admin/domain";
import { isAdminDomainError } from "@/lib/admin/errors";

const CAR_CLASSES = ["D", "C", "B", "A", "S"] as const;
type CarClassValue = (typeof CAR_CLASSES)[number];

type SaveCarInput = {
    id: string | null;
    brand: string;
    name: string;
    carClass: string;
    imageUrl: string;
    maxStarLevel: number;
  };

type SaveMapInput = {
    id: string | null;
    name: string;
    logoUrl: string;
    imageUrl: string;
};

type SaveTrackInput = {
  id: string | null;
  mapId: string;
  name: string;
  imageUrl: string;
};

type SaveEvoPartInput = {
  id: string | null;
  carId: string;
  category: string;
  name: string;
  imageUrl: string;
};

type ActionResult = {
  success: boolean;
  message: string;
};

type EvoPartListActionResult = ActionResult & {
  parts: EvoPartListItem[];
};

function validateImageUrl(value: string): string | null {
  if (!value.trim()) return null;

  try {
    const url = new URL(value.trim());

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "Image URL must use HTTP or HTTPS.";
    }
  } catch {
    return "Please enter a valid image URL.";
  }

  return null;
}

function isDuplicateError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function validateCar(input: SaveCarInput): string | null {
    if (!input.brand.trim()) {
      return "Car brand is required.";
    }
  
    if (input.brand.trim().length > 100) {
      return "Car brand must not exceed 100 characters.";
    }
  
    if (!input.name.trim()) {
      return "Car name is required.";
    }
  
    if (input.name.trim().length > 100) {
      return "Car name must not exceed 100 characters.";
    }
  
    if (!CAR_CLASSES.includes(input.carClass as CarClassValue)) {
      return "Please select a valid car class.";
    }
  
    if (
      !Number.isInteger(input.maxStarLevel) ||
      input.maxStarLevel < 1 ||
      input.maxStarLevel > 6
    ) {
      return "Maximum star level must be between 1 and 6.";
    }
  
    return validateImageUrl(input.imageUrl);
  }

  function validateMap(input: SaveMapInput): string | null {
    if (!input.name.trim()) {
      return "Map name is required.";
    }
  
    if (input.name.trim().length > 100) {
      return "Map name must not exceed 100 characters.";
    }
  
    const logoUrlError = validateImageUrl(input.logoUrl);
  
    if (logoUrlError) {
      return `Map logo: ${logoUrlError}`;
    }
  
    const imageUrlError = validateImageUrl(input.imageUrl);
  
    if (imageUrlError) {
      return `Map image: ${imageUrlError}`;
    }
  
    return null;
  }

function validateTrack(input: SaveTrackInput): string | null {
  if (!input.mapId.trim()) {
    return "Please select a Map.";
  }

  if (!input.name.trim()) {
    return "Track name is required.";
  }

  if (input.name.trim().length > 100) {
    return "Track name must not exceed 100 characters.";
  }

  return validateImageUrl(input.imageUrl);
}

function validateEvoPart(input: SaveEvoPartInput): string | null {
  if (!input || typeof input !== "object") {
    return "Invalid Evo Part details.";
  }

  if (
    input.id !== null &&
    (typeof input.id !== "string" || !input.id.trim())
  ) {
    return "Invalid Evo Part ID.";
  }

  if (typeof input.carId !== "string" || !input.carId.trim()) {
    return "Please select a Car.";
  }

  if (typeof input.name !== "string" || !input.name.trim()) {
    return "Evo Part name is required.";
  }

  if (
    typeof input.category !== "string" ||
    !EVO_PART_CATEGORIES.includes(input.category as EvoPartCategoryValue)
  ) {
    return "Please select a valid Evo Part category.";
  }

  if (typeof input.imageUrl !== "string") {
    return "Evo Part image URL must be text.";
  }

  return validateImageUrl(input.imageUrl);
}

export async function saveCar(
    input: SaveCarInput,
  ): Promise<ActionResult> {
    if (!(await verifyAdminSession())) {
      return { success: false, message: "Your Admin session has expired." };
    }
  
    const validationError = validateCar(input);
  
    if (validationError) {
      return { success: false, message: validationError };
    }
  
    const data = {
      brand: input.brand.trim(),
      name: input.name.trim(),
      class: input.carClass as CarClassValue,
      imageUrl: input.imageUrl.trim() || null,
      maxStarLevel: input.maxStarLevel,
    };
  
    try {
      if (input.id) {
        await prisma.car.update({
          where: { id: input.id },
          data,
        });
      } else {
        await prisma.car.create({ data });
      }
  
      revalidatePath("/admin");
      revalidatePath("/");
  
      return {
        success: true,
        message: input.id
          ? "Car updated successfully."
          : "Car created successfully.",
      };
    } catch (error) {
      if (isDuplicateError(error)) {
        return {
          success: false,
          message: "A car with this brand and name already exists.",
        };
      }
  
      console.error("Failed to save car:", error);
  
      return {
        success: false,
        message: "Unable to save this car. Please try again.",
      };
    }
  }

export async function getEvoPartsForCar(
  carId: string,
): Promise<EvoPartListActionResult> {
  if (!(await verifyAdminSession())) {
    return {
      success: false,
      message: "Your Admin session has expired.",
      parts: [],
    };
  }

  try {
    const parts = await listEvoPartsForCar(carId);
    return { success: true, message: "", parts };
  } catch (error) {
    if (isAdminDomainError(error)) {
      return { success: false, message: error.message, parts: [] };
    }

    console.error("Failed to load Evo Parts:", error);
    return {
      success: false,
      message: "Unable to load Evo Parts for this Car. Please try again.",
      parts: [],
    };
  }
}

export async function saveEvoPart(
  input: SaveEvoPartInput,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  const validationError = validateEvoPart(input);
  if (validationError) {
    return { success: false, message: validationError };
  }

  try {
    await saveEvoPartService({
      ...input,
      category: input.category as EvoPartCategoryValue,
    });

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: input.id
        ? "Evo Part updated successfully."
        : "Evo Part created successfully.",
    };
  } catch (error) {
    if (isAdminDomainError(error)) {
      return { success: false, message: error.message };
    }

    console.error("Failed to save Evo Part:", error);
    return {
      success: false,
      message: "Unable to save this Evo Part. Please try again.",
    };
  }
}

export async function setEvoPartActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (typeof isActive !== "boolean") {
    return { success: false, message: "Invalid Evo Part status." };
  }

  try {
    await setEvoPartActiveService(id, isActive);

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: isActive
        ? "Evo Part restored successfully."
        : "Evo Part deactivated successfully.",
    };
  } catch (error) {
    if (isAdminDomainError(error)) {
      return { success: false, message: error.message };
    }

    console.error("Failed to update Evo Part status:", error);
    return {
      success: false,
      message: "Unable to update this Evo Part. Please try again.",
    };
  }
}

export async function hardDeleteEvoPart(id: string): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await hardDeleteEvoPartService(id);

    revalidatePath("/admin");
    revalidatePath("/");

    return { success: true, message: "Evo Part deleted permanently." };
  } catch (error) {
    if (isAdminDomainError(error)) {
      return { success: false, message: error.message };
    }

    console.error("Failed to delete Evo Part:", error);
    return {
      success: false,
      message: "Unable to delete this Evo Part. Please try again.",
    };
  }
}

export async function setCarActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (!id.trim()) {
    return { success: false, message: "Invalid car ID." };
  }

  try {
    if (isActive) {
      await reactivateCar(id);
    } else {
      await deactivateCar(id);
    }

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: isActive
        ? "Car restored successfully."
        : "Car deactivated successfully.",
    };
  } catch (error) {
    console.error("Failed to update car status:", error);

    return {
      success: false,
      message: "Unable to update this car. Please try again.",
    };
  }
}

export async function setConfigurationActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (!id.trim()) {
    return { success: false, message: "Invalid Configuration ID." };
  }

  try {
    if (isActive) {
      await reactivateConfiguration(id);
    } else {
      await deactivateConfiguration(id);
    }

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: isActive
        ? "Configuration restored successfully."
        : "Configuration deactivated successfully.",
    };
  } catch (error) {
    console.error("Failed to update Configuration status:", error);

    return {
      success: false,
      message: "Unable to update this Configuration. Please try again.",
    };
  }
}

export async function saveMap(
  input: SaveMapInput,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  const validationError = validateMap(input);

  if (validationError) {
    return { success: false, message: validationError };
  }

    const data = {
        name: input.name.trim(),
        logoUrl: input.logoUrl.trim() || null,
        imageUrl: input.imageUrl.trim() || null,
    };

  try {
    if (input.id) {
      await prisma.map.update({
        where: { id: input.id },
        data,
      });
    } else {
      await prisma.map.create({ data });
    }

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: input.id
        ? "Map updated successfully."
        : "Map created successfully.",
    };
  } catch (error) {
    if (isDuplicateError(error)) {
      return {
        success: false,
        message: "A Map with this name already exists.",
      };
    }

    console.error("Failed to save Map:", error);

    return {
      success: false,
      message: "Unable to save this Map. Please try again.",
    };
  }
}

export async function setMapActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (!id.trim()) {
    return { success: false, message: "Invalid Map ID." };
  }

  try {
    if (isActive) {
      await reactivateMap(id);
    } else {
      await deactivateMap(id);
    }

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: isActive
        ? "Map restored successfully."
        : "Map deactivated successfully. Its Tracks are now unavailable to players.",
    };
  } catch (error) {
    console.error("Failed to update Map status:", error);

    return {
      success: false,
      message: "Unable to update this Map. Please try again.",
    };
  }
}

export async function saveTrack(
  input: SaveTrackInput,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  const validationError = validateTrack(input);

  if (validationError) {
    return { success: false, message: validationError };
  }

  try {
    const data = {
      mapId: input.mapId,
      name: input.name.trim(),
      imageUrl: input.imageUrl.trim() || null,
    };

    if (input.id) {
      await updateTrack(input.id, data);
    } else {
      await createTrack(data);
    }

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: input.id
        ? "Track updated successfully."
        : "Track created successfully.",
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "The selected Map does not exist."
    ) {
      return { success: false, message: error.message };
    }

    console.error("Failed to save Track:", error);

    return {
      success: false,
      message: "Unable to save this Track. Please try again.",
    };
  }
}

export async function setTrackActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (!id.trim()) {
    return { success: false, message: "Invalid Track ID." };
  }

  try {
    if (isActive) {
      await reactivateTrack(id);
    } else {
      await deactivateTrack(id);
    }

    revalidatePath("/admin");
    revalidatePath("/");

    return {
      success: true,
      message: isActive
        ? "Track restored successfully."
        : "Track deactivated successfully.",
    };
  } catch (error) {
    console.error("Failed to update Track status:", error);

    return {
      success: false,
      message: "Unable to update this Track. Please try again.",
    };
  }
}

export async function logoutAdmin() {
  await destroyAdminSession();
  redirect("/admin/login");
}