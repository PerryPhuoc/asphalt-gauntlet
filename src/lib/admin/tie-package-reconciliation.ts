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
      defaultRecordId: string | null;
      needsDefault: boolean;
    };

export function getTiePackageReconciliationPlan(
  existingPackage: ExistingTiePackageDefault | null,
  eligibleMemberIds: string[],
): TiePackageReconciliationPlan {
  if (eligibleMemberIds.length < 2) {
    return { kind: "delete" };
  }

  const preserveDefault =
    existingPackage?.needsDefault === false &&
    existingPackage.defaultRecordId !== null &&
    eligibleMemberIds.includes(existingPackage.defaultRecordId);

  return {
    kind: "upsert",
    memberRecordIds: eligibleMemberIds,
    defaultRecordId: preserveDefault
      ? existingPackage.defaultRecordId
      : null,
    needsDefault: !preserveDefault,
  };
}

export function deduplicateTiePackageIdentities<
  T extends TiePackageIdentity,
>(identities: T[]): T[] {
  const uniqueIdentities = new Map<string, T>();

  for (const identity of identities) {
    uniqueIdentities.set(
      `${identity.trackId}:${identity.bestTimeMs}`,
      identity,
    );
  }

  return [...uniqueIdentities.values()];
}
