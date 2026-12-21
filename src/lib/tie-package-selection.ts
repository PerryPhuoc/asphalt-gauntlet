import type {
  LogicalAssignmentIdentity,
  TiePackageSelectionInput,
  TiePackageSelectionMember,
} from "./domain";

export interface ResolveTiePackageSelectionsInput {
  normalCarIds: string[];
  packages: TiePackageSelectionInput[];
  selections: Record<string, string>;
}

export interface ResolveTiePackageSelectionsOutput {
  selections: Record<string, string>;
  unresolvedPackageIds: string[];
  discardedPackageIds: string[];
  hasFeasibleCompletion: boolean;
}

function isUsableMember(member: TiePackageSelectionMember): boolean {
  return (
    member.isRecordActive &&
    member.isConfigurationActive &&
    member.isCarActive &&
    member.isAvailable
  );
}

function getMember(
  tiePackage: TiePackageSelectionInput,
  recordId: string,
): TiePackageSelectionMember | undefined {
  return tiePackage.members.find((member) => member.recordId === recordId);
}

function hasDistinctCompletion(
  packages: TiePackageSelectionInput[],
  fixedCarIds: Set<string>,
): boolean {
  const choices = packages.map((tiePackage) => [
    ...new Set(
      tiePackage.members
        .filter((member) => isUsableMember(member) && !fixedCarIds.has(member.carId))
        .map((member) => member.carId),
    ),
  ]);

  if (choices.some((packageChoices) => packageChoices.length === 0)) {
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

  return search(0, new Set(fixedCarIds));
}

/**
 * Resolve only valid visitor selections and compatible database defaults.
 * A conflicting default is left unresolved; this function never selects an
 * alternative member on the visitor's behalf.
 */
export function resolveTiePackageSelections(
  input: ResolveTiePackageSelectionsInput,
): ResolveTiePackageSelectionsOutput {
  const packageById = new Map(input.packages.map((tiePackage) => [
    tiePackage.packageId,
    tiePackage,
  ]));
  const normalCarIds = new Set(input.normalCarIds);
  const validSelections = new Map<string, TiePackageSelectionMember>();
  const discarded = new Set<string>();

  for (const [packageId, recordId] of Object.entries(input.selections)) {
    const tiePackage = packageById.get(packageId);
    const member = tiePackage && getMember(tiePackage, recordId);

    if (!member || !isUsableMember(member) || normalCarIds.has(member.carId)) {
      discarded.add(packageId);
      continue;
    }

    validSelections.set(packageId, member);
  }

  const selectedByCarId = new Map<string, string[]>();
  for (const [packageId, member] of validSelections) {
    const packageIds = selectedByCarId.get(member.carId) ?? [];
    packageIds.push(packageId);
    selectedByCarId.set(member.carId, packageIds);
  }

  for (const packageIds of selectedByCarId.values()) {
    if (packageIds.length < 2) continue;
    for (const packageId of packageIds) {
      validSelections.delete(packageId);
      discarded.add(packageId);
    }
  }

  const fixedCarIds = new Set(normalCarIds);
  for (const member of validSelections.values()) fixedCarIds.add(member.carId);

  const unresolvedPackages = input.packages.filter(
    (tiePackage) => !validSelections.has(tiePackage.packageId),
  );
  const defaultGroups = new Map<string, string[]>();
  const proposedDefaults = new Map<string, TiePackageSelectionMember>();

  for (const tiePackage of unresolvedPackages) {
    if (!tiePackage.defaultRecordId) continue;

    const member = getMember(tiePackage, tiePackage.defaultRecordId);
    if (!member || !isUsableMember(member) || fixedCarIds.has(member.carId)) {
      continue;
    }

    const packageIds = defaultGroups.get(member.carId) ?? [];
    packageIds.push(tiePackage.packageId);
    defaultGroups.set(member.carId, packageIds);
  }

  const conflictingDefaultPackageIds = new Set<string>();
  for (const packageIds of defaultGroups.values()) {
    if (packageIds.length < 2) continue;
    for (const packageId of packageIds) {
      conflictingDefaultPackageIds.add(packageId);
    }
  }

  const remainingForDefaults: TiePackageSelectionInput[] = [];
  for (const tiePackage of unresolvedPackages) {
    if (conflictingDefaultPackageIds.has(tiePackage.packageId)) {
      remainingForDefaults.push(tiePackage);
      continue;
    }

    const defaultMember = tiePackage.defaultRecordId
      ? getMember(tiePackage, tiePackage.defaultRecordId)
      : undefined;
    if (
      defaultMember &&
      isUsableMember(defaultMember) &&
      !fixedCarIds.has(defaultMember.carId)
    ) {
      proposedDefaults.set(tiePackage.packageId, defaultMember);
      fixedCarIds.add(defaultMember.carId);
    } else {
      remainingForDefaults.push(tiePackage);
    }
  }

  const proposedDefaultCarIds = new Set<string>(normalCarIds);
  for (const member of validSelections.values()) {
    proposedDefaultCarIds.add(member.carId);
  }
  for (const member of proposedDefaults.values()) {
    proposedDefaultCarIds.add(member.carId);
  }

  const proposedDefaultsAreFeasible = hasDistinctCompletion(
    remainingForDefaults,
    proposedDefaultCarIds,
  );
  if (!proposedDefaultsAreFeasible) {
    proposedDefaults.clear();
  }

  const resolved = new Map(validSelections);
  if (proposedDefaultsAreFeasible) {
    for (const [packageId, member] of proposedDefaults) {
      resolved.set(packageId, member);
    }
  }

  const resolvedCarIds = new Set(normalCarIds);
  let hasDuplicate = false;
  for (const member of resolved.values()) {
    if (resolvedCarIds.has(member.carId)) {
      hasDuplicate = true;
      continue;
    }
    resolvedCarIds.add(member.carId);
  }

  const finalUnresolved = input.packages.filter(
    (tiePackage) => !resolved.has(tiePackage.packageId),
  );

  return {
    selections: Object.fromEntries(
      [...resolved].map(([packageId, member]) => [packageId, member.recordId]),
    ),
    unresolvedPackageIds: finalUnresolved.map(({ packageId }) => packageId),
    discardedPackageIds: [...discarded],
    hasFeasibleCompletion:
      !hasDuplicate && hasDistinctCompletion(finalUnresolved, resolvedCarIds),
  };
}

export function getCanonicalLineupIdentity(
  assignments: readonly LogicalAssignmentIdentity[],
): string {
  const identities = assignments.map((assignment) => {
    if (assignment.kind === "record") {
      if (!assignment.recordId.trim()) throw new Error("Record identity is required.");
      return `record:${assignment.recordId}`;
    }

    if (!assignment.packageId.trim()) {
      throw new Error("Tie Package identity is required.");
    }
    return `package:${assignment.packageId}`;
  });

  if (new Set(identities).size !== identities.length) {
    throw new Error("Lineup assignment identities must be unique.");
  }

  return JSON.stringify(identities.sort());
}
