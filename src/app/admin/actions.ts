"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  verifyAdminSession,
  destroyAdminSession,
} from "@/lib/admin-auth";
import {
  createMap,
  createTrack,
  deactivateMap,
  deactivateTrack,
  hardDeleteMap as hardDeleteMapService,
  hardDeleteTrack as hardDeleteTrackService,
  reactivateMap,
  reactivateTrack,
  updateMap,
  updateTrack,
} from "@/lib/admin/map-track-service";
import {
  deactivateCar,
  hardDeleteCar as hardDeleteCarService,
  reactivateCar,
  saveCar as saveCarService,
} from "@/lib/admin/car-service";
import {
  createConfiguration,
  deactivateConfiguration,
  duplicateConfiguration as duplicateConfigurationService,
  getConfigurationRecordCount as getConfigurationRecordCountService,
  hardDeleteConfiguration as hardDeleteConfigurationService,
  reactivateConfiguration,
  updateConfiguration,
  type SaveConfigurationInput,
} from "@/lib/admin/configuration-service";
import {
  createRecord,
  hardDeleteRecord as hardDeleteRecordService,
  setRecordActive as setRecordActiveService,
  setTiePackageDefault as setTiePackageDefaultService,
  updateRecord,
  type SaveRecordInput,
} from "@/lib/admin/record-service";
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

function getActionFailureMessage(error: unknown, fallback: string): string {
  const isObject = typeof error === "object" && error !== null;
  const code =
    isObject && "code" in error && typeof error.code === "string"
      ? error.code
      : null;
  const name =
    isObject && "name" in error && typeof error.name === "string"
      ? error.name
      : null;

  if (code === "P2021" || code === "P2022") {
    return "The current database schema is incompatible with this operation. Contact an administrator before retrying.";
  }

  if (
    code === "P1000" ||
    code === "P1001" ||
    code === "P1002" ||
    code === "P1017" ||
    name === "PrismaClientInitializationError"
  ) {
    return "The database is currently unavailable. Please try again later.";
  }

  return fallback;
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
  
    try {
      await saveCarService({
        id: input.id,
        brand: input.brand,
        name: input.name,
        carClass: input.carClass as CarClassValue,
        imageUrl: input.imageUrl.trim() || null,
        maxStarLevel: input.maxStarLevel,
      });
  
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
        message: getActionFailureMessage(
          error,
          "Unable to save this car. Please try again.",
        ),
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
      message: getActionFailureMessage(
        error,
        "Unable to load Evo Parts for this Car. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to save this Evo Part. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to update this Evo Part. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to delete this Evo Part. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to update this car. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to update this Configuration. Please try again.",
      ),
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

  try {
    if (input.id) {
      await updateMap(input.id, {
        name: input.name,
        logoUrl: input.logoUrl.trim() || null,
        imageUrl: input.imageUrl.trim() || null,
      });
    } else {
      await createMap({
        name: input.name,
        logoUrl: input.logoUrl.trim() || null,
        imageUrl: input.imageUrl.trim() || null,
      });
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

    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }

    console.error("Failed to save Map:", error);

    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to save this Map. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to update this Map. Please try again.",
      ),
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
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }

    console.error("Failed to save Track:", error);

    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to save this Track. Please try again.",
      ),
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
      message: getActionFailureMessage(
        error,
        "Unable to update this Track. Please try again.",
      ),
    };
  }
}

export async function hardDeleteCar(id: string): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await hardDeleteCarService(id);
    revalidatePath("/admin");
    revalidatePath("/");
    return { success: true, message: "Car deleted permanently." };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to delete Car:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to delete this Car. Please try again.",
      ),
    };
  }
}

export async function getConfigurationRecordCount(
  id: string,
): Promise<ActionResult & { recordCount: number }> {
  if (!(await verifyAdminSession())) {
    return {
      success: false,
      message: "Your Admin session has expired.",
      recordCount: 0,
    };
  }

  try {
    const recordCount = await getConfigurationRecordCountService(id);
    return { success: true, message: "", recordCount };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message, recordCount: 0 };
    }
    console.error("Failed to count Configuration Records:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to check affected Records. Please try again.",
      ),
      recordCount: 0,
    };
  }
}

