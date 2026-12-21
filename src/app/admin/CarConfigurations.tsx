"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  duplicateConfiguration,
  getConfigurationRecordCount,
  hardDeleteConfiguration,
  saveConfiguration,
} from "./actions";
import ConfigurationEditor, {
  type ConfigurationValues,
} from "./ConfigurationEditor";
import type { EvoPartCategoryValue } from "@/lib/admin/domain";
import styles from "./admin.module.css";

type ConfigurationItem = {
  id: string;
  carId: string;
  fixedProgression: ConfigurationValues["fixedProgression"];
  starLevel: number | null;
  nonFixedProgression: ConfigurationValues["nonFixedProgression"];
  evoWeight: ConfigurationValues["evoWeight"];
  isActive: boolean;
  evoAssignments: {
    evoPartId: string;
    slot: EvoPartCategoryValue;
    isKeyPart: boolean;
    part: {
      id: string;
      name: string;
      category: EvoPartCategoryValue;
      imageUrl: string | null;
      isActive: boolean;
    };
  }[];
  _count: { records: number };
};

type Props = {
  carId: string;
  carName: string;
  carIsActive: boolean;
  maxStarLevel: number;
  configurations: ConfigurationItem[];
  parts: {
    id: string;
    name: string;
    category: EvoPartCategoryValue;
    isActive: boolean;
  }[];
};

export default function CarConfigurations({
  carId,
  carName,
  carIsActive,
  maxStarLevel,
  configurations,
  parts,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editingConfiguration, setEditingConfiguration] =
    useState<ConfigurationItem | null>(null);
  const [affectedRecordCount, setAffectedRecordCount] = useState<number>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function openEditor(configuration: ConfigurationItem) {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await getConfigurationRecordCount(configuration.id);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setAffectedRecordCount(result.recordCount);
      setEditingConfiguration(configuration);
    });
  }

  function cancelEdit() {
    if (isPending) return;
    setEditingConfiguration(null);
    setAffectedRecordCount(undefined);
  }

  function handleSave(value: ConfigurationValues) {
    if (!editingConfiguration || affectedRecordCount === undefined) return;

    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await saveConfiguration({
        ...value,
        id: editingConfiguration.id,
        confirmAffectedRecords: affectedRecordCount > 0,
        expectedRecordCount: affectedRecordCount,
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setEditingConfiguration(null);
      setAffectedRecordCount(undefined);
      setMessage(result.message);
      router.refresh();
    });
  }

  function handleDuplicate(configuration: ConfigurationItem) {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await duplicateConfiguration(configuration.id);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      router.refresh();
    });
  }

  function handleDelete(configuration: ConfigurationItem) {
    if (
      !window.confirm(
        `Permanently delete this Configuration for ${carName}? It cannot be restored.`,
      )
    ) {
      return;
    }

    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await hardDeleteConfiguration(configuration.id);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      router.refresh();
    });
  }

  return (
    <section className={styles.formPanel}>
      <div className={styles.formHeading}>
        <div>
          <p className={styles.eyebrow}>CONFIGURATIONS</p>
          <h3>{carName}</h3>
          <p className={styles.subtitle}>
            Configuration creation is available in the Records workflow.
          </p>
        </div>
      </div>

      {message && <p className={styles.successMessage}>{message}</p>}
      {error && <p className={styles.errorMessage}>{error}</p>}

      {editingConfiguration && affectedRecordCount !== undefined && (
        <div className={styles.embeddedForm}>
          <h4>Edit Configuration</h4>
          <ConfigurationEditor
            key={editingConfiguration.id}
            carId={carId}
            maxStarLevel={maxStarLevel}
            parts={parts}
            initialValue={{
              fixedProgression: editingConfiguration.fixedProgression,
              starLevel: editingConfiguration.starLevel,
              nonFixedProgression: editingConfiguration.nonFixedProgression,
              evoWeight: editingConfiguration.evoWeight,
              evoParts: editingConfiguration.evoAssignments.map(
                ({ evoPartId, slot, isKeyPart }) => ({
                  evoPartId,
                  slot,
                  isKeyPart,
                }),
              ),
            }}
            affectedRecordCount={affectedRecordCount}
            isPending={isPending}
            onSave={handleSave}
            onCancel={cancelEdit}
          />
        </div>
      )}

      {configurations.length === 0 ? (
        <p className={styles.emptyState}>This Car has no Configurations.</p>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Progression</th>
                <th>Evo Parts</th>
                <th>Records</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {configurations.map((configuration) => {
                const canDelete =
                  !configuration.isActive &&
                  configuration._count.records === 0 &&
                  configuration.evoAssignments.length === 0;
                return (
                  <tr key={configuration.id}>
                    <td>
                      {configuration.fixedProgression}
                      {configuration.starLevel
                        ? ` ${configuration.starLevel}★`
                        : ""}
                      {" + "}
                      {configuration.nonFixedProgression}
                      {configuration.evoWeight
                        ? ` ${configuration.evoWeight}`
                        : ""}
                    </td>
                    <td>
                      {configuration.evoAssignments.length === 0
                        ? "—"
                        : configuration.evoAssignments
                            .map(({ part, isKeyPart }) =>
                              `${part.name}${isKeyPart ? " (Key)" : ""}`,
                            )
                            .join(", ")}
                    </td>
                    <td>{configuration._count.records}</td>
                    <td>
                      <span
                        className={
                          configuration.isActive
                            ? styles.activeStatus
                            : styles.inactiveStatus
                        }
                      >
                        {configuration.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className={styles.rowActions}>
                        <button
                          className={styles.textButton}
                          type="button"
                          onClick={() => openEditor(configuration)}
                          disabled={isPending || editingConfiguration !== null}
                        >
                          Edit
                        </button>
                        <button
                          className={styles.textButton}
                          type="button"
                          onClick={() => handleDuplicate(configuration)}
                          disabled={
                            isPending || !carIsActive || !configuration.isActive
                          }
                        >
                          Duplicate
                        </button>
                        {canDelete && (
                          <button
                            className={styles.dangerButton}
                            type="button"
                            onClick={() => handleDelete(configuration)}
                            disabled={isPending}
                          >
                            Delete permanently
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
