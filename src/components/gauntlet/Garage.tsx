import { useEffect, useMemo, useRef, useState } from "react";
import { type CarClass } from "@/lib/domain";
import { type PublicOptimizerCandidate } from "@/lib/public-data";
import styles from "@/app/page.module.css";
import availabilityStyles from "../Availability.module.css";
import { CarCard } from "./CarCard";
import { type AvailabilityApi } from "./useAvailability";

function compareGarageConfigurations(
  a: PublicOptimizerCandidate,
  b: PublicOptimizerCandidate
): number {
  const getSortKey = (candidate: PublicOptimizerCandidate) => {
    const configuration = candidate.configuration;

    if (configuration.nonFixedProgression === "EVO") {
      return [4, 0, 0];
    }

    const progressionOrder = {
      STOCK: 0,
      STAR: 1,
      MAX: 2,
      GOLD: 3,
    } as const;

    const baseOrder = progressionOrder[configuration.fixedProgression];

    const starLevel =
      configuration.fixedProgression === "STAR"
        ? configuration.starLevel ?? 1
        : 0;

    const extensionOrder =
      configuration.nonFixedProgression === "OC" ? 1 : 0;

    return [baseOrder, starLevel, extensionOrder];
  };

  const keyA = getSortKey(a);
  const keyB = getSortKey(b);

  for (let i = 0; i < keyA.length; i++) {
    if (keyA[i] !== keyB[i]) {
      return keyA[i] - keyB[i];
    }
  }

  return 0;
}

function getGarageStarLevel(candidate: PublicOptimizerCandidate): number {
  const configuration = candidate.configuration;

  switch (configuration.fixedProgression) {
    case "STOCK":
      return 1;

    case "STAR":
      return configuration.starLevel ?? 1;

    case "MAX":
    case "GOLD":
      return configuration.car.maxStarLevel;
  }
}

function toggleGarageFilter<T>(current: T[], value: T): T[] {
  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
}

type Props = AvailabilityApi & {
  open: boolean;
  onClose: () => void;
  candidates: PublicOptimizerCandidate[];
};

