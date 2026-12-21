import assert from "node:assert/strict";
import test from "node:test";

import type { OptimizerCandidate, TrackTarget } from "./domain";
import { optimizeLineups, type OptimizerInput } from "./optimizer";
import { resolveTiePackageSelections } from "./tie-package-selection";

const FIVE_TRACKS: TrackTarget[] = [
  { trackId: "track-a", targetTimeMs: 1_000 },
  { trackId: "track-b", targetTimeMs: 1_000 },
  { trackId: "track-c", targetTimeMs: 1_000 },
  { trackId: "track-d", targetTimeMs: null },
  { trackId: "track-e", targetTimeMs: null },
];

function candidate(
  trackId: string,
  recordId: string,
  carId: string,
  bestTimeMs: number,
  overrides: Partial<OptimizerCandidate> = {},
): OptimizerCandidate {
  return {
    recordId,
    trackId,
    configurationId: `configuration-${recordId}`,
    carId,
    carName: carId,
    bestTimeMs,
    isRecordActive: true,
    isConfigurationActive: true,
    isCarActive: true,
    isAvailable: true,
    tiePackage: null,
    ...overrides,
  };
}

function input(
  candidates: OptimizerCandidate[],
  tracks: TrackTarget[] = FIVE_TRACKS,
): OptimizerInput {
  return { tracks, candidates };
}

function bestLineup(result: ReturnType<typeof optimizeLineups>) {
  assert.ok(result.lineups.length > 0, "expected at least one lineup");
  return result.lineups[0];
}

function getAssignmentRecordId(
  assignment: ReturnType<typeof optimizeLineups>["lineups"][number]["assignments"][number],
): string {
  assert.equal(assignment.kind, "record");
  return assignment.candidate.recordId;
}

function getAssignmentCarId(
  assignment: ReturnType<typeof optimizeLineups>["lineups"][number]["assignments"][number],
): string {
  assert.equal(assignment.kind, "record");
  return assignment.candidate.carId;
}

function getAssignmentBestTime(
  assignment: ReturnType<typeof optimizeLineups>["lineups"][number]["assignments"][number],
): number {
  return assignment.kind === "record"
    ? assignment.candidate.bestTimeMs
    : assignment.tiePackage.bestTimeMs;
}

function tiedCandidates(
  trackId: string,
  packageId: string,
  bestTimeMs: number,
  members: Array<{ recordId: string; carId: string; isAvailable?: boolean }>,
  defaultRecordId: string | null,
): OptimizerCandidate[] {
  const tiePackage = {
    id: packageId,
    trackId,
    bestTimeMs,
    defaultRecordId,
    needsDefault: defaultRecordId === null,
    members: members.map((member) => ({
      recordId: member.recordId,
      configurationId: `configuration-${member.recordId}`,
      carId: member.carId,
      carName: member.carId,
      bestTimeMs,
      youtubeUrl: null,
    })),
  };

  return members.map((member) =>
    candidate(trackId, member.recordId, member.carId, bestTimeMs, {
      isAvailable: member.isAvailable ?? true,
      tiePackage,
    }),
  );
}

test("requires exactly five distinct selected tracks", () => {
  assert.throws(
    () => optimizeLineups(input([], FIVE_TRACKS.slice(0, 4))),
    /exactly five/,
  );

  const duplicateTracks = [...FIVE_TRACKS];
  duplicateTracks[4] = { trackId: "track-a", targetTimeMs: null };
  assert.throws(() => optimizeLineups(input([], duplicateTracks)), /distinct/);
});

test("validates target values as non-negative integer milliseconds", () => {
  const invalid = [...FIVE_TRACKS];
  invalid[0] = { trackId: "track-a", targetTimeMs: 1.5 };
  assert.throws(() => optimizeLineups(input([], invalid)), /Target times/);

  invalid[0] = { trackId: "track-a", targetTimeMs: -1 };
  assert.throws(() => optimizeLineups(input([], invalid)), /Target times/);
});

