import assert from "node:assert/strict";
import test from "node:test";

import type {
  LogicalAssignmentIdentity,
  TiePackageSelectionInput,
} from "./domain";
import {
  getCanonicalLineupIdentity,
  getTiePackageSelectionKey,
  resolveTiePackageSelections,
} from "./tie-package-selection";
import {
  deduplicateTiePackageIdentities,
  getTiePackageReconciliationPlan,
} from "./admin/tie-package-reconciliation";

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
    visitorSelections: {},
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("does not replace an unavailable visitor choice with the database default", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [
        member("record-default", "car-1"),
        member("record-choice", "car-2", { isAvailable: false }),
      ], "record-default"),
    ],
    visitorSelections: { "package-a": "record-choice" },
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
  assert.deepEqual(result.discardedPackageIds, ["package-a"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("suppresses the database default after an invalid visitor choice is discarded", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [
        member("record-default", "car-1"),
        member("record-alternative", "car-2"),
      ], "record-default"),
    ],
    visitorSelections: {},
    defaultSuppressedPackageIds: ["package-a"],
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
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
    visitorSelections: {},
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, {});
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
    visitorSelections: {},
  });
  assert.deepEqual(initial.visitorSelections, {});
  assert.deepEqual(initial.resolvedSelections, {});

  const firstChoice = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    visitorSelections: { "package-a": "a-car-1" },
  });
  assert.deepEqual(firstChoice.visitorSelections, { "package-a": "a-car-1" });
  assert.deepEqual(firstChoice.resolvedSelections, { "package-a": "a-car-1" });
  assert.deepEqual(firstChoice.unresolvedPackageIds, ["package-b"]);
  assert.equal(firstChoice.hasFeasibleCompletion, true);

  const resolved = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    visitorSelections: {
      "package-a": "a-car-1",
      "package-b": "b-car-3",
    },
  });
  assert.deepEqual(resolved.visitorSelections, {
    "package-a": "a-car-1",
    "package-b": "b-car-3",
  });
  assert.deepEqual(resolved.resolvedSelections, {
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
    visitorSelections: { "package-a": "a-car-2" },
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, {});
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
    visitorSelections: {},
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, { "package-a": "a-default" });
  assert.deepEqual(result.unresolvedPackageIds, ["package-b"]);
  assert.equal(result.hasFeasibleCompletion, true);
});

test("re-evaluates changed database defaults when the visitor made no choice", () => {
  const packages = (defaultRecordId: string): TiePackageSelectionInput[] => [
    tiePackage("package-a", [
      member("record-one", "car-1"),
      member("record-two", "car-2"),
    ], defaultRecordId),
  ];

  const first = resolveTiePackageSelections({
    normalCarIds: [],
    packages: packages("record-one"),
    visitorSelections: {},
  });
  const changed = resolveTiePackageSelections({
    normalCarIds: [],
    packages: packages("record-two"),
    visitorSelections: {},
  });

  assert.deepEqual(first.visitorSelections, {});
  assert.deepEqual(first.resolvedSelections, { "package-a": "record-one" });
  assert.deepEqual(changed.visitorSelections, {});
  assert.deepEqual(changed.resolvedSelections, { "package-a": "record-two" });
});

test("explicit visitor choices remain independent of database default changes", () => {
  const packages = (defaultRecordId: string): TiePackageSelectionInput[] => [
    tiePackage("package-a", [
      member("record-one", "car-1"),
      member("record-two", "car-2"),
    ], defaultRecordId),
  ];
  const visitorSelections = { "package-a": "record-one" };

  const first = resolveTiePackageSelections({
    normalCarIds: [],
    packages: packages("record-two"),
    visitorSelections,
  });
  const changed = resolveTiePackageSelections({
    normalCarIds: [],
    packages: packages("record-one"),
    visitorSelections,
  });

  assert.deepEqual(first.visitorSelections, visitorSelections);
  assert.deepEqual(first.resolvedSelections, visitorSelections);
  assert.deepEqual(changed.visitorSelections, visitorSelections);
  assert.deepEqual(changed.resolvedSelections, visitorSelections);
});

test("keeps an explicit choice but marks every package unresolved when it blocks completion", () => {
  const packages = [
    tiePackage("package-a", [
      member("a-car-1", "car-1"),
      member("a-car-2", "car-2"),
    ]),
    tiePackage("package-b", [
      member("b-car-1", "car-1"),
      member("b-car-3", "car-3"),
    ]),
    tiePackage("package-c", [member("c-car-3", "car-3")]),
  ];
  const visitorSelections = { "package-b": "b-car-3" };

  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    visitorSelections,
  });

  assert.deepEqual(result.visitorSelections, visitorSelections);
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, [
    "package-a",
    "package-b",
    "package-c",
  ]);
  assert.deepEqual(result.discardedPackageIds, []);
  assert.equal(result.hasFeasibleCompletion, false);
});

