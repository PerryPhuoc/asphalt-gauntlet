import { useMemo, useSyncExternalStore } from "react";
import { applyAvailability, DEFAULT_AVAILABILITY_SETTINGS, getAvailabilitySnapshot, getServerAvailabilitySnapshot, normalizeAvailabilitySettings, subscribeAvailabilitySettings, writeAvailabilitySettings, type AvailabilityCandidate, type AvailabilitySettings, type DisabledProgression } from "@/lib/availability";
import { type PublicOptimizerCandidate } from "@/lib/public-data";

const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

function ruleFor({ carId, configuration }: PublicOptimizerCandidate): DisabledProgression {
  const { fixedProgression, starLevel } = configuration;
  return fixedProgression === "STAR"
    ? { carId, fixedProgression, starLevel: starLevel ?? 1 }
    : { carId, fixedProgression };
}

const sameRule = (a: DisabledProgression, b: DisabledProgression) =>
  a.carId === b.carId &&
  a.fixedProgression === b.fixedProgression &&
  (a.fixedProgression !== "STAR" || a.starLevel === b.starLevel);

export function useAvailability() {
  const availabilitySnapshot = useSyncExternalStore(
    subscribeAvailabilitySettings,
    getAvailabilitySnapshot,
    getServerAvailabilitySnapshot,
  );
  const availabilityLoaded = availabilitySnapshot !== null;
  const availability = useMemo(() => {
    if (availabilitySnapshot === null) return DEFAULT_AVAILABILITY_SETTINGS;

    try {
      return normalizeAvailabilitySettings(JSON.parse(availabilitySnapshot));
    } catch {
      return DEFAULT_AVAILABILITY_SETTINGS;
    }
  }, [availabilitySnapshot]);

  const save = (changes: Partial<AvailabilitySettings>) =>
    writeAvailabilitySettings({ ...availability, ...changes });

  const ruleIsSet = (candidate: PublicOptimizerCandidate) =>
    availability.disabledProgressions.some((rule) => sameRule(rule, ruleFor(candidate)));

  return {
    availability,
    availabilityLoaded,
    ruleIsSet,
    carIsOff: (carId: string) => availability.disabledCarIds.includes(carId),
    setupIsOff: (id: string) => availability.disabledConfigurationIds.includes(id),
    /** Ignores per-setup disables, so those aren't shown as "locked by a lower rule". */
    isUnlocked: (candidate: PublicOptimizerCandidate) =>
      applyAvailability(
        [candidate as PublicOptimizerCandidate & AvailabilityCandidate],
        { ...availability, disabledConfigurationIds: [] },
      )[0]?.isAvailable ?? false,
    toggleCar: (carId: string) => save({ disabledCarIds: toggle(availability.disabledCarIds, carId) }),
    toggleConfiguration: (id: string) =>
      save({ disabledConfigurationIds: toggle(availability.disabledConfigurationIds, id) }),
    toggleProgression: (candidate: PublicOptimizerCandidate) =>
      save({
        disabledProgressions: ruleIsSet(candidate)
          ? availability.disabledProgressions.filter((rule) => !sameRule(rule, ruleFor(candidate)))
          : [...availability.disabledProgressions, ruleFor(candidate)],
      }),
  };
}

export type AvailabilityApi = ReturnType<typeof useAvailability>;