test("uses strict bestTimeMs < targetTimeMs comparison", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "equal", "car-1", 1_000),
      candidate("track-a", "slower", "car-2", 1_001),
      candidate("track-a", "faster-1", "car-3", 999),
      candidate("track-a", "faster-2", "car-4", 998),
      candidate("track-a", "faster-3", "car-5", 997),
    ]),
  );

  const ids = bestLineup(result).assignments.map(getAssignmentRecordId);
  assert.ok(!ids.includes("equal"));
  assert.ok(!ids.includes("slower"));
  assert.equal(result.notification, null);
});

test("allows multiple records from one targeted track in a lineup", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "a-1", "car-1", 900),
      candidate("track-a", "a-2", "car-2", 910),
      candidate("track-a", "a-3", "car-3", 920),
    ]),
  );

  const lineup = bestLineup(result);
  assert.equal(lineup.assignments.length, 3);
  assert.ok(lineup.assignments.every(({ trackId }) => trackId === "track-a"));
  assert.equal(new Set(lineup.assignments.map(getAssignmentCarId)).size, 3);
});

test("one or two targeted tracks can produce a lineup with three distinct cars", () => {
  const tracks = FIVE_TRACKS.map((track, index) => ({
    ...track,
    targetTimeMs: index < 2 ? 1_000 : null,
  }));
  const result = optimizeLineups(
    input(
      [
        candidate("track-a", "a-1", "car-1", 900),
        candidate("track-b", "b-1", "car-2", 910),
        candidate("track-b", "b-2", "car-3", 920),
      ],
      tracks,
    ),
  );

  assert.equal(bestLineup(result).distinctCarCount, 3);
  assert.equal(result.notification, null);
});

test("a track with no qualifying records does not invalidate other tracks", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "a-1", "car-1", 900),
      candidate("track-a", "a-2", "car-2", 910),
      candidate("track-a", "a-3", "car-3", 920),
      candidate("track-b", "b-equal", "car-4", 1_000),
    ]),
  );

  assert.equal(bestLineup(result).distinctCarCount, 3);
  assert.equal(result.notification, null);
});

test("does not reuse a car within one lineup", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "same-car-a", "car-1", 800),
      candidate("track-b", "same-car-b", "car-1", 810),
      candidate("track-c", "car-2", "car-2", 820),
      candidate("track-a", "car-3", "car-3", 830),
    ]),
  );

  for (const lineup of result.lineups) {
    const carIds = lineup.assignments.map(getAssignmentCarId);
    assert.equal(new Set(carIds).size, carIds.length);
  }
});

test("generates lineups containing three, four or five cars only", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "r1", "car-1", 900),
      candidate("track-a", "r2", "car-2", 901),
      candidate("track-b", "r3", "car-3", 902),
      candidate("track-b", "r4", "car-4", 903),
      candidate("track-c", "r5", "car-5", 904),
      candidate("track-c", "r6", "car-6", 905),
    ]),
  );

  assert.ok(result.lineups.length > 0);
  assert.ok(
    result.lineups.every(
      (lineup) => lineup.assignments.length >= 3 && lineup.assignments.length <= 5,
    ),
  );
});

test("ranks by distinct car count before total best time", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "fast-1", "car-1", 100),
      candidate("track-a", "fast-2", "car-2", 100),
      candidate("track-a", "fast-3", "car-3", 100),
      candidate("track-a", "slower-4", "car-4", 500),
      candidate("track-a", "slower-5", "car-5", 500),
    ]),
  );

  assert.equal(bestLineup(result).distinctCarCount, 5);
});

test("uses total best time as the secondary ranking criterion", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "fast-1", "car-1", 800),
      candidate("track-a", "fast-2", "car-2", 810),
      candidate("track-a", "fast-3", "car-3", 820),
      candidate("track-a", "slow-1", "car-4", 900),
      candidate("track-a", "slow-2", "car-5", 910),
      candidate("track-a", "slow-3", "car-6", 920),
    ]),
  );

  const first = bestLineup(result);
  const firstTotal = first.assignments.reduce(
    (sum, assignment) => sum + getAssignmentBestTime(assignment),
    0,
  );
  const sameCarCountSecond = result.lineups.find(
    (lineup) =>
      lineup.rank > first.rank && lineup.distinctCarCount === first.distinctCarCount,
  );

  assert.ok(sameCarCountSecond);
  const secondTotal = sameCarCountSecond.assignments.reduce(
    (sum, assignment) => sum + getAssignmentBestTime(assignment),
    0,
  );
  assert.ok(firstTotal < secondTotal);
});

