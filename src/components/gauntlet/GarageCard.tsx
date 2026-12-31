import type { PublicOptimizerCandidate } from "@/lib/public-data";
import availabilityStyles from "../Availability.module.css";
import { CarCard } from "./CarCard";
import type { AvailabilityApi } from "./useAvailability";

type Props = {
  candidate: PublicOptimizerCandidate;
  showCarToggle: boolean;
  garage: AvailabilityApi;
};

export function GarageCard({ candidate, showCarToggle, garage }: Props) {
  const { ruleIsSet, carIsOff, setupIsOff, isUnlocked, toggleCar, toggleConfiguration, toggleProgression } = garage;
  const { configuration } = candidate;
  const { car } = configuration;
  const isCarDisabled = carIsOff(car.id);
  const isConfigOff = setupIsOff(configuration.id);
  const hasRule = ruleIsSet(candidate);
  const available = isUnlocked(candidate);

  return (
    <div
      className={`${availabilityStyles.availabilityGarageCard} ${
        isCarDisabled
          ? availabilityStyles.availabilityGarageCardDisabled
          : ""
      }`}
    >
      <CarCard
        candidate={candidate}
        isDefault={false}
        compact
        className={availabilityStyles.availabilityCompactCard}
      />

      <div className={availabilityStyles.availabilityGarageCardActions}>
        <button
          type="button"
          disabled={isCarDisabled}
          className={
            isConfigOff
              ? availabilityStyles.carAddButton
              : hasRule
                ? availabilityStyles.availabilityRuleActive
                : !available
                  ? availabilityStyles.availabilityInheritedDisabled
                  : ""
          }
          onClick={() =>
            isConfigOff
              ? toggleConfiguration(configuration.id)
              : toggleProgression(candidate)
          }
          >
            {isConfigOff
              ? "RE-ENABLE THIS SETUP"
              : hasRule
                ? "HAVE UPGRADED TO HERE"
                : available
                  ? "NOT UPGRADED TO HERE"
                  : "LOCKED DUE TO LOWER RULE"}
        </button>

        {showCarToggle && (
          <button
            type="button"
            className={
              isCarDisabled
                ? availabilityStyles.carAddButton
                : availabilityStyles.carRemoveButton
            }
            onClick={() => toggleCar(car.id)}
          >
            {isCarDisabled ? "HAVE THIS CAR" : "DON'T HAVE THIS CAR"}
          </button>
        )}
      </div>
    </div>
  );
}
