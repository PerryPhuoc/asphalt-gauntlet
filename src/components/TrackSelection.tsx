"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import type {
  CarClass,
  EvoPartCategory,
  EvoWeight,
  MapSummary,
  TrackSummary,
} from "@/lib/domain";
import {
  applyAvailability,
  DEFAULT_AVAILABILITY_SETTINGS,
  getAvailabilitySnapshot,
  getServerAvailabilitySnapshot,
  normalizeAvailabilitySettings,
  readAvailabilitySettings,
  subscribeAvailabilitySettings,
  writeAvailabilitySettings,
  type AvailabilityCandidate,
  type AvailabilitySettings,
} from "@/lib/availability";
import type { PublicOptimizerCandidate } from "@/lib/public-data";
import {
  optimizeLineups,
  type OptimizerAssignment,
  type OptimizerLineup,
  type OptimizerOutput,
} from "@/lib/optimizer";
import {
  EMPTY_TIME_SEGMENTS,
  formatTimeMs,
  parseVisitorTarget,
  type TimeSegments,
} from "@/lib/time";
import {
  getTiePackageSelectionKey,
  resolveTiePackageSelections,
  type ResolveTiePackageSelectionsInput,
} from "@/lib/tie-package-selection";
import styles from "@/app/page.module.css";
import availabilityStyles from "./Availability.module.css";

type Props = {
  maps: MapSummary[];
  tracks: TrackSummary[];
  candidates: PublicOptimizerCandidate[];
};

type TrackSlot = {
  trackId: string | null;
  time: TimeSegments;
  hasTypedInput: boolean;
};

type SelectedMemberState = Record<string, string>;

const SLOT_COUNT = 5;
const EMPTY_OPTIMIZER_LINEUPS: OptimizerLineup[] = [];
const EVO_SLOT_ORDER: EvoPartCategory[] = [
  "ENGINE",
  "DRIVETRAIN",
  "NITRO_SYSTEM",
  "NITRO_GAIN_KIT",
  "SPECIAL_PACK",
];
const CLASS_LABELS: Record<CarClass, string> = {
  D: "D",
  C: "C",
  B: "B",
  A: "A",
  S: "S",
};
const WEIGHT_LABELS: Record<EvoWeight, string> = {
  LIGHT: "LIGHT",
  NEUTRAL: "NEUTRAL",
  HEAVY: "HEAVY",
  OVERLOAD: "OVERLOAD",
};

function getProgressionLabel(candidate: PublicOptimizerCandidate): string {
  const configuration = candidate.configuration;
  const fixed = configuration.fixedProgression === "STAR"
    ? `${configuration.starLevel ?? 1}★`
    : configuration.fixedProgression;
  if (configuration.nonFixedProgression === "EVO") return `${fixed} · EVO`;
  if (configuration.nonFixedProgression === "OC") return `${fixed} · OC`;
  return fixed;
}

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

function emptySlots(): TrackSlot[] {
  return Array.from({ length: SLOT_COUNT }, () => ({
    trackId: null,
    time: { ...EMPTY_TIME_SEGMENTS },
    hasTypedInput: false,
  }));
}

function getTrackTitle(track: TrackSummary | undefined): string {
  return track ? track.name : "SELECT TRACK";
}

function getTiePackageResolutionInput(
  lineup: OptimizerLineup,
  selectedMembers: SelectedMemberState,
  availableRecordIds?: ReadonlySet<string>,
): ResolveTiePackageSelectionsInput {
  const packageAssignments = lineup.assignments.filter(
    (assignment) => assignment.kind === "tie-package",
  );
  return {
    normalCarIds: lineup.assignments.flatMap((assignment) =>
      assignment.kind === "record" ? [assignment.candidate.carId] : [],
    ),
    packages: packageAssignments.map((assignment) => ({
      packageId: assignment.tiePackage.id,
      defaultRecordId: assignment.tiePackage.needsDefault
        ? null
        : assignment.tiePackage.defaultRecordId,
      members: assignment.members.map((member) => ({
        recordId: member.recordId,
        carId: member.carId,
        isRecordActive: member.isRecordActive,
        isConfigurationActive: member.isConfigurationActive,
        isCarActive: member.isCarActive,
        isAvailable: availableRecordIds
          ? availableRecordIds.has(member.recordId)
          : member.isAvailable,
      })),
    })),
    visitorSelections: Object.fromEntries(
      packageAssignments.flatMap((assignment) => {
        const key = getTiePackageSelectionKey(
          lineup.identity,
          assignment.tiePackage.id,
        );
        const recordId = selectedMembers[key];
        return recordId ? [[assignment.tiePackage.id, recordId]] : [];
      }),
    ),
    defaultSuppressedPackageIds: packageAssignments.flatMap((assignment) => {
      const key = getTiePackageSelectionKey(
        lineup.identity,
        assignment.tiePackage.id,
      );
      return selectedMembers[key] === "" ? [assignment.tiePackage.id] : [];
    }),
  };
}

