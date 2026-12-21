"use client";

import { useState, type FormEvent } from "react";
import {
  EVO_PART_CATEGORIES,
  EVO_WEIGHTS,
  FIXED_PROGRESSIONS,
  NON_FIXED_PROGRESSIONS,
  validateConfigurationEvoAssignments,
  type EvoPartCategoryValue,
  type EvoWeightValue,
  type FixedProgressionValue,
  type NonFixedProgressionValue,
} from "@/lib/admin/domain";
import styles from "./admin.module.css";

export type ConfigurationValues = {
  carId: string;
  fixedProgression: FixedProgressionValue;
  starLevel: number | null;
  nonFixedProgression: NonFixedProgressionValue;
  evoWeight: EvoWeightValue | null;
  evoParts: {
    evoPartId: string;
    slot: EvoPartCategoryValue;
    isKeyPart: boolean;
  }[];
};

type ConfigurationEditorProps = {
  carId: string;
  maxStarLevel: number;
  parts: {
    id: string;
    name: string;
    category: EvoPartCategoryValue;
    isActive: boolean;
  }[];
  initialValue?: Omit<ConfigurationValues, "carId">;
  affectedRecordCount?: number;
  isPending: boolean;
  onSave: (value: ConfigurationValues) => void;
  onCancel: () => void;
};

const EMPTY_VALUE: Omit<ConfigurationValues, "carId"> = {
  fixedProgression: "STOCK",
  starLevel: null,
  nonFixedProgression: "NONE",
  evoWeight: null,
  evoParts: [],
};

