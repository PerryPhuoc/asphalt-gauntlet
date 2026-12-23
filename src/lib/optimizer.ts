import type {
  LogicalAssignmentIdentity,
  OptimizerCandidate,
  OptimizerNotification,
  TiePackageSummary,
  TrackTarget,
} from "./domain";
import { getCanonicalLineupIdentity } from "./tie-package-selection";

export type { OptimizerCandidate } from "./domain";

export interface OptimizerInput {
  /** Exactly five distinct visitor-selected tracks. */
  tracks: TrackTarget[];
  /** Active and inactive record projections for the selected tracks. */
  candidates: OptimizerCandidate[];
}

interface OptimizerAssignmentBase {
  /** Position of this track in the visitor's original five-track selection. */
  slotIndex: number;
  trackId: string;
  targetTimeMs: number | null;
  identity: LogicalAssignmentIdentity;
}

export interface OptimizerRecordAssignment extends OptimizerAssignmentBase {
  kind: "record";
  candidate: OptimizerCandidate;
}

export interface OptimizerTiePackageAssignment extends OptimizerAssignmentBase {
  kind: "tie-package";
  tiePackage: TiePackageSummary;
  members: OptimizerCandidate[];
}

export type OptimizerAssignment =
  | OptimizerRecordAssignment
  | OptimizerTiePackageAssignment;

export interface OptimizerLineup {
  rank: number;
  distinctCarCount: number;
  identity: string;
  assignments: OptimizerAssignment[];
}

export interface OptimizerOutput {
  lineups: OptimizerLineup[];
  notification: OptimizerNotification | null;
}

interface ScoredLineup {
  assignments: OptimizerAssignment[];
  distinctCarCount: number;
  /** Internal ranking metric. It is deliberately not part of OptimizerLineup. */
  totalBestTimeMs: number;
  identity: string;
}

interface TargetedTrack {
  trackId: string;
  targetTimeMs: number | null;
  slotIndex: number;
}

const NOTIFICATIONS: Record<OptimizerNotification["code"], string> = {
  NO_AVAILABLE_CAR_CONFIGURATION:
    "No available car/configuration for one or more selected tracks.",
  NO_QUALIFYING_RESULT:
    "Records exist, but none beat the target time.",
  NO_RECORD: "No record exists for one or more selected tracks.",
  EASTER_EGG: "You are cooked. Why you facing this Alien 💀",
};

function createNotification(
  code: OptimizerNotification["code"],
): OptimizerNotification {
  return { code, message: NOTIFICATIONS[code] };
}

function isUsableRecord(candidate: OptimizerCandidate): boolean {
  // Configuration/car activity is checked separately so an existing record
  // with unavailable inventory produces the correct notification state.
  return (
    candidate.isRecordActive &&
    Number.isSafeInteger(candidate.bestTimeMs) &&
    candidate.bestTimeMs > 0
  );
}

function validateInput(input: OptimizerInput): void {
  if (input.tracks.length !== 5) {
    throw new Error("The optimizer requires exactly five selected tracks.");
  }

  const trackIds = input.tracks.map(({ trackId }) => trackId);
  if (new Set(trackIds).size !== 5) {
    throw new Error("The five selected tracks must be distinct.");
  }

  for (const track of input.tracks) {
    if (!track.trackId.trim()) {
      throw new Error("Selected track IDs must not be empty.");
    }

    if (
      track.targetTimeMs !== null &&
      (!Number.isSafeInteger(track.targetTimeMs) || track.targetTimeMs < 0)
    ) {
      throw new Error(
        "Target times must be null or non-negative integer milliseconds.",
      );
    }
  }
}

function compareScoredLineups(a: ScoredLineup, b: ScoredLineup): number {
  return (
    b.distinctCarCount - a.distinctCarCount ||
    a.totalBestTimeMs - b.totalBestTimeMs ||
    a.identity.localeCompare(b.identity)
  );
}

function haveEqualRankScore(a: ScoredLineup, b: ScoredLineup): boolean {
  return (
    a.distinctCarCount === b.distinctCarCount &&
    a.totalBestTimeMs === b.totalBestTimeMs
  );
}

function getAssignmentBestTime(assignment: OptimizerAssignment): number {
  return assignment.kind === "record"
    ? assignment.candidate.bestTimeMs
    : assignment.tiePackage.bestTimeMs;
}

function getAssignmentCarChoices(
  assignment: OptimizerAssignment,
): string[] {
  if (assignment.kind === "record") return [assignment.candidate.carId];
  return [
    ...new Set(
      assignment.members
        .filter(
          (member) =>
            member.isRecordActive &&
            member.isConfigurationActive &&
            member.isCarActive &&
            member.isAvailable,
        )
        .map((member) => member.carId),
    ),
  ];
}