function getConfigurationStatus(candidate: PublicOptimizerCandidate): string {
  const configuration = candidate.configuration;
  if (configuration.nonFixedProgression === "EVO") return "EVO";
  if (configuration.fixedProgression === "STOCK") return "STOCK";
  if (configuration.fixedProgression === "STAR") {
    return `${configuration.starLevel ?? 1}★ FULL`;
  }
  return "MAX";
}

function TimeInput({
  value,
  onChange,
  slotNumber,
}: {
  value: TrackSlot;
  onChange: (time: TimeSegments, hasTypedInput: boolean) => void;
  slotNumber: number;
}) {
  const minutesRef = useRef<HTMLInputElement>(null);
  const secondsRef = useRef<HTMLInputElement>(null);
  const millisecondsRef = useRef<HTMLInputElement>(null);

  function update(segment: keyof TimeSegments, rawValue: string) {
    const nextValue = rawValue.replace(/\D/g, "").slice(
      0,
      segment === "minutes" ? 1 : segment === "seconds" ? 2 : 3,
    );
    const next = { ...value.time, [segment]: nextValue };
    onChange(next, true);

    if (segment === "minutes" && nextValue.length === 1) {
      secondsRef.current?.focus();
    } else if (segment === "seconds" && nextValue.length === 2) {
      millisecondsRef.current?.focus();
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    segment: keyof TimeSegments,
  ) {
    if (event.key !== "Backspace") return;
    if (value.time[segment] !== "") return;
    if (segment === "milliseconds") secondsRef.current?.focus();
    if (segment === "seconds") minutesRef.current?.focus();
  }

  function handleChange(
    event: ChangeEvent<HTMLInputElement>,
    segment: keyof TimeSegments,
  ) {
    update(segment, event.target.value);
  }

  return (
    <div className={styles.timeInput} aria-label={`Target time for track slot ${slotNumber}`}>
      <input
        ref={minutesRef}
        aria-label="Minutes"
        inputMode="numeric"
        maxLength={1}
        placeholder="M"
        value={value.time.minutes}
        onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event, "minutes")}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => handleKeyDown(event, "minutes")}
      />
      <span>:</span>
      <input
        ref={secondsRef}
        aria-label="Seconds"
        inputMode="numeric"
        maxLength={2}
        placeholder="SS"
        value={value.time.seconds}
        onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event, "seconds")}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => handleKeyDown(event, "seconds")}
      />
      <span>.</span>
      <input
        ref={millisecondsRef}
        aria-label="Milliseconds"
        inputMode="numeric"
        maxLength={3}
        placeholder="mmm"
        value={value.time.milliseconds}
        onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event, "milliseconds")}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => handleKeyDown(event, "milliseconds")}
      />
    </div>
  );
}

