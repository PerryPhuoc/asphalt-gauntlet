export type TiePackageIdentity = {
  trackId: string;
  bestTimeMs: number;
};

export type ExistingTiePackageDefault = {
  needsDefault: boolean;
  defaultRecordId: string | null;
};

export type TiePackageReconciliationPlan =
  | { kind: "delete" }
  | {
      kind: "upsert";
      memberRecordIds: string[];
      defaultRecordId: string;
      needsDefault: false;
    }
  | {
      kind: "upsert";
      memberRecordIds: string[];
      defaultRecordId: null;
      needsDefault: true;
    };

export function getTiePackageReconciliationPlan(
  existingPackage: ExistingTiePackageDefault | null,
  eligibleMemberIds: string[],
): TiePackageReconciliationPlan {
  if (eligibleMemberIds.length < 2) {
    return { kind: "delete" };
  }

  if (
    existingPackage?.needsDefault === false &&
    existingPackage.defaultRecordId !== null &&
    eligibleMemberIds.includes(existingPackage.defaultRecordId)
  ) {
    return {
      kind: "upsert",
      memberRecordIds: eligibleMemberIds,
      defaultRecordId: existingPackage.defaultRecordId,
      needsDefault: false,
    };
  }

  return {
    kind: "upsert",
    memberRecordIds: eligibleMemberIds,
    defaultRecordId: null,
    needsDefault: true,
  };
}

export function deduplicateTiePackageIdentities<
  T extends TiePackageIdentity,
>(identities: T[]): T[] {
  const uniqueIdentities = new Map<string, T>();

  for (const identity of identities) {
    uniqueIdentities.set(
      JSON.stringify([identity.trackId, identity.bestTimeMs]),
      identity,
    );
  }

  return [...uniqueIdentities.values()];
}
