import { AdminDomainError } from "./errors";
import { requireNonEmptyString, requirePositiveInteger } from "./validation";

export const CAR_CLASSES = ["D", "C", "B", "A", "S"] as const;
export const FIXED_PROGRESSIONS = ["STOCK", "STAR", "MAX", "GOLD"] as const;
export const NON_FIXED_PROGRESSIONS = ["NONE", "EVO", "OC"] as const;
export const EVO_WEIGHTS = ["LIGHT", "NEUTRAL", "HEAVY", "OVERLOAD"] as const;
export const EVO_PART_CATEGORIES = [
  "ENGINE", "DRIVETRAIN", "NITRO_SYSTEM", "NITRO_GAIN_KIT", "SPECIAL_PACK",
] as const;

export type CarClassValue = (typeof CAR_CLASSES)[number];
export type FixedProgressionValue = (typeof FIXED_PROGRESSIONS)[number];
export type NonFixedProgressionValue = (typeof NON_FIXED_PROGRESSIONS)[number];
export type EvoWeightValue = (typeof EVO_WEIGHTS)[number];
export type EvoPartCategoryValue = (typeof EVO_PART_CATEGORIES)[number];

export interface ConfigurationRulesInput {
  fixedProgression: FixedProgressionValue;
  starLevel: number | null;
  nonFixedProgression: NonFixedProgressionValue;
  evoWeight: EvoWeightValue | null;
}

export interface EvoAssignmentInput {
  carId: string;
  category: EvoPartCategoryValue;
}

export interface ConfigurationEvoValidationInput {
  configuration: ConfigurationRulesInput;
  configurationCarId: string;
  assignments: readonly EvoAssignmentInput[];
  maxStarLevel: number;
}

export function validateConfigurationRules(
  input: ConfigurationRulesInput,
  maxStarLevel: number,
): void {
  if (!Number.isSafeInteger(maxStarLevel) || maxStarLevel < 1) {
    throw new AdminDomainError("INVARIANT", "Car maxStarLevel is invalid.");
  }

  if (input.fixedProgression === "STAR") {
    if (input.starLevel === null || !Number.isSafeInteger(input.starLevel) ||
        input.starLevel < 1 || input.starLevel > maxStarLevel) {
      throw new AdminDomainError("VALIDATION", `Star level must be between 1 and ${maxStarLevel}.`);
    }
  } else if (input.starLevel !== null) {
    throw new AdminDomainError("VALIDATION", "Star level is only valid for STAR progression.");
  }

  if (input.nonFixedProgression === "EVO") {
    if (input.fixedProgression !== "GOLD") {
      throw new AdminDomainError("VALIDATION", "EVO progression requires GOLD fixed progression.");
    }
    if (input.evoWeight === null) {
      throw new AdminDomainError("VALIDATION", "EVO progression requires an Evo Weight selection.");
    }
  } else if (input.evoWeight !== null) {
    throw new AdminDomainError("VALIDATION", "Evo Weight is only valid for EVO progression.");
  }
}

/** Validates assignment invariants that do not require database access. */
export function validateConfigurationEvoAssignments(
  input: ConfigurationEvoValidationInput,
): void {
  validateConfigurationRules(input.configuration, input.maxStarLevel);

  if (input.configuration.nonFixedProgression !== "EVO") {
    if (input.assignments.length > 0) {
      throw new AdminDomainError("VALIDATION", "Only EVO configurations can have Evo Part assignments.");
    }
    return;
  }

  if (input.assignments.length === 0) {
    throw new AdminDomainError("VALIDATION", "An EVO configuration must have at least one Evo Part assigned.");
  }

  const seenCategories = new Set<EvoPartCategoryValue>();
  for (const assignment of input.assignments) {
    requireNonEmptyString(assignment.carId, "Evo Part car");
    if (assignment.carId !== input.configurationCarId) {
      throw new AdminDomainError("VALIDATION", "Every Evo Part must belong to the same car as the Configuration.");
    }
    if (seenCategories.has(assignment.category)) {
      throw new AdminDomainError("VALIDATION", `Only one Evo Part can be assigned to ${assignment.category}.`);
    }
    seenCategories.add(assignment.category);
  }
}

export function validateEvoPartCount(currentCount: number): void {
  if (!Number.isSafeInteger(currentCount) || currentCount < 0) {
    throw new AdminDomainError("INVARIANT", "Current Evo Part count is invalid.");
  }
  if (currentCount >= 24) {
    throw new AdminDomainError("CONFLICT", "A car cannot have more than 24 Evo Parts.");
  }
}

export function validateRecordTimes(bestTimeMs: number, averageTimeMs: number): void {
  requirePositiveInteger(bestTimeMs, "Best time");
  requirePositiveInteger(averageTimeMs, "Average time");
}

export function validateTiePackageMemberTimes(
  packageBestTimeMs: number,
  memberBestTimeMs: number,
): void {
  requirePositiveInteger(packageBestTimeMs, "Tie Package best time");
  requirePositiveInteger(memberBestTimeMs, "Record best time");
  if (packageBestTimeMs !== memberBestTimeMs) {
    throw new AdminDomainError("VALIDATION", "Every Tie Package member must have the exact same best time.");
  }
}