test("assigns dense ranks to lineups with equal scores", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "r1", "car-1", 900),
      candidate("track-a", "r2", "car-2", 900),
      candidate("track-a", "r3", "car-3", 900),
      candidate("track-a", "r4", "car-4", 900),
    ]),
  );

  const rankTwo = result.lineups.filter((lineup) => lineup.rank === 2);
  assert.equal(result.lineups[0].rank, 1);
  assert.ok(rankTwo.length > 1);
  assert.ok(!result.lineups.some((lineup) => lineup.rank === 3));
});

test("ignores records from untargeted and unselected tracks", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "a-1", "car-1", 900),
      candidate("track-a", "a-2", "car-2", 910),
      candidate("track-a", "a-3", "car-3", 920),
      candidate("track-d", "untargeted", "car-4", 100),
      candidate("not-selected", "not-selected", "car-5", 100),
    ]),
  );

  const ids = bestLineup(result).assignments.map(getAssignmentRecordId);
  assert.ok(!ids.includes("untargeted"));
  assert.ok(!ids.includes("not-selected"));
});

test("filters inactive records, configurations and cars", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "inactive-record", "car-1", 800, { isRecordActive: false }),
      candidate("track-a", "inactive-config", "car-2", 810, { isConfigurationActive: false }),
      candidate("track-a", "inactive-car", "car-3", 820, { isCarActive: false }),
      candidate("track-a", "active-1", "car-4", 830),
      candidate("track-a", "active-2", "car-5", 840),
      candidate("track-a", "active-3", "car-6", 850),
    ]),
  );

  const ids = bestLineup(result).assignments.map(getAssignmentRecordId);
  assert.deepEqual(new Set(ids), new Set(["active-1", "active-2", "active-3"]));
});

test("returns no-available notification before other notification states", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "unavailable", "car-1", 900, { isAvailable: false }),
      candidate("track-b", "equal", "car-2", 1_000),
    ]),
  );

  assert.equal(result.notification?.code, "NO_AVAILABLE_CAR_CONFIGURATION");
});

test("returns no-qualifying notification before no-record", () => {
  const result = optimizeLineups(
    input([candidate("track-a", "equal", "car-1", 1_000)]),
  );

  assert.equal(result.notification?.code, "NO_QUALIFYING_RESULT");
});

test("returns no-record notification when a targeted track has no records", () => {
  const result = optimizeLineups(input([]));
  assert.equal(result.notification?.code, "NO_RECORD");
});

test("returns the exact Alien easter egg when no earlier notification applies", () => {
  const singleTargetTracks = FIVE_TRACKS.map((track, index) => ({
    ...track,
    targetTimeMs: index === 0 ? 1_000 : null,
  }));
  const result = optimizeLineups(
    input(
      [
        candidate("track-a", "a-1", "car-1", 900),
        candidate("track-a", "a-2", "car-1", 910),
      ],
      singleTargetTracks,
    ),
  );

  assert.deepEqual(result.notification, {
    code: "EASTER_EGG",
    message: "You are cooked. Why you facing this Alien 💀",
  });
});

test("does not expose internal lineup total time", () => {
  const result = optimizeLineups(
    input([
      candidate("track-a", "r1", "car-1", 900),
      candidate("track-a", "r2", "car-2", 910),
      candidate("track-a", "r3", "car-3", 920),
    ]),
  );

  const serialized = JSON.stringify(bestLineup(result));
  assert.ok(!serialized.includes("totalBestTimeMs"));
  assert.ok(!serialized.includes("totalTimeMs"));
});

