"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  hardDeleteRecord,
  saveConfiguration,
  saveRecord,
  setRecordActive,
  setTiePackageDefault,
} from "./actions";
import ConfigurationEditor, {
  type ConfigurationValues,
} from "./ConfigurationEditor";
import {
  type EvoWeightValue,
  type FixedProgressionValue,
  type NonFixedProgressionValue,
} from "@/lib/admin/domain";
import {
  EMPTY_TIME_SEGMENTS,
  formatTimeMs,
  parseTimeSegments,
  type TimeSegments,
  validateRecordTimes,
} from "@/lib/time";
import styles from "./admin.module.css";
import RecordsBoard from "./RecordsBoard";
import { Popup } from "./MapsSection";
import type { MapItem } from "./MapsSection";
import type { CarItem } from "./AdminDashboard";
import popup from "./cars.module.css";
import RecordPickers from "./RecordPickers";

type CarOption = CarItem;
type MapOption = MapItem;

type RecordItem = {
  id: string;
  trackId: string;
  configurationId: string;
  bestTimeMs: number;
  averageTimeMs: number;
  youtubeUrl: string | null;
  isActive: boolean;
  track: {
    id: string;
    name: string;
    isActive: boolean;
    map: { id: string; name: string; isActive: boolean };
  };
  configuration: {
    id: string;
    carId: string;
    fixedProgression: FixedProgressionValue;
    starLevel: number | null;
    nonFixedProgression: NonFixedProgressionValue;
    evoWeight: EvoWeightValue | null;
    isActive: boolean;
    car: { id: string; brand: string; name: string; isActive: boolean };
  };
};

type TiePackage = {
  id: string;
  trackId: string;
  bestTimeMs: number;
  defaultRecordId: string | null;
  needsDefault: boolean;
  track: { id: string; name: string; map: { name: string } };
  members: {
    recordId: string;
    record: {
      id: string;
      configuration: { car: { brand: string; name: string } };
    };
  }[];
};

type RecordForm = {
  mapId: string;
  trackId: string;
  carId: string;
  configurationId: string;
  bestTime: TimeSegments;
  averageTime: TimeSegments;
  youtubeUrl: string;
};

type Props = {
  cars: CarOption[] | null;
  maps: MapOption[] | null;
  records: RecordItem[];
  tiePackages: TiePackage[];
};

const EMPTY_FORM: RecordForm = {
  mapId: "",
  trackId: "",
  carId: "",
  configurationId: "",
  bestTime: { ...EMPTY_TIME_SEGMENTS },
  averageTime: { ...EMPTY_TIME_SEGMENTS },
  youtubeUrl: "",
};

function toTimeSegments(timeMs: number): TimeSegments {
  const [minutes, remainder] = formatTimeMs(timeMs).split(":");
  const [seconds, milliseconds] = remainder.split(".");
  return { minutes, seconds, milliseconds };
}