function hasDistinctCarCompletion(
  assignments: OptimizerAssignment[],
): boolean {
  const normalCarIds = new Set<string>();
  const packageChoices: string[][] = [];

  for (const assignment of assignments) {
    if (assignment.kind === "tie-package") {
      packageChoices.push(getAssignmentCarChoices(assignment));
      continue;
    }

    if (normalCarIds.has(assignment.candidate.carId)) return false;
    normalCarIds.add(assignment.candidate.carId);
  }

  const choices = packageChoices.map((packageMembers) =>
    packageMembers.filter((carId) => !normalCarIds.has(carId)),
  );
  if (choices.some((packageMembers) => packageMembers.length === 0)) {
    return false;
  }

  choices.sort((a, b) => a.length - b.length);

  function search(index: number, usedCarIds: Set<string>): boolean {
    if (index === choices.length) return true;

    for (const carId of choices[index]) {
      if (usedCarIds.has(carId)) continue;
      usedCarIds.add(carId);
      if (search(index + 1, usedCarIds)) return true;
      usedCarIds.delete(carId);
    }

    return false;
  }

  return search(0, new Set(normalCarIds));
}

/**
 * Generate every valid 3–5 car lineup from records on targeted tracks.
 *
 * Important domain details:
 * - Only targeted tracks contribute candidates or ranking time.
 * - A track with no qualifying records does not invalidate other tracks.
 * - Each selected track slot contributes at most one assignment per lineup.
 * - A car may appear only once in a lineup, even if it has several records.
 * - A lineup must contain 3–5 distinct cars; no fillers are introduced.
 * - Ranking is distinct-car count descending, then total best time ascending.
 * - Equal scores share a dense rank.
 * - Total time is internal and is never returned to the visitor-facing output.
 */