test("zero and null targets are both inactive", () => {
  const tracks = FIVE_TRACKS.map((track, index) => ({
    ...track,
    targetTimeMs: index === 0 ? 0 : null,
  }));
  const result = optimizeLineups(
    input(
      [
        candidate("track-a", "a-1", "car-1", 100),
        candidate("track-a", "a-2", "car-2", 200),
        candidate("track-a", "a-3", "car-3", 300),
      ],
      tracks,
    ),
  );

  assert.equal(result.lineups.length, 0);
  assert.equal(result.notification?.code, "EASTER_EGG");
});

test("treats a Tie Package as one logical assignment", () => {
  const result = optimizeLineups(
    input([
      ...tiedCandidates(
        "track-a",
        "package-a",
        900,
        [
          { recordId: "tie-a-1", carId: "car-1" },
          { recordId: "tie-a-2", carId: "car-2" },
        ],
        "tie-a-1",
      ),
      candidate("track-b", "normal-b", "car-3", 910),
      candidate("track-c", "normal-c", "car-4", 920),
    ]),
  );

  const lineup = bestLineup(result);
  assert.equal(lineup.assignments.length, 3);
  assert.equal(lineup.assignments.filter((item) => item.kind === "tie-package").length, 1);
  const packageAssignment = lineup.assignments.find(
    (item) => item.kind === "tie-package",
  );
  assert.ok(packageAssignment);
  assert.equal(packageAssignment.tiePackage.id, "package-a");
  assert.equal(packageAssignment.members.length, 2);
  assert.equal(lineup.distinctCarCount, 3);
  assert.equal(
    lineup.assignments.reduce(
      (total, assignment) => total + getAssignmentBestTime(assignment),
      0,
    ),
    900 + 910 + 920,
  );
});

test("uses global feasibility matching across packages and normal Records", () => {
  const result = optimizeLineups(
    input([
      ...tiedCandidates(
        "track-a",
        "package-a",
        900,
        [
          { recordId: "a-car-1", carId: "car-1" },
          { recordId: "a-car-2", carId: "car-2" },
        ],
        "a-car-1",
      ),
      ...tiedCandidates(
        "track-b",
        "package-b",
        910,
        [
          { recordId: "b-car-1", carId: "car-1" },
          { recordId: "b-car-3", carId: "car-3" },
        ],
        "b-car-1",
      ),
      candidate("track-c", "normal-c", "car-2", 920),
    ]),
  );

  const lineup = result.lineups.find((item) => item.assignments.length === 3);
  assert.ok(lineup);
  assert.equal(lineup.distinctCarCount, 3);
  assert.deepEqual(
    new Set(lineup.assignments.map((item) => item.kind)),
    new Set(["tie-package", "record"]),
  );
  assert.equal(lineup.assignments.filter((item) => item.kind === "tie-package").length, 2);
});

test("does not use colliding database defaults to reject a feasible package lineup", () => {
  const result = optimizeLineups(
    input([
      ...tiedCandidates(
        "track-a",
        "package-a",
        900,
        [
          { recordId: "a-car-1", carId: "car-1" },
          { recordId: "a-car-2", carId: "car-2" },
        ],
        "a-car-1",
      ),
      ...tiedCandidates(
        "track-b",
        "package-b",
        910,
        [
          { recordId: "b-car-1", carId: "car-1" },
          { recordId: "b-car-3", carId: "car-3" },
        ],
        "b-car-1",
      ),
      candidate("track-c", "normal-c", "car-2", 920),
    ]),
  );

  assert.ok(result.lineups.some((lineup) => lineup.assignments.length === 3));
});

test("rejects a logical lineup when package member Cars have no distinct matching", () => {
  const result = optimizeLineups(
    input([
      ...tiedCandidates(
        "track-a",
        "package-a",
        900,
        [{ recordId: "a-car-1", carId: "car-1" }],
        "a-car-1",
      ),
      ...tiedCandidates(
        "track-b",
        "package-b",
        910,
        [{ recordId: "b-car-1", carId: "car-1" }],
        "b-car-1",
      ),
      candidate("track-c", "normal-c", "car-2", 920),
    ]),
  );

  assert.equal(result.lineups.length, 0);
});

