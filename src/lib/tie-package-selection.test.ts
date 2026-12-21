import assert from "node:assert/strict";
import test from "node:test";

import type {
  LogicalAssignmentIdentity,
  TiePackageSelectionInput,
} from "./domain";
import {
  getCanonicalLineupIdentity,
  resolveTiePackageSelections,
} from "./tie-package-selection";

function member(
  recordId: string,
  carId: string,
  overrides: Partial<TiePackageSelectionInput["members"][number]> = {},
) {
  return {
    recordId,
    carId,
    isRecordActive: true,
    isConfigurationActive: true,
    isCarActive: true,
    isAvailable: true,
    ...overrides,
  };
}

function tiePackage(
  packageId: string,
  members: TiePackageSelectionInput["members"],
  defaultRecordId: string | null = null,
): TiePackageSelectionInput {
  return { packageId, members, defaultRecordId };
}

test("does not replace an unavailable default with an available alternative", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [
        member("record-default", "car-1", { isAvailable: false }),
        member("record-alternative", "car-2"),
      ], "record-default"),
    ],
    selections: {},
  });

  assert.deepEqual(result.selections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("leaves all packages with colliding database defaults unresolved", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [
        member("a-default", "car-1"),
        member("a-alternative", "car-2"),
      ], "a-default"),
      tiePackage("package-b", [
        member("b-default", "car-1"),
        member("b-alternative", "car-3"),
      ], "b-default"),
    ],
    selections: {},
  });

  assert.deepEqual(result.selections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a", "package-b"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("requires explicit choices to resolve overlapping package defaults", () => {
  const packages = [
    tiePackage("package-a", [
      member("a-car-1", "car-1"),
      member("a-car-2", "car-2"),
    ], "a-car-1"),
    tiePackage("package-b", [
      member("b-car-1", "car-1"),
      member("b-car-3", "car-3"),
    ], "b-car-1"),
  ];

  const initial = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    selections: {},
  });
  assert.deepEqual(initial.selections, {});

  const firstChoice = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    selections: { "package-a": "a-car-1" },
  });
  assert.deepEqual(firstChoice.selections, { "package-a": "a-car-1" });
  assert.deepEqual(firstChoice.unresolvedPackageIds, ["package-b"]);
  assert.equal(firstChoice.hasFeasibleCompletion, true);

  const resolved = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    selections: {
      "package-a": "a-car-1",
      "package-b": "b-car-3",
    },
  });
  assert.deepEqual(resolved.selections, {
    "package-a": "a-car-1",
    "package-b": "b-car-3",
  });
  assert.deepEqual(resolved.unresolvedPackageIds, []);
  assert.equal(resolved.hasFeasibleCompletion, true);
});

test("rejects an explicit member that conflicts with a normal Record", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: ["car-2"],
    packages: [
      tiePackage("package-a", [
        member("a-car-2", "car-2"),
        member("a-car-1", "car-1"),
      ]),
    ],
    selections: { "package-a": "a-car-2" },
  });

  assert.deepEqual(result.selections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
  assert.deepEqual(result.discardedPackageIds, ["package-a"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("resolves non-conflicting defaults only when remaining packages stay feasible", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: ["car-2"],
    packages: [
      tiePackage("package-a", [
        member("a-default", "car-1"),
        member("a-car-2", "car-2"),
      ], "a-default"),
      tiePackage("package-b", [
        member("b-car-1", "car-1"),
        member("b-car-3", "car-3"),
      ]),
    ],
    selections: {},
  });

  assert.deepEqual(result.selections, { "package-a": "a-default" });
  assert.deepEqual(result.unresolvedPackageIds, ["package-b"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("revalidates stored member selections against membership and availability", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [
        member("current-member", "car-1", { isAvailable: false }),
        member("new-member", "car-2"),
      ], "current-member"),
    ],
    selections: { "package-a": "removed-member" },
  });

  assert.deepEqual(result.selections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
  assert.deepEqual(result.discardedPackageIds, ["package-a"]);
});

test("discards conflicting explicit selections rather than rendering duplicate Cars", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [member("a-choice", "car-1")]),
      tiePackage("package-b", [member("b-choice", "car-1")]),
    ],
    selections: {
      "package-a": "a-choice",
      "package-b": "b-choice",
    },
  });

  assert.deepEqual(result.selections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a", "package-b"]);
  assert.deepEqual(result.discardedPackageIds.sort(), ["package-a", "package-b"]);
  assert.equal(result.hasFeasibleCompletion, false);
});

test("canonical lineup identity ignores assignment order but distinguishes lineups", () => {
  const first: LogicalAssignmentIdentity[] = [
    { kind: "record", recordId: "record-a" },
    { kind: "tie-package", packageId: "package-a" },
  ];
  const reordered = [...first].reverse();
  const different: LogicalAssignmentIdentity[] = [
    { kind: "record", recordId: "record-b" },
    { kind: "tie-package", packageId: "package-a" },
  ];

  assert.equal(
    getCanonicalLineupIdentity(first),
    getCanonicalLineupIdentity(reordered),
  );
  assert.notEqual(
    getCanonicalLineupIdentity(first),
    getCanonicalLineupIdentity(different),
  );
});

test("rejects repeated logical assignments in a lineup identity", () => {
  assert.throws(
    () => getCanonicalLineupIdentity([
      { kind: "tie-package", packageId: "package-a" },
      { kind: "tie-package", packageId: "package-a" },
    ]),
    /must be unique/,
  );
});