function TrackPicker({
  maps,
  tracks,
  selectedTrackIds,
  onSelect,
  onClose,
}: {
  maps: MapSummary[];
  tracks: TrackSummary[];
  selectedTrackIds: string[];
  onSelect: (trackId: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredGroups = maps
    .map((map) => {
      const mapTracks = tracks.filter((track) => track.mapId === map.id);
      const mapMatches = map.name.toLocaleLowerCase().includes(normalizedSearch);
      const matchingTracks = normalizedSearch && !mapMatches
        ? mapTracks.filter((track) => track.name.toLocaleLowerCase().includes(normalizedSearch))
        : mapTracks;
      return { map, tracks: matchingTracks, visible: !normalizedSearch || mapMatches || matchingTracks.length > 0 };
    })
    .filter((group) => group.visible && group.tracks.length > 0);

  useEffect(() => {
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event: MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={styles.pickerModal} role="dialog" aria-modal="true" aria-labelledby="track-picker-title">
        <div className={styles.modalHeader}>
          <div>
            <p className={styles.eyebrow}>TRACK DATABASE</p>
            <h2 id="track-picker-title">SELECT A TRACK</h2>
          </div>
          <button className={styles.closeButton} type="button" onClick={onClose} aria-label="Close track picker">×</button>
        </div>
        <input
          className={styles.searchInput}
          placeholder="Search maps or tracks..."
          value={search}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
        />
        <div className={styles.pickerScroll}>
          {filteredGroups.map(({ map, tracks: mapTracks }) => (
            <div className={styles.mapGroup} key={map.id}>
              <div className={styles.mapItem}>
                {map.imageUrl ? (
                  <img src={map.imageUrl} alt={map.name} />
                ) : (
                  <span className={styles.mapInitial}>
                    {map.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <strong>{map.name}</strong>
              </div>
            
              <div className={styles.mapTrackGrid}>
                {mapTracks.map((track) => {
                  const disabled = selectedTrackIds.includes(track.id);
            
                  return (
                    <button
                      key={track.id}
                      type="button"
                      className={styles.pickerTrack}
                      disabled={disabled}
                      onClick={() => onSelect(track.id)}
                    >
                      {track.imageUrl ? (
                        <img src={track.imageUrl} alt={track.name} />
                      ) : (
                        <span className={styles.trackImageFallback}>
                          NO IMAGE
                        </span>
                      )}
            
                      <span className={styles.trackName}>{track.name}</span>
            
                      {disabled}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {filteredGroups.length === 0 && <p className={styles.emptyPicker}>No maps or tracks match that search.</p>}
        </div>
      </section>
    </div>
  );
}

function CarCard({
  candidate,
  isDefault,
  onDisable,
  compact = false,
  className,
}: {
  candidate: PublicOptimizerCandidate;
  isDefault: boolean;
  onDisable?: (carId: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const { configuration } = candidate;
  const { car } = configuration;
  const isGold = configuration.fixedProgression === "GOLD";
  const currentStars = configuration.fixedProgression === "STOCK"
    ? 0
    : configuration.fixedProgression === "STAR"
      ? configuration.starLevel ?? 1
      : car.maxStarLevel;
  const assignments = new Map(configuration.evoAssignments.map((item) => [item.slot, item]));
  const isEvo = configuration.nonFixedProgression === "EVO";
  const isOverclock = configuration.nonFixedProgression === "OC";
  const status = getConfigurationStatus(candidate);
  const statusDetail = isEvo && configuration.evoWeight ? WEIGHT_LABELS[configuration.evoWeight] : null;
  const weightClass = configuration.evoWeight
  ? {
      LIGHT: styles.weightLight,
      NEUTRAL: styles.weightNeutral,
      HEAVY: styles.weightHeavy,
      OVERLOAD: styles.weightOverload,
    }[configuration.evoWeight]
  : "";

  return (
    <article className={` ${styles.carCard} ${compact ? styles.compactCard : ""} ${isGold ? styles.goldCard : ""} ${isEvo ? styles.evoCard : ""} ${className ?? ""} `}>
      <div className={styles.carTopRow}>
        <span className={styles.carClass}>{CLASS_LABELS[car.class]}</span>
        <div className={styles.starCells}>
          {Array.from({ length: Math.min(car.maxStarLevel, 6) }, (_, index) => (
            <span
              key={index}
              className={`${styles.starCell} ${!isGold && index < currentStars ? styles.starFilled : ""} ${isGold ? styles.starGoldLocked : ""}`}
            >{(isGold || index < currentStars) ? "★" : ""}</span>
          ))}
        </div>
        <span className={styles.carTopSpacer} />
      </div>
      <div className={styles.carArtworkRow}>
        <div className={styles.carArtwork}>
          {car.imageUrl ? (
            <img src={car.imageUrl} alt={`${car.brand} ${car.name}`} />
          ) : <span>{`${car.brand} ${car.name}`.slice(0, 2).toUpperCase()}</span>}
        </div>
        <div className={styles.evoColumn}>
          {isEvo && EVO_SLOT_ORDER.map((category) => {
            const assignment = assignments.get(category);
            return (
              <div className={styles.evoCell} key={category} title={assignment?.part.name ?? category.replaceAll("_", " ")}>
                {assignment?.part.imageUrl ? (
                  <img src={assignment.part.imageUrl} alt={assignment.part.name} />
                ) : assignment ? <span>{assignment.part.name.slice(0, 2).toUpperCase()}</span> : null}
                {assignment?.isKeyPart && <b className={styles.keyPartMarker}>KEY PART</b>}
              </div>
            );
          })}
          {isOverclock && <div className={styles.overclockCell}><span>◈ OVERCLOCK</span></div>}
        </div>
      </div>
      <div className={styles.carNameRow}>
        <div className={styles.carIdentity}>
          <small>{car.brand}</small>
          <strong>{car.name}</strong>
        </div>
        <div className={styles.carStatus}>
          <strong>{status}</strong>
          {statusDetail && (
            <small className={`${styles.evoWeight} ${weightClass}`}>{statusDetail}</small>)}
        </div>
      </div>
      {!compact && (
        <>
          <div className={`${styles.carTimeRow} ${styles.bestTimeRow}`}><span>BEST TIME</span><strong>{formatTimeMs(candidate.bestTimeMs)}</strong></div>
          <div className={`${styles.carTimeRow} ${styles.averageTimeRow}`}><span>AVERAGE TIME</span><strong>{candidate.averageTimeMs != null ? formatTimeMs(candidate.averageTimeMs) : "—"}</strong></div>
          {candidate.youtubeUrl && <a className={styles.youtubeButton} href={candidate.youtubeUrl} target="_blank" rel="noreferrer">▶</a>}
          {isDefault && <span className={styles.defaultBadge}>DEFAULT</span>}
        </>
      )}
      {onDisable && <button className={styles.disableCarButton} type="button" onClick={() => onDisable(configuration.id)}>DISABLE</button>}
    </article>
  );
}


function ResultRow({
  lineup,
  selectedMembers,
  candidateById,
  selectedTrackNames,
  onSelectTieMember,
  onDisableCar,
}: {
  lineup: OptimizerLineup;
  selectedMembers: SelectedMemberState;
  candidateById: Map<string, PublicOptimizerCandidate>;
  selectedTrackNames: string[];
  onSelectTieMember: (key: string, recordId: string) => void;
  onDisableCar: (carId: string) => void;
}) {
  const packageAssignments = lineup.assignments.filter(
    (assignment) => assignment.kind === "tie-package",
  );
  const resolutionInput = getTiePackageResolutionInput(lineup, selectedMembers);
  const resolution = resolveTiePackageSelections(resolutionInput);

  const [openTiePackageId, setOpenTiePackageId] = useState<string | null>(null);
  const [tieSearch, setTieSearch] = useState("");

  function getValidOptions(
    assignment: Extract<OptimizerAssignment, { kind: "tie-package" }>,
  ) {
    const occupiedCarIds = new Set(resolutionInput.normalCarIds);

    for (const otherAssignment of packageAssignments) {
      if (otherAssignment.tiePackage.id === assignment.tiePackage.id) continue;

      const selectedRecordId =
        resolution.visitorSelections[otherAssignment.tiePackage.id] ??
        resolution.resolvedSelections[otherAssignment.tiePackage.id];

      const selectedMember = otherAssignment.members.find(
        (member) => member.recordId === selectedRecordId,
      );

      if (selectedMember) occupiedCarIds.add(selectedMember.carId);
    }

    const currentVisitorRecordId =
      resolution.visitorSelections[assignment.tiePackage.id];

    return assignment.members.filter((member) => {
      if (
        occupiedCarIds.has(member.carId) &&
        member.recordId !== currentVisitorRecordId
      ) {
        return false;
      }

      const attempted = resolveTiePackageSelections({
        ...resolutionInput,
        visitorSelections: {
          ...resolutionInput.visitorSelections,
          [assignment.tiePackage.id]: member.recordId,
        },
      });

      return (
        attempted.visitorSelections[assignment.tiePackage.id] === member.recordId &&
        attempted.hasFeasibleCompletion
      );
    });
  }

  function renderAssignment(assignment: OptimizerAssignment | undefined) {
    if (!assignment) {
      return <span className={styles.emptyTrackSlot}>—</span>;
    }

    if (assignment.kind === "record") {
      const candidate = candidateById.get(assignment.candidate.recordId);
      if (!candidate) return null;

      return (
        <div className={styles.resultCarWrap}>
          <CarCard
            candidate={candidate}
            isDefault={false}
            onDisable={onDisableCar}
          />
        </div>
      );
    }

    const packageId = assignment.tiePackage.id;
    const tieKey = getTiePackageSelectionKey(lineup.identity, packageId);

    const currentId = resolution.hasFeasibleCompletion
      ? resolution.resolvedSelections[packageId] ?? ""
      : resolution.visitorSelections[packageId] ?? "";

    const candidate =
      resolution.hasFeasibleCompletion && currentId
        ? candidateById.get(currentId)
        : undefined;

    const options = getValidOptions(assignment);

    const isDefault = Boolean(
      candidate &&
      assignment.tiePackage.defaultRecordId === candidate.recordId,
    );

    return (
      <div className={styles.resultCarWrap}>
        {candidate && (
          <CarCard
            candidate={candidate}
            isDefault={isDefault}
            onDisable={onDisableCar}
          />
        )}
    
        <button
          type="button"
          className={styles.tieSelector}
          onClick={() => {
            setTieSearch("");
            setOpenTiePackageId(
              openTiePackageId === packageId ? null : packageId,
            );
          }}
        >
          <span>
            {candidate ? "CHANGE CAR" : "CHOOSE AN AVAILABLE CAR"}
          </span>
          <span className={styles.tieSelectorCount}>
            {options.length} AVAILABLE
          </span>
        </button>
    
        {openTiePackageId === packageId && (
          <div
            className={styles.tiePopupBackdrop}
            onClick={() => setOpenTiePackageId(null)}
          >
            <div
              className={styles.tiePopup}
              role="dialog"
              aria-modal="true"
              aria-label="Choose a car from this tie package"
              onClick={(event) => event.stopPropagation()}
            >
              <div className={styles.tiePopupHeader}>
                <strong>CHOOSE YOUR CAR</strong>
    
                <button
                  type="button"
                  className={styles.closeButton}
                  onClick={() => setOpenTiePackageId(null)}
                  aria-label="Close car selection"
                >
                  ×
                </button>
              </div>
    
              <input
                type="search"
                className={styles.tieSearch}
                placeholder="SEARCH CAR NAME..."
                value={tieSearch}
                onChange={(event) => setTieSearch(event.target.value)}
              />
    
              <div className={styles.tiePopupList}>
                {options
                  .filter((member) =>
                    member.carName
                      .toLowerCase()
                      .includes(tieSearch.trim().toLowerCase()),
                  )
                  .map((member) => {
                    const optionCandidate = candidateById.get(member.recordId);
    
                    if (!optionCandidate) return null;
    
                    const optionIsDefault =
                      member.recordId === assignment.tiePackage.defaultRecordId;
    
                    const isSelected = member.recordId === currentId;
    
                    return (
                      <div
                        key={member.recordId}
                        className={`${styles.tiePopupOption} ${
                          isSelected ? styles.tiePopupOptionSelected : ""
                        }`}
                        onClick={() => {
                          onSelectTieMember(tieKey, member.recordId);
                          setOpenTiePackageId(null);
                          setTieSearch("");
                        }}
                      >
                        <CarCard
                          candidate={optionCandidate}
                          isDefault={optionIsDefault}
                          compact
                        />
    
                        {isSelected && (
                          <span className={styles.tieSelectedLabel}>
                            CURRENT
                          </span>
                        )}
                      </div>
                    );
                  })}
    
                {options.filter((member) =>
                  member.carName
                    .toLowerCase()
                    .includes(tieSearch.trim().toLowerCase()),
                ).length === 0 && (
                  <div className={styles.tiePopupEmpty}>
                    NO MATCHING CARS FOUND
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className={styles.rankLabel} data-rank={lineup.rank}>
        <strong># TOP {lineup.rank}</strong>
      </div>
      <section className={styles.resultRow}>
        <div className={styles.lineupCards}>
          {!resolution.hasFeasibleCompletion && (
            <div
              className={styles.resultsPlaceholder}
              role="status"
              style={{ gridColumn: "1 / -1" }}
            >
              TIE PACKAGE SELECTIONS NEED RESOLUTION.
            </div>
          )}

          {Array.from({ length: SLOT_COUNT }, (_, slotIndex) => {
            const assignment = lineup.assignments.find(
              (item) => item.slotIndex === slotIndex,
            );

            return (
              <div className={styles.trackColumn} key={slotIndex}>
                <div className={styles.resultTrackName}>
                  {selectedTrackNames[slotIndex] ?? "UNKNOWN TRACK"}
                </div>

                {renderAssignment(assignment)}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function CarLoader() {
  return (
    <div className={styles.carLoader} role="status" aria-label="Calculating lineups">
      <div className={styles.stage}>
        <div className={styles.speedLines} />
        <svg className={styles.racer} viewBox="0 0 220 70" aria-hidden="true">
          <path className={styles.flame} fill="#35d6ff" d="M20 46 L0 50 L20 54Z" />
          <path fill="#141a3d" stroke="#80a6ff" strokeWidth="1.5"
            d="M16 54V40l10-4-6-10 24 6 38-16q22-6 46 2l30 14 44 7q12 4 12 12v3H16z" />
          <path fill="#35d6ff" opacity=".75" d="M80 31l20-12q18-4 32 2l20 11z" />
          <path fill="none" stroke="#bc13fe" strokeWidth="3" d="M24 46h70l20-6h62l30 6" />
          <path fill="#fff" d="M196 46l14 4-14 1z" />
          {[58, 170].map((x) => (
            <g key={x}>
              <circle cx={x} cy="54" r="14" fill="#05060f" />
              <g className={styles.wheel}>
                <circle cx={x} cy="54" r="9" fill="none" stroke="#35d6ff" strokeWidth="2" />
                <path stroke="#fff" strokeWidth="2"
                  d={`M${x - 8} 54h16M${x} 46v16M${x - 6} 48l12 12M${x + 6} 48l-12 12`} />
              </g>
            </g>
          ))}
        </svg>
        <div className={styles.road} />
      </div>
      <span>TUNING YOUR LINEUP...</span>
    </div>
  );
}

export default function TrackSelection({ maps, tracks, candidates }: Props) {
  const [slots, setSlots] = useState<TrackSlot[]>(emptySlots);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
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
  const [showAvailability, setShowAvailability] = useState(false);
  const [showGarageFilters, setShowGarageFilters] = useState(false);
  const [selectedGarageClasses, setSelectedGarageClasses] = useState<CarClass[]>([]);
  const [selectedGarageStars, setSelectedGarageStars] = useState<number[]>([]);
  const [selectedGarageExtensions, setSelectedGarageExtensions] = useState<("OC" | "EVO")[]>([]);
  const [garageSearch, setGarageSearch] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<SelectedMemberState>({});
  const [resultHeight, setResultHeight] = useState<number | null>(null);
  const firstResultRef = useRef<HTMLDivElement>(null);
  const garageScrollRef = useRef<HTMLDivElement>(null);
  const [worstFirst, setWorstFirst] = useState(false);
  const resultsViewportRef = useRef<HTMLDivElement>(null);
  const [isSorting, startSort] = useTransition();

  const trackById = useMemo(() => new Map(tracks.map((track) => [track.id, track])), [tracks]);
  const availableCandidates = useMemo(() => {
    if (!availabilityLoaded) return [];
    return applyAvailability(
      candidates as (PublicOptimizerCandidate & AvailabilityCandidate)[],
      availability,
    ) as PublicOptimizerCandidate[];
  }, [availability, availabilityLoaded, candidates]);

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
  
  const candidateById = useMemo(
    () => new Map(availableCandidates.map((candidate) => [candidate.recordId, candidate])),
    [availableCandidates],
  );

  const selectedTrackIds = slots.flatMap((slot) => slot.trackId ? [slot.trackId] : []);
  const allTracksSelected = slots.every((slot) => slot.trackId !== null);
  const targetTimes = useMemo(() => slots.map((slot) => {
    try {
      return parseVisitorTarget(slot.time, slot.hasTypedInput);
    } catch {
      return null;
    }
  }), [slots]);
  const activeTargetCount = targetTimes.filter((time) => time !== null).length;

  const query = useMemo(
    () => ({ slots, targetTimes, availableCandidates }),
    [slots, targetTimes, availableCandidates],
  );
  const [applied, setApplied] = useState(query);
  const isCalculating = allTracksSelected && query !== applied;
  
  useEffect(() => {
    const timer = setTimeout(() => setApplied(query), 600);
    return () => clearTimeout(timer);
  }, [query]);
  
  const optimizerOutput: OptimizerOutput | null = useMemo(() => {
    if (!applied.slots.every((slot) => slot.trackId !== null)) return null;
    return optimizeLineups({
      tracks: applied.slots.map((slot, index) => ({
        trackId: slot.trackId as string,
        targetTimeMs: applied.targetTimes[index],
      })),
      candidates: applied.availableCandidates,
    });
  }, [applied]);

  const lineups = optimizerOutput?.lineups ?? EMPTY_OPTIMIZER_LINEUPS;
  const displayLineups = useMemo(
    () =>
      worstFirst
        ? [...lineups].sort(
            (a, b) => b.distinctCarCount - a.distinctCarCount || b.rank - a.rank,
          )
        : lineups,
    [lineups, worstFirst],
  );
  const [fog, setFog] = useState({ top: false, bottom: false });

  const updateFog = useCallback(() => {
    const el = resultsViewportRef.current;
    if (!el) return;
    const top = el.scrollTop > 4;
    const bottom = el.scrollHeight - el.clientHeight - el.scrollTop > 4;
    setFog((c) => (c.top === top && c.bottom === bottom ? c : { top, bottom }));
  }, []);

  useEffect(() => {
    const el = resultsViewportRef.current;
    if (!el) return;
  
    const frame = requestAnimationFrame(updateFog);
    const observer = new ResizeObserver(updateFog);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
  
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });
    
  const selectedTrackNames = applied.slots.map((slot) =>
    slot.trackId
      ? trackById.get(slot.trackId)?.name ?? "UNKNOWN TRACK"
      : "SELECT TRACK",
  );

  useEffect(() => {
    if (!showAvailability) return;
  
    if (garageScrollRef.current) {
      garageScrollRef.current.scrollLeft = 0;
    }
  }, [showAvailability, selectedGarageClasses]);

  useEffect(() => {
    if (!showAvailability) return;
  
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
  }, [showAvailability]);

  useEffect(
    () =>
      subscribeAvailabilitySettings(() => {
        const latestAvailability = readAvailabilitySettings();
        const availableRecordIds = new Set(
          applyAvailability(
            candidates as (PublicOptimizerCandidate & AvailabilityCandidate)[],
            latestAvailability,
          )
            .filter((candidate) => candidate.isAvailable)
            .map((candidate) => candidate.recordId),
        );

        setSelectedMembers((current) => {
          const next = { ...current };
          for (const lineup of lineups) {
            const resolution = resolveTiePackageSelections(
              getTiePackageResolutionInput(
                lineup,
                current,
                availableRecordIds,
              ),
            );
            for (const assignment of lineup.assignments) {
              if (assignment.kind !== "tie-package") continue;
              const packageId = assignment.tiePackage.id;
              const key = getTiePackageSelectionKey(lineup.identity, packageId);
              const recordId = current[key];
              if (
                recordId &&
                resolution.visitorSelections[packageId] !== recordId
              ) {
                next[key] = "";
              }
            }
          }

          if (
            Object.keys(current).length === Object.keys(next).length &&
            Object.keys(current).every((key) => current[key] === next[key])
          ) {
            return current;
          }
          return next;
        });
      }),
    [candidates, lineups],
  );

  useEffect(() => {
    const element = firstResultRef.current;
    if (!element || lineups.length === 0) {
      setResultHeight(null);
      return;
    }
    const updateHeight = () => {
      const rowHeight = element.getBoundingClientRect().height;
      if (rowHeight <= 0) return;
      const visibleRows = Math.min(lineups.length, 3);
      setResultHeight(Math.ceil(rowHeight * visibleRows + 14 * (visibleRows - 1)));
    };
    updateHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, [lineups.length, optimizerOutput, worstFirst]);

  function updateSlotTime(index: number, time: TimeSegments, hasTypedInput: boolean) {
    setSlots((current) => current.map((slot, slotIndex) =>
      slotIndex === index ? { ...slot, time, hasTypedInput } : slot,
    ));
  }

  function chooseTrack(trackId: string) {
    if (pickerSlot === null) return;
    setSlots((current) => current.map((slot, index) =>
      index === pickerSlot ? { ...slot, trackId } : slot,
    ));
    setPickerSlot(null);
  }

  function clearTrack(index: number) {
    setSlots((current) => current.map((slot, slotIndex) =>
      slotIndex === index ? { ...slot, trackId: null, time: { ...EMPTY_TIME_SEGMENTS }, hasTypedInput: false } : slot,
    ));
  }

  function toggleOrder() {
    startSort(() => setWorstFirst((current) => !current));
    resultsViewportRef.current?.scrollTo({ top: 0 });
  }

  function saveAvailability(next: AvailabilitySettings) {
    writeAvailabilitySettings(next);
  }

  function disableCar(carId: string) {
    saveAvailability({
      ...availability,
      disabledCarIds: [...new Set([...availability.disabledCarIds, carId])],
    });
  }

  function toggleConfiguration(configurationId: string) {
    const ids = availability.disabledConfigurationIds;
    saveAvailability({
      ...availability,
      disabledConfigurationIds: ids.includes(configurationId)
        ? ids.filter((id) => id !== configurationId)
        : [...ids, configurationId],
    });
  }

  function enableCar(carId: string) {
    saveAvailability({
      ...availability,
      disabledCarIds: availability.disabledCarIds.filter((id) => id !== carId),
    });
  }

  function toggleFixedProgression(candidate: PublicOptimizerCandidate) {
    const configuration = candidate.configuration;
    const rule = {
      carId: candidate.carId,
      fixedProgression: configuration.fixedProgression,
      ...(configuration.fixedProgression === "STAR" ? { starLevel: configuration.starLevel ?? 1 } : {}),
    };
    const isSet = availability.disabledProgressions.some((item) =>
      item.carId === rule.carId && item.fixedProgression === rule.fixedProgression &&
      (item.fixedProgression !== "STAR" || item.starLevel === rule.starLevel),
    );
    const disabledProgressions = isSet
      ? availability.disabledProgressions.filter((item) => !(
          item.carId === rule.carId && item.fixedProgression === rule.fixedProgression &&
          (item.fixedProgression !== "STAR" || item.starLevel === rule.starLevel)
        ))
      : [...availability.disabledProgressions, rule];
    saveAvailability({ ...availability, disabledProgressions });
  }

  function selectTieMember(key: string, recordId: string) {
    setSelectedMembers((current) => ({ ...current, [key]: recordId }));
  }

  const canShowResults = allTracksSelected && optimizerOutput !== null;
  const notification = optimizerOutput?.notification ?? null;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brandMark}>
          <img src="/images/gauntlet-badge.png" alt="Asphalt Gauntlet" />
        </div>
        <div className={styles.brandCopy}>
          <p className={styles.eyebrow}>AGLO - ALU Gauntlet Lineup Optimizer</p>
          <h1>GAUNTLET</h1>
          <p>Find the strongest recorded combinations for your target times.</p>
        </div>
        <div className={availabilityStyles.headerActions}>
          <button
            className={availabilityStyles.availabilityToggle}
            type="button"
            aria-expanded={showAvailability}
            onClick={() => setShowAvailability((value) => !value)}
          >{showAvailability ? (
            "CLOSE GARAGE"
          ) : (
            <>
              <svg
                xmlns="http://w3.org"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
                color="yellow"
              >
                <path d="M16.5 6.5h-9c-.8 0-1.5.5-1.8 1.2L4.2 11l-1.9 1.1A1.5 1.5 0 0 0 1.5 13.4V17a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-.8h13v.8a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3.6a1.5 1.5 0 0 0-.8-1.3L19.8 11l-1.5-3.3a2 2 0 0 0-1.8-1.2zM8 8h8l1.2 2.8H6.8L8 8zm-4.5 5.2 3.2 1v1H3.5v-2zm5.5 1h6v1.3H9v-1.3zm11.5 1h-3.2v-1l3.2-1v2z" />
              </svg>
              GARAGE
            </>
          )}
          </button>
        </div>
      </header>

      {showAvailability && (
        <div className={availabilityStyles.garageBackdrop} role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowAvailability(false);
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
                <button type="button" className={availabilityStyles.garageClose} onClick={() => setShowAvailability(false)} aria-label="Close garage">×</button>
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
                      const isCarDisabled = availability.disabledCarIds.includes(car.id);
                      const isConfigOff = availability.disabledConfigurationIds.includes(configuration.id);

                      const hasRule = availability.disabledProgressions.some((item) =>
                        item.carId === car.id &&
                        item.fixedProgression === configuration.fixedProgression &&
                        (
                          configuration.fixedProgression !== "STAR" ||
                          item.starLevel === (configuration.starLevel ?? 1)
                        )
                      );

                      const available =
                        applyAvailability(
                          [candidate as PublicOptimizerCandidate & AvailabilityCandidate],
                          { ...availability, disabledConfigurationIds: [] }
                        )[0]?.isAvailable ?? false;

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
                                  : toggleFixedProgression(candidate)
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
                                onClick={() => (isCarDisabled ? enableCar(car.id) : disableCar(car.id))}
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
      )}

      <section className={styles.trackSection} aria-labelledby="track-section-title">
        <div className={styles.sectionHeading}>
          <div><span>01</span><h2 id="track-section-title">SELECT YOUR TRACKS</h2></div>
          <p>{selectedTrackIds.length} / 5 SELECTED</p>
        </div>
        <div className={styles.trackGrid}>
          {slots.map((slot, index) => {
            const track = slot.trackId ? trackById.get(slot.trackId) : undefined;
            const map = track?.map;
            return (
              <article className={styles.trackCard} key={index}>
                <div className={styles.trackCardTop}>
                  <div className={styles.trackMapLogo}>
                    {map?.logoUrl ? (
                      <img src={map.logoUrl ?? ""} alt="" />
                    ) : <span>{map?.name.slice(0, 2).toUpperCase() ?? ""}</span>}
                  </div>
                  <div className={styles.trackTitle}>
                    <small>{map?.name ?? `TRACK SLOT ${index + 1}`}</small>
                    <strong>{getTrackTitle(track)}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.trackArtwork}
                  onClick={() => setPickerSlot(index)}
                  aria-label={`Choose track for slot ${index + 1}`}
                  style={track?.imageUrl ? { backgroundImage: `linear-gradient(180deg, transparent 40%, rgba(4,8,35,.7)), url("${track.imageUrl.replaceAll('"', '%22')}")` } : undefined}
                >
                  {!track && <><span className={styles.plus}>+</span><strong>━━━━ CHOOSE TRACK ━━━━</strong></>}
                  {track && <span className={styles.changeTrack}>CHANGE TRACK</span>}
                </button>
                <div className={styles.trackTimeArea}>
                  <span className={styles.targetLabel}>TIME TO BEAT</span>
                  <TimeInput
                    value={slot}
                    slotNumber={index + 1}
                    onChange={(time, hasTypedInput) => updateSlotTime(index, time, hasTypedInput)}
                  />
                  {track && <button className={styles.clearTrack} type="button" onClick={() => clearTrack(index)}>REMOVE</button>}
                </div>
              </article>
            );
          })}
        </div>
      </section>
      
      <section className={styles.resultsSection} aria-labelledby="results-title">
        {isCalculating && <CarLoader />}
        <div className={styles.sectionHeading}>
          <div><span>02</span><h2 id="results-title">RECOMMENDED LINEUPS</h2></div>
          <p>
            {canShowResults
              ? activeTargetCount === 0
              : "AWAITING INPUT"}
          </p>
          {availabilityLoaded && lineups.length > 1 && (
            <button type="button" className={styles.sortToggle} onClick={toggleOrder} disabled={isSorting}>
              {isSorting ? <span className={styles.spinner} /> : "⇅"}{" "}
              {worstFirst ? "WORST → BEST" : "BEST → WORST"}
            </button>
          )}
        </div>
        <div className={styles.resultsFrame} data-top={fog.top} data-bottom={fog.bottom}>
          <div
            ref={resultsViewportRef}
            className={styles.resultsViewport}
            style={resultHeight ? { height: `${resultHeight}px` } : undefined}
          >
            {!availabilityLoaded && (
              <div className={styles.resultsPlaceholder}>LOADING SAVED AVAILABILITY...</div>
            )}
            {availabilityLoaded && !allTracksSelected && (
              <div className={styles.resultsPlaceholder}>SELECT FIVE DISTINCT TRACKS TO CONTINUE.</div>
            )}
            {availabilityLoaded && canShowResults && lineups.length > 0 && (
              <div className={styles.resultsList}>
                {displayLineups.map((lineup, index) => (
                  <div ref={index === 0 ? firstResultRef : undefined} key={lineup.identity}>
                    <ResultRow
                      lineup={lineup}
                      selectedMembers={selectedMembers}
                      candidateById={candidateById}
                      selectedTrackNames={selectedTrackNames}
                      onSelectTieMember={selectTieMember}
                      onDisableCar={toggleConfiguration}
                    />
                  </div>
                ))}
              </div>
            )}
            {availabilityLoaded && canShowResults && lineups.length === 0 && notification && (
              <div className={styles.notification} role="status">
                <span>NO LINEUP AVAILABLE</span>
                <strong>{notification.message}</strong>
              </div>
            )}
            {availabilityLoaded && canShowResults && lineups.length === 0 && !notification && (
              <div className={styles.resultsPlaceholder}>NO LINEUPS AVAILABLE.</div>
            )}
          </div>
        </div>
      </section>

      {pickerSlot !== null && (
        <TrackPicker
          maps={maps}
          tracks={tracks}
          selectedTrackIds={selectedTrackIds.filter((id) => id !== slots[pickerSlot]?.trackId)}
          onSelect={chooseTrack}
          onClose={() => setPickerSlot(null)}
        />
      )}

      {!availabilityLoaded && <span className={styles.srOnly}>Loading saved availability...</span>}
    </div>
  );
}
