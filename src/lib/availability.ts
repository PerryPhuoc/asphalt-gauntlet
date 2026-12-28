import type {
  CarClass,
  FixedProgression,
  NonFixedProgression,
} from "./domain";
import type { OptimizerCandidate } from "./optimizer";

export interface DisabledProgression {
  carId: string;
  fixedProgression: FixedProgression;
  /** Required only when fixedProgression is STAR. */
  starLevel?: number;
}

/**
 * Visitor-owned preferences. These settings belong in localStorage, never in
 * PostgreSQL. A missing settings object means every car/configuration is on.
 */
export interface AvailabilitySettings {
  disabledCarIds: string[];
  disabledProgressions: DisabledProgression[];
  disabledConfigurationIds: string[];
}

export const DEFAULT_AVAILABILITY_SETTINGS: AvailabilitySettings = {
  disabledCarIds: [],
  disabledProgressions: [],
  disabledConfigurationIds: [],
};

export const AVAILABILITY_STORAGE_KEY = "asphalt-gauntlet:availability:v1";

const DEFAULT_AVAILABILITY_SNAPSHOT = JSON.stringify(
  DEFAULT_AVAILABILITY_SETTINGS,
);

type AvailabilityListener = () => void;
const availabilityListeners = new Set<AvailabilityListener>();

const FIXED_PROGRESSION_ORDER: Record<FixedProgression, number> = {
  STOCK: 0,
  STAR: 1,
  MAX: 2,
  GOLD: 3,
};

export interface AvailabilityCandidate extends OptimizerCandidate {
  configuration: {
    fixedProgression: FixedProgression;
    starLevel: number | null;
    nonFixedProgression: NonFixedProgression;
    car: {
      class: CarClass;
      maxStarLevel: number;
    };
    id: string;
  };
}

/**
 * Subscribe to localStorage changes. The custom notification handles writes
 * from this tab; the storage event handles changes made by another tab.
 */
export function subscribeAvailabilitySettings(
  listener: AvailabilityListener,
): () => void {
  availabilityListeners.add(listener);

  function handleStorage(event: StorageEvent) {
    if (event.key === AVAILABILITY_STORAGE_KEY || event.key === null) {
      listener();
    }
  }

  window.addEventListener("storage", handleStorage);

  return () => {
    availabilityListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

/**
 * useSyncExternalStore snapshots must be stable values. A serialized string
 * provides a stable primitive snapshot instead of returning a new object.
 */
export function getAvailabilitySnapshot(): string {
  if (typeof window === "undefined") {
    return DEFAULT_AVAILABILITY_SNAPSHOT;
  }

  try {
    return (
      window.localStorage.getItem(AVAILABILITY_STORAGE_KEY) ??
      DEFAULT_AVAILABILITY_SNAPSHOT
    );
  } catch {
    return DEFAULT_AVAILABILITY_SNAPSHOT;
  }
}

/**
 * Returning null keeps availability-dependent UI hidden during SSR and the
 * initial hydration render. The client snapshot becomes available afterward.
 */
export function getServerAvailabilitySnapshot(): null {
  return null;
}

function notifyAvailabilityListeners(): void {
  availabilityListeners.forEach((listener) => listener());
}

function getProgressionRank(
  progression: FixedProgression,
  starLevel: number | null,
  maxStarLevel: number,
): number {
  switch (progression) {
    case "STOCK":
      return 0;
    case "STAR":
      return starLevel ?? 1;
    case "MAX":
      return maxStarLevel + 1;
    case "GOLD":
      return maxStarLevel + 2;
  }
  throw new Error(`Unsupported fixed progression: ${progression}`);
}

function isProgressionDisabled(
  candidate: AvailabilityCandidate,
  disabled: DisabledProgression[],
): boolean {
  const configuration = candidate.configuration;

  // OC is independent of fixed progression and is never disabled by a fixed
  // progression threshold.
  if (configuration.nonFixedProgression === "OC") {
    return false;
  }

  const matching = disabled.filter((item) => item.carId === candidate.carId);
  if (matching.length === 0) return false;

  const candidateRank = getProgressionRank(
    configuration.fixedProgression,
    configuration.starLevel,
    configuration.car.maxStarLevel,
  );

  return matching.some((item) => {
    const threshold =
      item.fixedProgression === "STAR"
        ? getProgressionRank("STAR", item.starLevel ?? 1, configuration.car.maxStarLevel)
        : FIXED_PROGRESSION_ORDER[item.fixedProgression] === 0
          ? 0
          : item.fixedProgression === "MAX"
            ? configuration.car.maxStarLevel + 1
            : item.fixedProgression === "GOLD"
              ? configuration.car.maxStarLevel + 2
              : FIXED_PROGRESSION_ORDER[item.fixedProgression];

    return candidateRank >= threshold;
  });
}

export function normalizeAvailabilitySettings(
  value: unknown,
): AvailabilitySettings {
  if (!value || typeof value !== "object") {
    return DEFAULT_AVAILABILITY_SETTINGS;
  }

  const candidate = value as Partial<AvailabilitySettings>;
  const disabledCarIds = Array.isArray(candidate.disabledCarIds)
    ? candidate.disabledCarIds.filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      )
    : [];

  const disabledProgressions = Array.isArray(candidate.disabledProgressions)
    ? candidate.disabledProgressions.filter((item): item is DisabledProgression => {
        if (!item || typeof item !== "object") return false;
        const entry = item as Partial<DisabledProgression>;
        if (
          typeof entry.carId !== "string" ||
          !["STOCK", "STAR", "MAX", "GOLD"].includes(
            entry.fixedProgression as string,
          )
        ) {
          return false;
        }
        return (
          entry.fixedProgression !== "STAR" ||
          (Number.isInteger(entry.starLevel) && (entry.starLevel ?? 0) > 0)
        );
      })
    : [];

    const disabledConfigurationIds = Array.isArray(candidate.disabledConfigurationIds)
    ? candidate.disabledConfigurationIds.filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      )
    : [];
  
  return { disabledCarIds, disabledProgressions, disabledConfigurationIds };
}

export function readAvailabilitySettings(): AvailabilitySettings {
  if (typeof window === "undefined") {
    return DEFAULT_AVAILABILITY_SETTINGS;
  }

  try {
    const raw = window.localStorage.getItem(AVAILABILITY_STORAGE_KEY);
    return raw
      ? normalizeAvailabilitySettings(JSON.parse(raw))
      : DEFAULT_AVAILABILITY_SETTINGS;
  } catch {
    return DEFAULT_AVAILABILITY_SETTINGS;
  }
}

export function writeAvailabilitySettings(
  settings: AvailabilitySettings,
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    AVAILABILITY_STORAGE_KEY,
    JSON.stringify(normalizeAvailabilitySettings(settings)),
  );
  notifyAvailabilityListeners();
}

export function applyAvailability<T extends AvailabilityCandidate>(
  candidates: T[],
  settings: AvailabilitySettings,
): T[] {
  const normalized = normalizeAvailabilitySettings(settings);
  const disabledCars = new Set(normalized.disabledCarIds);
  const disabledConfigs = new Set(normalized.disabledConfigurationIds);

  return candidates.map((candidate) => ({
    ...candidate,
    isAvailable:
      !disabledCars.has(candidate.carId) &&
      !disabledConfigs.has(candidate.configuration.id) &&
      !isProgressionDisabled(candidate, normalized.disabledProgressions),
  }));
}