export default function AdminRecordsSection({
  cars: carsData,
  maps: mapsData,
  records,
  tiePackages,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const recordDependenciesAvailable =
    carsData !== null && mapsData !== null;
  const cars = carsData ?? [];
  const maps = mapsData ?? [];
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [recordFormOpen, setRecordFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RecordItem | null>(null);
  const [recordForm, setRecordForm] = useState<RecordForm>(EMPTY_FORM);
  const [configurationFormOpen, setConfigurationFormOpen] = useState(false);
  const [selectedDefaults, setSelectedDefaults] = useState<
    Record<string, string>
  >({});
  const [confirm, setConfirm] = useState<{ text: string; action: () => void } | null>(null);

  const selectedMap = maps.find((map) => map.id === recordForm.mapId);
  const selectedCar = cars.find((car) => car.id === recordForm.carId);
  const formCanUseInactiveParents =
    editingRecord !== null && !editingRecord.isActive;
  const availableMaps = formCanUseInactiveParents
    ? maps
    : maps.filter((map) => map.isActive);
  const availableTracks = (selectedMap?.tracks ?? []).filter(
    (track) => formCanUseInactiveParents || track.isActive,
  );
  const availableCars = formCanUseInactiveParents
    ? cars
    : cars.filter((car) => car.isActive);
  const availableConfigurations = (selectedCar?.configurations ?? []).filter(
    (configuration) =>
      formCanUseInactiveParents ||
      (selectedCar?.isActive && configuration.isActive),
  );

  const duplicateRecord = records.find(
    (record) =>
      record.trackId === recordForm.trackId &&
      record.configurationId === recordForm.configurationId &&
      record.id !== editingRecord?.id,
  );

  function startCreateRecord() {
    if (!recordDependenciesAvailable) return;
    setEditingRecord(null);
    setRecordForm({ ...EMPTY_FORM, bestTime: { ...EMPTY_TIME_SEGMENTS }, averageTime: { ...EMPTY_TIME_SEGMENTS } });
    setConfigurationFormOpen(false);
    setRecordFormOpen(true);
    setMessage("");
    setError("");
  }

  function startEditRecord(record: RecordItem) {
    if (!recordDependenciesAvailable) return;
    setEditingRecord(record);
    setRecordForm({
      mapId: record.track.map.id,
      trackId: record.trackId,
      carId: record.configuration.carId,
      configurationId: record.configurationId,
      bestTime: toTimeSegments(record.bestTimeMs),
      averageTime: toTimeSegments(record.averageTimeMs),
      youtubeUrl: record.youtubeUrl ?? "",
    });
    setConfigurationFormOpen(false);
    setRecordFormOpen(true);
    setMessage("");
    setError("");
  }

  function closeRecordForm() {
    if (isPending) return;
    setRecordFormOpen(false);
    setConfigurationFormOpen(false);
    setEditingRecord(null);
    setRecordForm(EMPTY_FORM);
  }

  function handleSaveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!recordDependenciesAvailable) {
      setError(
        "Record creation and editing are unavailable because Cars or Maps & Tracks could not be loaded.",
      );
      return;
    }

    let bestTimeMs: number;
    let averageTimeMs: number;
    try {
      bestTimeMs = parseTimeSegments(recordForm.bestTime);
      averageTimeMs = parseTimeSegments(recordForm.averageTime);
      validateRecordTimes(bestTimeMs, averageTimeMs);
    } catch (validationError) {
      setError(
        validationError instanceof Error
          ? validationError.message
          : "Enter valid Best and Average times.",
      );
      return;
    }

    if (duplicateRecord) {
      setError("A Record already exists for this Track and Configuration. Edit it instead.");
      return;
    }

    startTransition(async () => {
      const result = await saveRecord({
        id: editingRecord?.id ?? null,
        trackId: recordForm.trackId,
        configurationId: recordForm.configurationId,
        bestTimeMs,
        averageTimeMs,
        youtubeUrl: recordForm.youtubeUrl.trim() || null,
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      setRecordFormOpen(false);
      setEditingRecord(null);
      setConfigurationFormOpen(false);
      router.refresh();
    });
  }

  function handleCreateConfiguration(value: ConfigurationValues) {
    setError("");
    setMessage("");
    if (!recordDependenciesAvailable) return;
    startTransition(async () => {
      const result = await saveConfiguration(value);
      if (!result.success || !result.configurationId) {
        setError(result.message || "Unable to create the Configuration.");
        return;
      }

      setRecordForm((current) => ({
        ...current,
        configurationId: result.configurationId ?? "",
      }));
      setConfigurationFormOpen(false);
      setMessage("Configuration created and selected for this Record.");
      router.refresh();
    });
  }

  function runRecordAction(action: () => Promise<{ success: boolean; message: string }>) {
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      router.refresh();
    });
  }
  
  function recordName(record: RecordItem) {
    return `${record.configuration.car.brand} ${record.configuration.car.name} on ${record.track.name}`;
  }

  function handleRecordStatusChange(record: RecordItem) {
    const action = () => runRecordAction(() => setRecordActive(record.id, !record.isActive));
    if (!record.isActive) return action(); // restore needs no confirm
    setConfirm({ text: `Deactivate the Record for ${recordName(record)}?`, action });
  }

  function handleHardDeleteRecord(record: RecordItem) {
    setConfirm({
      text: `Permanently delete the Record for ${recordName(record)}?`,
      action: () => runRecordAction(() => hardDeleteRecord(record.id)),
    });
  }

  function handleSelectDefault(tiePackage: TiePackage) {
    const recordId = selectedDefaults[tiePackage.id];
    if (!recordId) return;

    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await setTiePackageDefault(tiePackage.id, recordId);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setSelectedDefaults((current) => {
        const next = { ...current };
        delete next[tiePackage.id];
        return next;
      });
      setMessage(result.message);
      router.refresh();
    });
  }

  const activeRecordCount = records.filter((record) => record.isActive).length;

  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>DATABASE MANAGEMENT</p>
          <h2>Records</h2>
          <p className={styles.subtitle}>
            Manage Track results and explicitly resolve Tie Package defaults.
          </p>
        </div>
        <button
          className={styles.primaryButton}
          type="button"
          onClick={startCreateRecord}
          disabled={isPending || !recordDependenciesAvailable}
        >
          + Add Record
        </button>
      </div>

      <div className={styles.stats}>
        <div className={styles.statCard}>
          <span>Total Records</span>
          <strong>{records.length}</strong>
        </div>
        <div className={styles.statCard}>
          <span>Active</span>
          <strong>{activeRecordCount}</strong>
        </div>
        <div className={styles.statCard}>
          <span>Need Tie Package Default</span>
          <strong>{tiePackages.length}</strong>
        </div>
      </div>

      {message && <p className={styles.successMessage}>{message}</p>}
      {error && <p className={styles.errorMessage}>{error}</p>}
      {!recordDependenciesAvailable && (
        <p className={styles.errorMessage} role="alert">
          Record creation and editing are unavailable because Cars or Maps
          &amp; Tracks could not be loaded. Existing Records and Tie Package
          defaults remain available.
        </p>
      )}

      {tiePackages.length > 0 && (
        <section className={styles.listPanel}>
          <div className={styles.panelHeading}>
            <div>
              <h3>Tie Package Defaults Require Selection</h3>
              <p className={styles.subtitle}>
                No default is selected automatically.
              </p>
            </div>
          </div>
          {tiePackages.map((tiePackage) => (
            <div className={styles.embeddedForm} key={tiePackage.id}>
              <div className={styles.formGrid}>
                <p>
                  {tiePackage.track.map.name} / {tiePackage.track.name} —{" "}
                  {formatTimeMs(tiePackage.bestTimeMs)}
                </p>
                <label className={styles.field}>
                  <span>Choose the default Record</span>
                  <select
                    value={selectedDefaults[tiePackage.id] ?? ""}
                    onChange={(event) =>
                      setSelectedDefaults((current) => ({
                        ...current,
                        [tiePackage.id]: event.target.value,
                      }))
                    }
                    required
                  >
                    <option value="">Select a member</option>
                    {tiePackage.members.map(({ recordId, record }) => (
                      <option key={recordId} value={recordId}>
                        {record.configuration.car.brand}{" "}
                        {record.configuration.car.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className={styles.formActions}>
                <button
                  className={styles.primaryButton}
                  type="button"
                  onClick={() => handleSelectDefault(tiePackage)}
                  disabled={isPending || !selectedDefaults[tiePackage.id]}
                >
                  Set Default
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {recordFormOpen && (
        <Popup title={editingRecord ? "Edit record" : "New record"} onClose={closeRecordForm}>
          <div className={popup.wide}>
            <form onSubmit={handleSaveRecord} className={styles.carForm}>
              <RecordPickers
                maps={availableMaps}
                tracks={availableTracks}
                cars={availableCars}
                configurations={availableConfigurations}
                form={recordForm}
                setForm={setRecordForm}
                onCarChange={() => setConfigurationFormOpen(false)}
              />

              {selectedCar?.isActive && (
                <button className={styles.textButton} type="button" disabled={isPending}
                  onClick={() => setConfigurationFormOpen((open) => !open)}>
                  {configurationFormOpen ? "Cancel new setup" : "+ Create setup"}
                </button>
              )}

              <label className={styles.field}>
                <span>YouTube link</span>
                <input type="url" value={recordForm.youtubeUrl} placeholder="https://youtu.be/..."
                  onChange={(event) => setRecordForm((current) => ({ ...current, youtubeUrl: event.target.value }))} />
              </label>

              {duplicateRecord && (
                <div className={styles.errorMessage}>
                  A Record already exists for this track and setup.{" "}
                  <button className={styles.textButton} type="button" onClick={() => startEditRecord(duplicateRecord)}>
                    Edit existing Record
                  </button>
                </div>
              )}
              {error && <p className={styles.errorMessage} role="alert">{error}</p>}

              <div className={styles.formActions}>
                <button className={styles.secondaryButton} type="button" onClick={closeRecordForm} disabled={isPending}>
                  Cancel
                </button>
                <button className={styles.primaryButton} type="submit"
                  disabled={isPending || configurationFormOpen || !recordForm.trackId || !recordForm.configurationId || Boolean(duplicateRecord)}>
                  {isPending ? "Saving..." : editingRecord ? "Save Record" : "Create Record"}
                </button>
              </div>
            </form>

            {configurationFormOpen && selectedCar && (
              <div className={styles.embeddedForm}>
                <h4>Create setup</h4>
                <ConfigurationEditor
                  key={selectedCar.id}
                  carId={selectedCar.id}
                  maxStarLevel={selectedCar.maxStarLevel}
                  parts={selectedCar.evoParts.filter((part) => part.isActive)}
                  isPending={isPending}
                  onSave={handleCreateConfiguration}
                  onCancel={() => setConfigurationFormOpen(false)}
                />
              </div>
            )}
          </div>
        </Popup>
      )}

      <RecordsBoard
        cars={cars}
        maps={maps}
        records={records}
        busy={isPending}
        canEdit={recordDependenciesAvailable}
        onEdit={startEditRecord}
        onToggle={handleRecordStatusChange}
        onDelete={handleHardDeleteRecord}
        onAdd={(mapId, trackId) => {
          startCreateRecord();
          setRecordForm((current) => ({ ...current, mapId, trackId }));
        }}
      />

      {confirm && (
        <Popup title="Are you sure?" onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={styles.dangerButton}
              onClick={() => { confirm.action(); setConfirm(null); }}>Confirm</button>
          </div>
        </Popup>
      )}
    </>
  );
}
