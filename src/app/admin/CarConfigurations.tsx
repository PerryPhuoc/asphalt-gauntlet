"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  duplicateConfiguration,
  getConfigurationRecordCount,
  hardDeleteConfiguration,
  saveConfiguration,
} from "./actions";
import ConfigurationEditor, { type ConfigurationValues } from "./ConfigurationEditor";
import { EVO_PART_CATEGORIES, type EvoPartCategoryValue } from "@/lib/admin/domain";
import styles from "./admin.module.css";
import ui from "./configs.module.css";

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
    part: { id: string; name: string; category: EvoPartCategoryValue; imageUrl: string | null; isActive: boolean };
  }[];
  _count: { records: number };
};

type Props = {
  carId: string;
  carName: string;
  carIsActive: boolean;
  maxStarLevel: number;
  configurations: ConfigurationItem[];
  parts: { id: string; name: string; category: EvoPartCategoryValue; isActive: boolean }[];
};

export default function CarConfigurations({
  carId, carName, carIsActive, maxStarLevel, configurations, parts,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState<ConfigurationItem | null>(null);
  const [recordCount, setRecordCount] = useState<number>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function run(action: () => Promise<{ success: boolean; message: string }>, after?: () => void) {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await action();
      if (!result.success) { setError(result.message); return; }
      setMessage(result.message);
      after?.();
      router.refresh();
    });
  }

  function openEditor(configuration: ConfigurationItem) {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await getConfigurationRecordCount(configuration.id);
      if (!result.success) { setError(result.message); return; }
      setRecordCount(result.recordCount);
      setEditing(configuration);
    });
  }

  function closeEditor() {
    setEditing(null);
    setRecordCount(undefined);
  }

  function handleSave(value: ConfigurationValues) {
    if (!editing || recordCount === undefined) return;
    run(
      () => saveConfiguration({
        ...value,
        id: editing.id,
        confirmAffectedRecords: recordCount > 0,
        expectedRecordCount: recordCount,
      }),
      closeEditor,
    );
  }

  function handleDelete(configuration: ConfigurationItem) {
    if (!window.confirm(`Permanently delete this Configuration for ${carName}? It cannot be restored.`)) return;
    run(() => hardDeleteConfiguration(configuration.id));
  }

  return (
    <section>
      <h3 className={ui.title}>{carName}</h3>
      {message && <p className={styles.successMessage}>{message}</p>}
      {error && <p className={styles.errorMessage}>{error}</p>}

      {editing && recordCount !== undefined ? (
        <ConfigurationEditor
          key={editing.id}
          carId={carId}
          maxStarLevel={maxStarLevel}
          parts={parts}
          initialValue={{
            fixedProgression: editing.fixedProgression,
            starLevel: editing.starLevel,
            nonFixedProgression: editing.nonFixedProgression,
            evoWeight: editing.evoWeight,
            evoParts: editing.evoAssignments.map(({ evoPartId, slot, isKeyPart }) => ({ evoPartId, slot, isKeyPart })),
          }}
          affectedRecordCount={recordCount}
          isPending={isPending}
          onSave={handleSave}
          onCancel={closeEditor}
        />
      ) : configurations.length === 0 ? (
        <p className={ui.empty}>No configurations yet. Create one from the Records tab.</p>
      ) : (
        <div className={ui.grid}>
          {configurations.map((config) => {
            const canDelete = !config.isActive && config._count.records === 0 && config.evoAssignments.length === 0;
            return (
              <article key={config.id} className={ui.card} data-off={!config.isActive}>
                <header>
                  <b className={ui.badge} data-tier={config.fixedProgression}>
                    {config.fixedProgression === "STAR" ? `${config.starLevel ?? 1}★` : config.fixedProgression}
                  </b>
                  {config.nonFixedProgression === "OC" && <b className={ui.oc}>OC</b>}
                  {config.nonFixedProgression === "EVO" && (
                    <b className={ui.evo} data-weight={config.evoWeight}>EVO · {config.evoWeight}</b>
                  )}
                  <span title="Records using this setup">⏱ {config._count.records}</span>
                </header>

                {config.nonFixedProgression === "EVO" && (
                  <div className={ui.slots}>
                    {EVO_PART_CATEGORIES.map((slot) => {
                      const item = config.evoAssignments.find((a) => a.slot === slot);
                      const label = item ? item.part.name : `${slot.replaceAll("_", " ")}: empty`;
                      return (
                        <div key={slot} title={label} aria-label={label} data-key={item?.isKeyPart ?? false}>
                          {item?.part.imageUrl
                            ? <img src={item.part.imageUrl} alt="" />
                            : <span>{item ? item.part.name.slice(0, 2).toUpperCase() : "–"}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}

                <footer>
                  <button type="button" className={styles.textButton} disabled={isPending}
                    onClick={() => openEditor(config)}>Edit</button>
                  <button type="button" className={styles.textButton}
                    disabled={isPending || !carIsActive || !config.isActive}
                    onClick={() => run(() => duplicateConfiguration(config.id))}>Duplicate</button>
                  {canDelete && (
                    <button type="button" className={styles.dangerButton} disabled={isPending}
                      onClick={() => handleDelete(config)}>Delete</button>
                  )}
                  {!config.isActive && <em>Inactive</em>}
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