test("keeps ranking and logical lineups stable when package database defaults change", () => {
  const makeCandidates = (defaultRecordId: string) => [
    ...tiedCandidates(
      "track-a",
      "package-a",
      900,
      [
        { recordId: "tie-a-1", carId: "car-1" },
        { recordId: "tie-a-2", carId: "car-2" },
      ],
      defaultRecordId,
    ),
    candidate("track-b", "normal-b", "car-3", 910),
    candidate("track-c", "normal-c", "car-4", 920),
  ];

  const first = optimizeLineups(input(makeCandidates("tie-a-1")));
  const second = optimizeLineups(input(makeCandidates("tie-a-2")));
  const project = (result: ReturnType<typeof optimizeLineups>) =>
    result.lineups.map(({ identity, rank, distinctCarCount }) => ({
      identity,
      rank,
      distinctCarCount,
    }));

  assert.deepEqual(project(first), project(second));
});

test("visitor member switching changes only local resolution, not optimizer ranking", () => {
  const packageCandidates = tiedCandidates(
    "track-a",
    "package-a",
    900,
    [
      { recordId: "tie-a-1", carId: "car-1" },
      { recordId: "tie-a-2", carId: "car-2" },
    ],
    "tie-a-1",
  );
  const candidates = [
    ...packageCandidates,
    candidate("track-b", "normal-b", "car-3", 910),
    candidate("track-c", "normal-c", "car-4", 920),
  ];
  const packageSummary = packageCandidates[0].tiePackage;
  assert.ok(packageSummary);
  const packageInput = {
    packageId: packageSummary.id,
    defaultRecordId: packageSummary.defaultRecordId,
    members: packageSummary.members.map((member) => {
      const source = packageCandidates.find(
        (item) => item.recordId === member.recordId,
      );
      assert.ok(source);
      return {
        recordId: member.recordId,
        carId: member.carId,
        isRecordActive: source.isRecordActive,
        isConfigurationActive: source.isConfigurationActive,
        isCarActive: source.isCarActive,
        isAvailable: source.isAvailable,
      };
    }),
  };
  const resolveVisitorChoice = (recordId: string) =>
    resolveTiePackageSelections({
      normalCarIds: ["car-3", "car-4"],
      packages: [packageInput],
      visitorSelections: { "package-a": recordId },
    });
  const projectRanking = (result: ReturnType<typeof optimizeLineups>) =>
    result.lineups.map(({ identity, rank, distinctCarCount }) => ({
      identity,
      rank,
      distinctCarCount,
    }));
  const firstChoice = resolveVisitorChoice("tie-a-1");
  const firstRanking = projectRanking(optimizeLineups(input(candidates)));
  const secondChoice = resolveVisitorChoice("tie-a-2");
  const secondRanking = projectRanking(optimizeLineups(input(candidates)));

  assert.notDeepEqual(
    firstChoice.resolvedSelections,
    secondChoice.resolvedSelections,
  );
  assert.deepEqual(secondRanking, firstRanking);
});

test("does not add package member Records as normal optimizer assignments", () => {
  const packageMembers = tiedCandidates(
    "track-a",
    "package-a",
    900,
    [
      { recordId: "tie-a-1", carId: "car-1" },
      { recordId: "tie-a-2", carId: "car-2" },
    ],
    "tie-a-1",
  );
  packageMembers[1] = { ...packageMembers[1], tiePackage: null };

  const result = optimizeLineups(
    input([
      ...packageMembers,
      candidate("track-b", "normal-b", "car-3", 910),
      candidate("track-c", "normal-c", "car-4", 920),
    ]),
  );

  const packageLineups = result.lineups.filter(
    (lineup) => lineup.assignments.some((item) => item.kind === "tie-package"),
  );
  assert.ok(packageLineups.length > 0);
  for (const lineup of packageLineups) {
    const packageRecordIds = lineup.assignments.flatMap((item) =>
      item.kind === "tie-package"
        ? item.members.map((member) => member.recordId)
        : [],
    );
    const normalRecordIds = lineup.assignments.flatMap((item) =>
      item.kind === "record" ? [item.candidate.recordId] : [],
    );
    assert.equal(packageRecordIds.some((id) => normalRecordIds.includes(id)), false);
  }
});
