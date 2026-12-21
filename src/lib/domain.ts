/**
 * Shared, Prisma-independent domain types for Asphalt Gauntlet.
 * These are application projections, not generated Prisma model types.
 */

export type CarClass = "D" | "C" | "B" | "A" | "S";

export type FixedProgression = "STOCK" | "STAR" | "MAX" | "GOLD";

export type NonFixedProgression = "NONE" | "EVO" | "OC";

export type EvoWeight = "LIGHT" | "NEUTRAL" | "HEAVY" | "OVERLOAD";

export type EvoPartCategory =
  | "ENGINE"
  | "DRIVETRAIN"
  | "NITRO_SYSTEM"
  | "NITRO_GAIN_KIT"
  | "SPECIAL_PACK";

export interface CarSummary {
  id: string;
  brand: string;
  name: string;
  imageUrl: string | null;
  class: CarClass;
  maxStarLevel: number;
  isActive: boolean;
}

export interface EvoPartSummary {
  id: string;
  carId: string;
  category: EvoPartCategory;
  name: string;
  imageUrl: string | null;
  isActive: boolean;
}

export interface ConfigurationEvoPartSummary {
  id: string;
  evoPartId: string;
  slot: EvoPartCategory;
  isKeyPart: boolean;
  part: EvoPartSummary;
}

export interface ConfigurationSummary {
  id: string;
  carId: string;
  fixedProgression: FixedProgression;
  starLevel: number | null;
  nonFixedProgression: NonFixedProgression;
  evoWeight: EvoWeight | null;
  isActive: boolean;
  car: CarSummary;
  evoAssignments: ConfigurationEvoPartSummary[];
}

export interface MapSummary {
  id: string;
  name: string;
  imageUrl: string | null;
  logoUrl: string | null;
  isActive: boolean;
}

export interface TrackSummary {
  id: string;
  mapId: string;
  name: string;
  imageUrl: string | null;
  isActive: boolean;
  map: MapSummary;
}

export interface TiePackageMemberOption {
  recordId: string;
  configurationId: string;
  carId: string;
  carName: string;
  bestTimeMs: number;
  youtubeUrl: string | null;
}

export interface TiePackageSummary {
  id: string;
  trackId: string;
  bestTimeMs: number;
  defaultRecordId: string | null;
  needsDefault: boolean;
  members: TiePackageMemberOption[];
}

export type LogicalAssignmentIdentity =
  | { kind: "record"; recordId: string }
  | { kind: "tie-package"; packageId: string };

export interface TiePackageSelectionMember {
  recordId: string;
  carId: string;
  isRecordActive: boolean;
  isConfigurationActive: boolean;
  isCarActive: boolean;
  isAvailable: boolean;
}

export interface TiePackageSelectionInput {
  packageId: string;
  defaultRecordId: string | null;
  members: TiePackageSelectionMember[];
}

export interface RecordSummary {
  id: string;
  trackId: string;
  configurationId: string;
  bestTimeMs: number;
  averageTimeMs: number;
  youtubeUrl: string | null;
  isActive: boolean;
  configuration: ConfigurationSummary;
  tiePackage: TiePackageSummary | null;
}

/** A target is null when the visitor has not entered a non-zero time. */
export interface TrackTarget {
  trackId: string;
  targetTimeMs: number | null;
}

/**
 * Minimal record projection consumed by the recommendation engine.
 * isAvailable is resolved from the visitor's local availability settings.
 */
export interface OptimizerCandidate {
  recordId: string;
  trackId: string;
  configurationId: string;
  carId: string;
  carName: string;
  bestTimeMs: number;
  isRecordActive: boolean;
  isConfigurationActive: boolean;
  isCarActive: boolean;
  isAvailable: boolean;
  tiePackage: TiePackageSummary | null;
}

export type OptimizerNotificationCode =
  | "NO_AVAILABLE_CAR_CONFIGURATION"
  | "NO_QUALIFYING_RESULT"
  | "NO_RECORD"
  | "EASTER_EGG";

export interface OptimizerNotification {
  code: OptimizerNotificationCode;
  message: string;
}