export function Garage({
  open, onClose, candidates, availabilityLoaded, ruleIsSet, carIsOff, setupIsOff,
  isUnlocked, toggleCar, toggleConfiguration, toggleProgression,
}: Props) {
  const [showGarageFilters, setShowGarageFilters] = useState(false);
  const [selectedGarageClasses, setSelectedGarageClasses] = useState<CarClass[]>([]);
  const [selectedGarageStars, setSelectedGarageStars] = useState<number[]>([]);
  const [selectedGarageExtensions, setSelectedGarageExtensions] = useState<("OC" | "EVO")[]>([]);
  const [garageSearch, setGarageSearch] = useState("");
  const garageScrollRef = useRef<HTMLDivElement>(null);

  const availabilityCars = useMemo(() => {
    const cars = new Map<string, {
      car: PublicOptimizerCandidate["configuration"]["car"];
      configurations: PublicOptimizerCandidate[];
    }>();
  
    for (const candidate of candidates) {
      const car = candidate.configuration.car;
      const existing = cars.get(car.id);
  
      if (existing) {
        if (
          !existing.configurations.some(
            (item) => item.configuration.id === candidate.configuration.id
          )
        ) {
          existing.configurations.push(candidate);
        }
      } else {
        cars.set(car.id, {
          car,
          configurations: [candidate],
        });
      }
    }
  
    const classOrder: Record<CarClass, number> = {
      D: 0,
      C: 1,
      B: 2,
      A: 3,
      S: 4,
    };
  
    return [...cars.values()].sort((a, b) =>
      classOrder[a.car.class] - classOrder[b.car.class] ||
      a.car.maxStarLevel - b.car.maxStarLevel ||
      a.car.brand.localeCompare(b.car.brand) ||
      a.car.name.localeCompare(b.car.name)
    );
  }, [candidates]);

  useEffect(() => {
    if (!open) return;
  
    if (garageScrollRef.current) {
      garageScrollRef.current.scrollLeft = 0;
    }
  }, [open, selectedGarageClasses]);

  useEffect(() => {
    if (!open) return;
  
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
  
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
  
    document.body.style.overflow = "hidden";
  
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
  
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, [open]);

  // stays mounted while closed, so filters and search are remembered
  if (!open) return null;

  return (
        <div className={availabilityStyles.garageBackdrop} role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}>
          <section className={availabilityStyles.availabilityPanel} role="dialog" aria-modal="true" aria-labelledby="availability-title">
            <div className={availabilityStyles.availabilityHeading}>
              <div>
                <p className={styles.eyebrow}>LOCAL BROWSER SETTINGS</p>
                <h2 id="availability-title">MY GARAGE AVAILABILITY</h2>
                <p>Choose which cars and fixed progression levels are available to the lineup optimizer.</p>
              </div>
              <div className={availabilityStyles.garageToolbar}>
                  <div className={availabilityStyles.garageSearch}>
                    <input
                      type="search"
                      value={garageSearch}
                      onChange={(event) => setGarageSearch(event.target.value)}
                      placeholder="SEARCH CAR BRAND OR NAME..."
                      aria-label="Search cars by brand or name"
                    />

                    {garageSearch && (
                      <button
                        type="button"
                        onClick={() => setGarageSearch("")}
                        aria-label="Clear search"
                      >
                        clear
                      </button>
                    )}
                  </div>

                  <div className={availabilityStyles.garageFilterDropdown}>
                    <button
                      type="button"
                      className={availabilityStyles.garageFilterToggle}
                      aria-label="Toggle garage filters"
                      aria-expanded={showGarageFilters}
                      title="Filters"
                      onClick={() => setShowGarageFilters((current) => !current)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="19"
                        height="19"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4 5h16l-6.5 7.5v5l-3 1.5v-6.5L4 5z" />
                      </svg>
                    </button>

                    {showGarageFilters && (
                      <div className={availabilityStyles.garageFilterRows}>
                        <div className={availabilityStyles.garageFilterRow}>
                          <span className={availabilityStyles.garageFilterLabel}>CLASSES</span>

                          <div className={availabilityStyles.garageFilterOptions}>
                            {(["D", "C", "B", "A", "S"] as CarClass[]).map((carClass) => (
                              <button
                                key={carClass}
                                type="button"
                                aria-pressed={selectedGarageClasses.includes(carClass)}
                                className={
                                  selectedGarageClasses.includes(carClass)
                                    ? availabilityStyles.filterActive
                                    : ""
                                }
                                onClick={() =>
                                  setSelectedGarageClasses((current) =>
                                    toggleGarageFilter(current, carClass)
                                  )
                                }
                              >
                                {carClass}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className={availabilityStyles.garageFilterRow}>
                          <span className={availabilityStyles.garageFilterLabel}>STARS</span>

                          <div className={availabilityStyles.garageFilterOptions}>
                            {[1, 2, 3, 4, 5, 6].map((star) => (
                              <button
                                key={star}
                                type="button"
                                aria-pressed={selectedGarageStars.includes(star)}
                                className={
                                  selectedGarageStars.includes(star)
                                    ? availabilityStyles.filterActive
                                    : ""
                                }
                                onClick={() =>
                                  setSelectedGarageStars((current) =>
                                    toggleGarageFilter(current, star)
                                  )
                                }
                              >
                                {star}★
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className={availabilityStyles.garageFilterRow}>
                          <span className={availabilityStyles.garageFilterLabel}>EXTENSIONS</span>

                          <div className={availabilityStyles.garageFilterOptions}>
                            {(["OC", "EVO"] as const).map((extension) => (
                              <button
                                key={extension}
                                type="button"
                                aria-pressed={selectedGarageExtensions.includes(extension)}
                                className={
                                  selectedGarageExtensions.includes(extension)
                                    ? availabilityStyles.filterActive
                                    : ""
                                }
                                onClick={() =>
                                  setSelectedGarageExtensions((current) =>
                                    toggleGarageFilter(current, extension)
                                  )
                                }
                              >
                                {extension}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <button type="button" className={availabilityStyles.garageClose} onClick={() => onClose()} aria-label="Close garage">×</button>
            </div>
            {!availabilityLoaded ? (
              <p className={availabilityStyles.availabilityEmpty}>LOADING SAVED AVAILABILITY...</p>
            ) : availabilityCars.length === 0 ? (
              <p className={availabilityStyles.availabilityEmpty}>NO RECORDED CAR CONFIGURATIONS ARE AVAILABLE TO MANAGE.</p>
            ) : (
              (() => {
                const normalizedSearch = garageSearch.trim().toLowerCase();
              
                const visibleConfigurations = availabilityCars
                  .filter((item) => {
                    if (
                      selectedGarageClasses.length > 0 &&
                      !selectedGarageClasses.includes(item.car.class)
                    ) {
                      return false;
                    }
              
                    if (normalizedSearch) {
                      const searchableName =
                        `${item.car.brand} ${item.car.name}`.toLowerCase();
              
                      if (!searchableName.includes(normalizedSearch)) {
                        return false;
                      }
                    }
              
                    return true;
                  })
                  .flatMap(({ car, configurations }) => {
                    const matchingConfigurations = configurations
                      .filter((candidate) => {
                        const configuration = candidate.configuration;
              
                        const matchesStar =
                          selectedGarageStars.length === 0 ||
                          selectedGarageStars.includes(getGarageStarLevel(candidate));
              
                        const matchesExtension =
                          selectedGarageExtensions.length === 0 ||
                          selectedGarageExtensions.includes(
                            configuration.nonFixedProgression as "OC" | "EVO"
                          );
              
                        return matchesStar && matchesExtension;
                      })
                      .sort(compareGarageConfigurations);
              
                    return matchingConfigurations.map((candidate, index) => ({
                      car,
                      candidate,
                      isFirstVisibleConfiguration: index === 0,
                    }));
                  });
              
                return (
                  <div
                    ref={garageScrollRef}
                    className={availabilityStyles.availabilityGarageLane}
                    onWheel={(event) => {
                      const delta =
                        Math.abs(event.deltaX) > Math.abs(event.deltaY)
                          ? event.deltaX
                          : event.deltaY;
              
                      if (delta !== 0) {
                        event.currentTarget.scrollLeft += delta;
                        event.preventDefault();
                      }
                    }}
                  >
                    {visibleConfigurations.flatMap(({
                      car,
                      candidate,
                      isFirstVisibleConfiguration,
                    }, index) => {
                      const configuration = candidate.configuration;
                      const isCarDisabled = carIsOff(car.id);
                      const isConfigOff = setupIsOff(configuration.id);
                      const hasRule = ruleIsSet(candidate);
                      const available = isUnlocked(candidate);

                      const previousClass = visibleConfigurations[index - 1]?.car.class;
                      const showSeparator = index > 0 && previousClass !== car.class;

                      return [
                        ...(showSeparator
                          ? [
                              <div
                                key={`class-separator-${configuration.id}`}
                                className={availabilityStyles.garageClassSeparator}
                                aria-label={`${car.class} class`}
                              >
                                <span>━ CLASS {car.class} ━</span>
                              </div>,
                            ]
                          : []),

                        <div
                          className={`${availabilityStyles.availabilityGarageCard} ${
                            isCarDisabled
                              ? availabilityStyles.availabilityGarageCardDisabled
                              : ""
                          }`}
                          key={configuration.id}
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

                            {isFirstVisibleConfiguration && (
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
                        </div>,
                      ];
                    })}
                  </div>
                );
              })()
            )}
            <p className={availabilityStyles.availabilityFootnote}>Settings are saved only in this browser. Disabling a fixed progression also disables higher fixed progressions; Stock and OC remain unaffected by a Gold rule.</p>
          </section>
        </div>
  );
}