export async function saveConfiguration(
  input: SaveConfigurationInput & {
    id?: string | null;
    confirmAffectedRecords?: boolean;
    expectedRecordCount?: number;
  },
): Promise<ActionResult & { configurationId?: string }> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (
    !input ||
    typeof input !== "object" ||
    !Array.isArray(input.evoParts) ||
    typeof input.carId !== "string"
  ) {
    return { success: false, message: "Invalid Configuration details." };
  }

  try {
    const configuration = input.id
      ? await updateConfiguration({
          ...input,
          id: input.id,
        })
      : await createConfiguration(input);

    revalidatePath("/admin");
    revalidatePath("/");
    return {
      success: true,
      message: input.id
        ? "Configuration updated successfully."
        : "Configuration created successfully.",
      configurationId: configuration.id,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to save Configuration:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to save this Configuration. Please try again.",
      ),
    };
  }
}

export async function duplicateConfiguration(
  id: string,
): Promise<ActionResult & { configurationId?: string }> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    const configuration = await duplicateConfigurationService(id);
    revalidatePath("/admin");
    revalidatePath("/");
    return {
      success: true,
      message: "Configuration duplicated successfully.",
      configurationId: configuration.id,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to duplicate Configuration:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to duplicate this Configuration. Please try again.",
      ),
    };
  }
}

export async function hardDeleteConfiguration(id: string): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await hardDeleteConfigurationService(id);
    revalidatePath("/admin");
    revalidatePath("/");
    return { success: true, message: "Configuration deleted permanently." };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to delete Configuration:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to delete this Configuration. Please try again.",
      ),
    };
  }
}

export async function saveRecord(
  input: SaveRecordInput & { id?: string | null },
): Promise<ActionResult & { recordId?: string }> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  if (
    !input ||
    typeof input !== "object" ||
    typeof input.trackId !== "string" ||
    typeof input.configurationId !== "string" ||
    (typeof input.youtubeUrl !== "string" && input.youtubeUrl !== null)
  ) {
    return { success: false, message: "Invalid Record details." };
  }

  try {
    const record = input.id
      ? await updateRecord({ ...input, id: input.id })
      : await createRecord(input);
    revalidatePath("/admin");
    revalidatePath("/");
    return {
      success: true,
      message: input.id
        ? "Record updated successfully."
        : "Record created successfully.",
      recordId: record.id,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to save Record:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to save this Record. Please try again.",
      ),
    };
  }
}

export async function setRecordActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }
  if (typeof isActive !== "boolean") {
    return { success: false, message: "Invalid Record status." };
  }

  try {
    await setRecordActiveService(id, isActive);
    revalidatePath("/admin");
    revalidatePath("/");
    return {
      success: true,
      message: isActive
        ? "Record restored successfully."
        : "Record deactivated successfully.",
    };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to update Record status:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to update this Record. Please try again.",
      ),
    };
  }
}

export async function hardDeleteRecord(id: string): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await hardDeleteRecordService(id);
    revalidatePath("/admin");
    revalidatePath("/");
    return { success: true, message: "Record deleted permanently." };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to delete Record:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to delete this Record. Please try again.",
      ),
    };
  }
}

export async function hardDeleteTrack(id: string): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await hardDeleteTrackService(id);
    revalidatePath("/admin");
    revalidatePath("/");
    return { success: true, message: "Track deleted permanently." };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to delete Track:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to delete this Track. Please try again.",
      ),
    };
  }
}

export async function hardDeleteMap(id: string): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await hardDeleteMapService(id);
    revalidatePath("/admin");
    revalidatePath("/");
    return { success: true, message: "Map deleted permanently." };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to delete Map:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to delete this Map. Please try again.",
      ),
    };
  }
}

export async function setTiePackageDefault(
  tiePackageId: string,
  recordId: string,
): Promise<ActionResult> {
  if (!(await verifyAdminSession())) {
    return { success: false, message: "Your Admin session has expired." };
  }

  try {
    await setTiePackageDefaultService(tiePackageId, recordId);
    revalidatePath("/admin");
    revalidatePath("/");
    return { success: true, message: "Tie Package default selected." };
  } catch (error) {
    if (error instanceof Error && error.name === "Error") {
      return { success: false, message: error.message };
    }
    console.error("Failed to set Tie Package default:", error);
    return {
      success: false,
      message: getActionFailureMessage(
        error,
        "Unable to set this Tie Package default. Please try again.",
      ),
    };
  }
}

export async function logoutAdmin() {
  await destroyAdminSession();
  redirect("/admin/login");
}