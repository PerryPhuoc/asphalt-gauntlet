import { useState } from "react";
import { type PublicOptimizerCandidate } from "@/lib/public-data";
import { type OptimizerAssignment, type OptimizerLineup } from "@/lib/optimizer";
import { getTiePackageSelectionKey, resolveTiePackageSelections, type ResolveTiePackageSelectionsInput } from "@/lib/tie-package-selection";
import styles from "@/app/page.module.css";
import { CarCard } from "./CarCard";
import { SLOT_COUNT, type SelectedMemberState } from "./shared";

export function getTiePackageResolutionInput(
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

export function ResultRow({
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