test("does not arbitrarily discard valid visitor choices when completion is impossible", () => {
  const packages = [
    tiePackage("package-a", [
      member("a-car-1", "car-1"),
      member("a-car-2", "car-2"),
    ]),
    tiePackage("package-b", [
      member("b-car-1", "car-1"),
      member("b-car-3", "car-3"),
    ]),
    tiePackage("package-c", [member("c-car-3", "car-3")]),
  ];
  const visitorSelections = {
    "package-a": "a-car-2",
    "package-b": "b-car-3",
  };

  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages,
    visitorSelections,
  });

  assert.deepEqual(result.visitorSelections, visitorSelections);
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, [
    "package-a",
    "package-b",
    "package-c",
  ]);
  assert.deepEqual(result.discardedPackageIds, []);
  assert.equal(result.hasFeasibleCompletion, false);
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
    visitorSelections: { "package-a": "removed-member" },
  });

  assert.deepEqual(result.visitorSelections, {});
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a"]);
  assert.deepEqual(result.discardedPackageIds, ["package-a"]);
});

test("preserves conflicting explicit selections but does not resolve duplicate Cars", () => {
  const result = resolveTiePackageSelections({
    normalCarIds: [],
    packages: [
      tiePackage("package-a", [member("a-choice", "car-1")]),
      tiePackage("package-b", [member("b-choice", "car-1")]),
    ],
    visitorSelections: {
      "package-a": "a-choice",
      "package-b": "b-choice",
    },
  });

  assert.deepEqual(result.visitorSelections, {
    "package-a": "a-choice",
    "package-b": "b-choice",
  });
  assert.deepEqual(result.resolvedSelections, {});
  assert.deepEqual(result.unresolvedPackageIds, ["package-a", "package-b"]);
  assert.deepEqual(result.discardedPackageIds, []);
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

test("keeps visitor selection keys independent per canonical lineup", () => {
  const firstLineup = getCanonicalLineupIdentity([
    { kind: "record", recordId: "record-a" },
    { kind: "tie-package", packageId: "package-a" },
  ]);
  const reorderedLineup = getCanonicalLineupIdentity([
    { kind: "tie-package", packageId: "package-a" },
    { kind: "record", recordId: "record-a" },
  ]);
  const otherLineup = getCanonicalLineupIdentity([
    { kind: "record", recordId: "record-b" },
    { kind: "tie-package", packageId: "package-a" },
  ]);

  assert.equal(
    getTiePackageSelectionKey(firstLineup, "package-a"),
    getTiePackageSelectionKey(reorderedLineup, "package-a"),
  );
  assert.notEqual(
    getTiePackageSelectionKey(firstLineup, "package-a"),
    getTiePackageSelectionKey(otherLineup, "package-a"),
  );
});

test("preserves only a valid default that is not already marked unresolved", () => {
  const plan = getTiePackageReconciliationPlan(
    { needsDefault: false, defaultRecordId: "member-1" },
    ["member-1", "member-2"],
  );

  assert.deepEqual(plan, {
    kind: "upsert",
    memberRecordIds: ["member-1", "member-2"],
    defaultRecordId: "member-1",
    needsDefault: false,
  });
});

test("clears a default that is no longer an eligible member", () => {
  const plan = getTiePackageReconciliationPlan(
    { needsDefault: false, defaultRecordId: "inactive-member" },
    ["member-1", "member-2"],
  );

  assert.deepEqual(plan, {
    kind: "upsert",
    memberRecordIds: ["member-1", "member-2"],
    defaultRecordId: null,
    needsDefault: true,
  });
});

test("corrects a non-null default when needsDefault is already true", () => {
  const plan = getTiePackageReconciliationPlan(
    { needsDefault: true, defaultRecordId: "member-1" },
    ["member-1", "member-2"],
  );

  assert.deepEqual(plan, {
    kind: "upsert",
    memberRecordIds: ["member-1", "member-2"],
    defaultRecordId: null,
    needsDefault: true,
  });
});

test("does not automatically choose a default when none is valid", () => {
  const plan = getTiePackageReconciliationPlan(
    { needsDefault: false, defaultRecordId: null },
    ["eligible-member-1", "eligible-member-2"],
  );

  assert.deepEqual(plan, {
    kind: "upsert",
    memberRecordIds: ["eligible-member-1", "eligible-member-2"],
    defaultRecordId: null,
    needsDefault: true,
  });
});

test("plans package dissolution with fewer than two eligible members", () => {
  assert.deepEqual(
    getTiePackageReconciliationPlan(
      { needsDefault: false, defaultRecordId: "member-1" },
      ["member-1"],
    ),
    { kind: "delete" },
  );
  assert.deepEqual(
    getTiePackageReconciliationPlan(null, []),
    { kind: "delete" },
  );
});

test("deduplicates affected Track and BestTime identities", () => {
  const identities = [
    { trackId: "track-1", bestTimeMs: 1000, source: "record-a" },
    { trackId: "track-1", bestTimeMs: 1000, source: "record-b" },
    { trackId: "track-1", bestTimeMs: 1001, source: "record-c" },
    { trackId: "track-2", bestTimeMs: 1000, source: "record-d" },
  ];

  assert.deepEqual(deduplicateTiePackageIdentities(identities), [
    { trackId: "track-1", bestTimeMs: 1000, source: "record-b" },
    { trackId: "track-1", bestTimeMs: 1001, source: "record-c" },
    { trackId: "track-2", bestTimeMs: 1000, source: "record-d" },
  ]);
});