export function optimizeLineups(input: OptimizerInput): OptimizerOutput {
  validateInput(input);

  const selectedTrackIds = new Set(input.tracks.map(({ trackId }) => trackId));
  const usableRecords = input.candidates.filter(
    (candidate) =>
      selectedTrackIds.has(candidate.trackId) && isUsableRecord(candidate),
  );

  const targetedTracks: TargetedTrack[] = input.tracks.map(
    (track, slotIndex) => ({
      trackId: track.trackId,
      targetTimeMs:
        track.targetTimeMs !== null && track.targetTimeMs > 0
          ? track.targetTimeMs
          : null,
      slotIndex,
    }),
  );
  
  const targetCount = targetedTracks.filter(
    (track) => track.targetTimeMs !== null,
  ).length;
  let hasNoAvailable = false;
  let hasNoQualifying = false;
  let hasNoRecord = false;
  let noQualifyingTrackCount = 0;

  const candidatePool: OptimizerAssignment[] = [];
  const candidatesById = new Map(
    usableRecords.map((candidate) => [candidate.recordId, candidate]),
  );
  const packageMemberRecordIds = new Set(
    usableRecords.flatMap((candidate) =>
      candidate.tiePackage?.members.map((member) => member.recordId) ?? [],
    ),
  );

  for (const track of targetedTracks) {
    const recordsOnTrack = usableRecords.filter(
      (candidate) => candidate.trackId === track.trackId,
    );

    if (recordsOnTrack.length === 0) {
      hasNoRecord = true;
      continue;
    }

    const logicalAssignments: OptimizerAssignment[] = [];
    const handledPackages = new Set<string>();

    for (const candidate of recordsOnTrack) {
      const tiePackage = candidate.tiePackage;
      if (!tiePackage) {
        if (packageMemberRecordIds.has(candidate.recordId)) continue;
        logicalAssignments.push({
          kind: "record",
          slotIndex: track.slotIndex,
          trackId: track.trackId,
          targetTimeMs: track.targetTimeMs,
          identity: { kind: "record", recordId: candidate.recordId },
          candidate,
        });
        continue;
      }

      if (handledPackages.has(tiePackage.id)) continue;
      handledPackages.add(tiePackage.id);

      const members = tiePackage.members.flatMap((member) => {
        const memberCandidate = candidatesById.get(member.recordId);
        if (
          !memberCandidate ||
          memberCandidate.trackId !== tiePackage.trackId ||
          memberCandidate.bestTimeMs !== tiePackage.bestTimeMs
        ) {
          return [];
        }
        return [memberCandidate];
      });

      logicalAssignments.push({
        kind: "tie-package",
        slotIndex: track.slotIndex,
        trackId: track.trackId,
        targetTimeMs: track.targetTimeMs,
        identity: { kind: "tie-package", packageId: tiePackage.id },
        tiePackage,
        members,
      });
    }

    const availableAssignments = logicalAssignments.filter((assignment) =>
      assignment.kind === "record"
        ? assignment.candidate.isConfigurationActive &&
          assignment.candidate.isCarActive &&
          assignment.candidate.isAvailable
        : getAssignmentCarChoices(assignment).length > 0,
    );

    if (availableAssignments.length === 0) {
      hasNoAvailable = true;
      continue;
    }

    const qualifyingAssignments = availableAssignments.filter(
      (assignment) =>
        track.targetTimeMs === null ||
        getAssignmentBestTime(assignment) < track.targetTimeMs,
    );

    if (qualifyingAssignments.length === 0) {
      hasNoQualifying = true;
    
      if (track.targetTimeMs !== null) {
        noQualifyingTrackCount += 1;
      }
    
      continue;
    }

    candidatePool.push(...qualifyingAssignments);
  }

  // Candidate order only determines stable display order, never rank.
  candidatePool.sort(
    (a, b) =>
      a.slotIndex - b.slotIndex ||
      getAssignmentBestTime(a) - getAssignmentBestTime(b) ||
      getCanonicalLineupIdentity([a.identity]).localeCompare(
        getCanonicalLineupIdentity([b.identity]),
      ),
  );

  const allLineups: ScoredLineup[] = [];
  const seenLineupIdentities = new Set<string>();

  function search(
    startIndex: number,
    assignments: OptimizerAssignment[],
    totalBestTimeMs: number,
    usedSlotIndices: Set<number>,
  ): void {
    if (assignments.length >= 3 && hasDistinctCarCompletion(assignments)) {
      const identity = getCanonicalLineupIdentity(
        assignments.map(({ identity: assignmentIdentity }) => assignmentIdentity),
      );

      if (!seenLineupIdentities.has(identity)) {
        seenLineupIdentities.add(identity);
        allLineups.push({
          assignments: [...assignments],
          distinctCarCount: assignments.length,
          totalBestTimeMs,
          identity,
        });
      }
    }

    if (assignments.length === 5) {
      return;
    }

    for (let index = startIndex; index < candidatePool.length; index += 1) {
      const assignment = candidatePool[index];

      // A lineup can contain only one assignment for each selected track.
      if (usedSlotIndices.has(assignment.slotIndex)) {
        continue;
      }

      assignments.push(assignment);
      usedSlotIndices.add(assignment.slotIndex);

      if (hasDistinctCarCompletion(assignments)) {
        search(
          index + 1,
          assignments,
          totalBestTimeMs + getAssignmentBestTime(assignment),
          usedSlotIndices,
        );
      }

      usedSlotIndices.delete(assignment.slotIndex);
      assignments.pop();
    }
  }

  search(0, [], 0, new Set<number>());

  // A target must be beaten before the optimizer can return a lineup.
  // The Easter egg is reserved for all five targeted tracks failing.
  if (hasNoQualifying) {
    if (hasNoAvailable) {
      return {
        lineups: [],
        notification: createNotification("NO_AVAILABLE_CAR_CONFIGURATION"),
      };
    }

    const shouldShowEasterEgg =
      targetCount === 5 &&
      noQualifyingTrackCount === 5 &&
      !hasNoRecord &&
      !hasNoAvailable;

    return {
      lineups: [],
      notification: createNotification(
        shouldShowEasterEgg
          ? "EASTER_EGG"
          : "NO_QUALIFYING_RESULT",
      ),
    };
  }

  if (allLineups.length === 0) {
  // The five-target challenge has a special Easter egg outcome:
  // all five tracks have records and available configurations,
  // but none of their records beats its target time.
  const shouldShowEasterEgg =
    targetedTracks.length === 5 &&
    targetedTracks.every((track) => track.targetTimeMs !== null) &&
    !hasNoRecord &&
    !hasNoAvailable &&
    hasNoQualifying;

  if (shouldShowEasterEgg) {
    return {
      lineups: [],
      notification: createNotification("EASTER_EGG"),
    };
  }

  // Notifications are fallback states. A valid lineup from other targeted
  // tracks must not be discarded because one track has no qualifying record.
  if (hasNoAvailable) {
    return {
      lineups: [],
      notification: createNotification("NO_AVAILABLE_CAR_CONFIGURATION"),
    };
  }

  if (hasNoQualifying) {
    return {
      lineups: [],
      notification: createNotification("NO_QUALIFYING_RESULT"),
    };
  }

  if (hasNoRecord) {
    return {
      lineups: [],
      notification: createNotification("NO_RECORD"),
    };
  }

  return {
    lineups: [],
    notification: createNotification("EASTER_EGG"),
  };
}

  allLineups.sort(compareScoredLineups);

  const lineups: OptimizerLineup[] = [];
  let currentRank = 0;
  let previous: ScoredLineup | null = null;

  for (const scored of allLineups) {
    if (previous === null || !haveEqualRankScore(scored, previous)) {
      currentRank += 1;
      previous = scored;
    }

    lineups.push({
      rank: currentRank,
      distinctCarCount: scored.distinctCarCount,
      identity: scored.identity,
      assignments: scored.assignments,
    });
  }

  return { lineups, notification: null };
}