export default function ConfigurationEditor({
  carId,
  maxStarLevel,
  parts,
  initialValue,
  affectedRecordCount,
  isPending,
  onSave,
  onCancel,
}: ConfigurationEditorProps) {
  const [value, setValue] = useState({
    ...EMPTY_VALUE,
    ...initialValue,
  });
  const [confirmedImpact, setConfirmedImpact] = useState(false);
  const [error, setError] = useState("");

  function updateProgression(
    fixedProgression: FixedProgressionValue,
    starLevel: number | null,
  ) {
    setValue((current) => {
      const incompatibleEvo = current.nonFixedProgression === "EVO" &&
        fixedProgression !== "GOLD";
      return {
        ...current,
        fixedProgression,
        starLevel,
        nonFixedProgression: incompatibleEvo
          ? "NONE"
          : current.nonFixedProgression,
        evoWeight: incompatibleEvo ? null : current.evoWeight,
        evoParts: incompatibleEvo ? [] : current.evoParts,
      };
    });
  }

  function updateNonFixedProgression(
    nonFixedProgression: NonFixedProgressionValue,
  ) {
    setValue((current) => ({
      ...current,
      nonFixedProgression,
      evoWeight: nonFixedProgression === "EVO" ? current.evoWeight : null,
      evoParts: nonFixedProgression === "EVO" ? current.evoParts : [],
    }));
  }

  function updatePart(
    slot: EvoPartCategoryValue,
    evoPartId: string,
  ) {
    setValue((current) => ({
      ...current,
      evoParts: [
        ...current.evoParts.filter((assignment) => assignment.slot !== slot),
        ...(evoPartId
          ? [{
              evoPartId,
              slot,
              isKeyPart:
                current.evoParts.find((assignment) => assignment.slot === slot)
                  ?.isKeyPart ?? false,
            }]
          : []),
      ],
    }));
  }

  function updateKeyPart(slot: EvoPartCategoryValue, isKeyPart: boolean) {
    setValue((current) => ({
      ...current,
      evoParts: current.evoParts.map((assignment) =>
        assignment.slot === slot ? { ...assignment, isKeyPart } : assignment,
      ),
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if ((affectedRecordCount ?? 0) > 0 && !confirmedImpact) {
      setError("Confirm the affected Record count before saving this edit.");
      return;
    }

    try {
      validateConfigurationEvoAssignments({
        configuration: {
          fixedProgression: value.fixedProgression,
          starLevel: value.starLevel,
          nonFixedProgression: value.nonFixedProgression,
          evoWeight: value.evoWeight,
        },
        configurationCarId: carId,
        assignments: value.evoParts.map((assignment) => ({
          carId,
          category: assignment.slot,
        })),
        maxStarLevel,
      });
    } catch (validationError) {
      setError(
        validationError instanceof Error
          ? validationError.message
          : "Invalid Configuration details.",
      );
      return;
    }

    onSave({ ...value, carId });
  }

  return (
    <form onSubmit={handleSubmit} className={styles.carForm}>
      <div className={styles.formGrid}>
        <label className={styles.field}>
          <span>Fixed Progression</span>
          <select
            value={value.fixedProgression}
            onChange={(event) => {
              const fixedProgression = event.target
                .value as FixedProgressionValue;
              updateProgression(
                fixedProgression,
                fixedProgression === "STAR"
                  ? value.starLevel ?? 1
                  : null,
              );
            }}
          >
            {FIXED_PROGRESSIONS.map((progression) => (
              <option key={progression} value={progression}>
                {progression}
              </option>
            ))}
          </select>
        </label>

        {value.fixedProgression === "STAR" && (
          <label className={styles.field}>
            <span>Star Level</span>
            <select
              value={value.starLevel ?? ""}
              onChange={(event) =>
                updateProgression(
                  "STAR",
                  event.target.value ? Number(event.target.value) : null,
                )
              }
              required
            >
              <option value="">Select Star Level</option>
              {Array.from({ length: maxStarLevel }, (_, index) => index + 1)
                .map((level) => (
                  <option key={level} value={level}>
                    {level} Star{level > 1 ? "s" : ""}
                  </option>
                ))}
            </select>
          </label>
        )}

        <label className={styles.field}>
          <span>Non-Fixed Progression</span>
          <select
            value={value.nonFixedProgression}
            onChange={(event) =>
              updateNonFixedProgression(
                event.target.value as NonFixedProgressionValue,
              )
            }
          >
            {NON_FIXED_PROGRESSIONS.map((progression) => (
              <option key={progression} value={progression}>
                {progression}
              </option>
            ))}
          </select>
        </label>

        {value.nonFixedProgression === "EVO" && (
          <label className={styles.field}>
            <span>Evo Weight</span>
            <select
              value={value.evoWeight ?? ""}
              onChange={(event) =>
                setValue((current) => ({
                  ...current,
                  evoWeight: event.target.value
                    ? (event.target.value as EvoWeightValue)
                    : null,
                }))
              }
              required
            >
              <option value="">Select Evo Weight</option>
              {EVO_WEIGHTS.map((weight) => (
                <option key={weight} value={weight}>
                  {weight}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {value.nonFixedProgression === "EVO" && (
        <div className={styles.carForm}>
          <strong>Evo Part Assignments</strong>
          {EVO_PART_CATEGORIES.map((slot) => {
            const assignment = value.evoParts.find(
              (item) => item.slot === slot,
            );
            return (
              <div className={styles.formGrid} key={slot}>
                <label className={styles.field}>
                  <span>{slot.replaceAll("_", " ")}</span>
                  <select
                    value={assignment?.evoPartId ?? ""}
                    onChange={(event) => updatePart(slot, event.target.value)}
                  >
                    <option value="">No part selected</option>
                    {parts
                      .filter((part) => part.category === slot)
                      .map((part) => (
                        <option
                          key={part.id}
                          value={part.id}
                          disabled={!part.isActive}
                        >
                          {part.name}{part.isActive ? "" : " (Inactive)"}
                        </option>
                      ))}
                  </select>
                </label>
                {assignment && (
                  <label className={styles.field}>
                    <span>Key Part</span>
                    <select
                      value={assignment.isKeyPart ? "yes" : "no"}
                      onChange={(event) =>
                        updateKeyPart(slot, event.target.value === "yes")
                      }
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </label>
                )}
              </div>
            );
          })}
        </div>
      )}

      {affectedRecordCount !== undefined && affectedRecordCount > 0 && (
        <label className={styles.field}>
          <span>
            This edit affects {affectedRecordCount} Record
            {affectedRecordCount === 1 ? "" : "s"}.
          </span>
          <select
            value={confirmedImpact ? "confirmed" : ""}
            onChange={(event) =>
              setConfirmedImpact(event.target.value === "confirmed")
            }
            required
          >
            <option value="">Confirm before saving</option>
            <option value="confirmed">
              I understand these Records will use the updated Configuration
            </option>
          </select>
        </label>
      )}

      {error && <p className={styles.errorMessage}>{error}</p>}

      <div className={styles.formActions}>
        <button
          className={styles.secondaryButton}
          type="button"
          onClick={onCancel}
          disabled={isPending}
        >
          Cancel
        </button>
        <button
          className={styles.primaryButton}
          type="submit"
          disabled={isPending}
        >
          {isPending ? "Saving..." : "Save Configuration"}
        </button>
      </div>
    </form>
  );
}
