"use client";

import { useMemo, useState, useTransition, type FormEvent, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  logoutAdmin,
  saveCar,
  setCarActive,
  hardDeleteCar,
  getEvoPartsForCar,
  saveEvoPart,
  setEvoPartActive,
  hardDeleteEvoPart,
  saveMap,
  setMapActive,
  hardDeleteMap,
  saveTrack,
  setTrackActive,
  hardDeleteTrack,
} from "./actions";
import CarConfigurations from "./CarConfigurations";
import AdminRecordsSection from "./AdminRecordsSection";
import {
  EVO_PART_CATEGORIES,
  type EvoPartCategoryValue,
  type EvoWeightValue,
  type FixedProgressionValue,
  type NonFixedProgressionValue,
} from "@/lib/admin/domain";
import type { EvoPartListItem } from "@/lib/admin/evo-part-service";
import styles from "./admin.module.css";

type ConfigurationItem = {
  id: string;
  carId: string;
  fixedProgression: FixedProgressionValue;
  starLevel: number | null;
  nonFixedProgression: NonFixedProgressionValue;
  evoWeight: EvoWeightValue | null;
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

type CarItem = {
  id: string;
  brand: string;
  name: string;
  class: string;
  imageUrl: string | null;
  maxStarLevel: number;
  isActive: boolean;
  configurations: ConfigurationItem[];
  evoParts: {
    id: string;
    carId: string;
    category: EvoPartCategoryValue;
    name: string;
    imageUrl: string | null;
    isActive: boolean;
    _count: { configurationAssignments: number };
  }[];
  _count: { configurations: number; evoParts: number };
};

  type TrackItem = {
    id: string;
    mapId: string;
    name: string;
    imageUrl: string | null;
    isActive: boolean;
  };

type MapItem = {
    id: string;
    name: string;
    logoUrl: string | null;
    imageUrl: string | null;
    isActive: boolean;
    tracks: TrackItem[];
  };

type AdminRecordItem = {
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

type UnresolvedTiePackage = {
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

type CarForm = {
    brand: string;
    name: string;
    carClass: string;
    imageUrl: string;
    maxStarLevel: number;
  };

type EvoPartForm = {
  category: EvoPartCategoryValue;
  name: string;
  imageUrl: string;
};

const EMPTY_EVO_PART_FORM: EvoPartForm = {
  category: EVO_PART_CATEGORIES[0],
  name: "",
  imageUrl: "",
};

  type TrackForm = {
    mapId: string;
    name: string;
    imageUrl: string;
  };

const EMPTY_CAR_FORM: CarForm = {
    brand: "",
    name: "",
    carClass: "",
    imageUrl: "",
    maxStarLevel: 6,
  };

  type MapForm = {
    name: string;
    logoUrl: string;
    imageUrl: string;
  };
  
  const EMPTY_MAP_FORM: MapForm = {
    name: "",
    logoUrl: "",
    imageUrl: "",
  };

  const EMPTY_TRACK_FORM: TrackForm = {
    mapId: "",
    name: "",
    imageUrl: "",
  };

type LoadFailureReason = "schema" | "database";
type LoadResult<T> =
  | { status: "available"; data: T }
  | { status: "unavailable"; reason: LoadFailureReason };

type RecordsData = {
  records: AdminRecordItem[];
  tiePackages: UnresolvedTiePackage[];
};

type Props = {
  cars: LoadResult<CarItem[]>;
  maps: LoadResult<MapItem[]>;
  records: LoadResult<RecordsData>;
};

type Section = "cars" | "maps" | "records";

const EMPTY_CARS: CarItem[] = [];
const EMPTY_MAPS: MapItem[] = [];
const EMPTY_RECORDS: AdminRecordItem[] = [];
const EMPTY_TIE_PACKAGES: UnresolvedTiePackage[] = [];


function SectionUnavailable({
  section,
  reason,
}: {
  section: string;
  reason: LoadFailureReason;
}) {
  return (
    <section className={styles.listPanel} role="alert">
      <div className={styles.panelHeading}>
        <h3>{section} unavailable</h3>
      </div>
      <p className={styles.errorMessage}>
        {reason === "schema"
          ? "The database schema is not compatible with this version of the application."
          : "The database is currently unavailable."}{" "}
        This section&apos;s data could not be loaded, and no placeholder data is
        being shown.
      </p>
    </section>
  );
}

function getConfigurationLabel(configuration: ConfigurationItem): string {
  return `${configuration.fixedProgression}${
    configuration.starLevel ? ` ${configuration.starLevel}★` : ""
  } + ${configuration.nonFixedProgression}${
    configuration.evoWeight ? ` ${configuration.evoWeight}` : ""
  }`;
}

export default function AdminDashboard({
  cars: carsLoad,
  maps: mapsLoad,
  records: recordsLoad,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const cars =
    carsLoad.status === "available" ? carsLoad.data : EMPTY_CARS;
  const maps =
    mapsLoad.status === "available" ? mapsLoad.data : EMPTY_MAPS;
  const records =
    recordsLoad.status === "available"
      ? recordsLoad.data.records
      : EMPTY_RECORDS;
  const tiePackages =
    recordsLoad.status === "available"
      ? recordsLoad.data.tiePackages
      : EMPTY_TIE_PACKAGES;

  const [section, setSection] = useState<Section>("cars");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploadingImage, setUploadingImage] = useState<string | null>(null);

  // Car state
  const [carSearch, setCarSearch] = useState("");
  const [carStatusFilter, setCarStatusFilter] = useState("all");
  const [carClassFilter, setCarClassFilter] = useState("all");
  const [carFormOpen, setCarFormOpen] = useState(false);
  const [editingCar, setEditingCar] = useState<CarItem | null>(null);
  const [carForm, setCarForm] = useState<CarForm>(EMPTY_CAR_FORM);
  const [selectedConfigurationCarId, setSelectedConfigurationCarId] =
    useState("");
  const [selectedEvoCarId, setSelectedEvoCarId] = useState("");
  const [evoParts, setEvoParts] = useState<EvoPartListItem[]>([]);
  const [evoPartsLoading, setEvoPartsLoading] = useState(false);
  const [evoPartFormOpen, setEvoPartFormOpen] = useState(false);
  const [editingEvoPart, setEditingEvoPart] =
    useState<EvoPartListItem | null>(null);
  const [evoPartForm, setEvoPartForm] =
    useState<EvoPartForm>(EMPTY_EVO_PART_FORM);

  // Map state
  const [mapSearch, setMapSearch] = useState("");
  const [mapStatusFilter, setMapStatusFilter] = useState("all");
  const [selectedMapId, setSelectedMapId] = useState(maps[0]?.id ?? "");
  const [mapFormOpen, setMapFormOpen] = useState(false);
  const [editingMap, setEditingMap] = useState<MapItem | null>(null);
  const [mapForm, setMapForm] = useState<MapForm>(EMPTY_MAP_FORM);

  // Track state
  const [trackSearch, setTrackSearch] = useState("");
  const [trackStatusFilter, setTrackStatusFilter] = useState("all");
  const [trackFormOpen, setTrackFormOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<TrackItem | null>(null);
  const [trackForm, setTrackForm] = useState<TrackForm>(EMPTY_TRACK_FORM);

  const selectedMap =
    maps.find((map) => map.id === selectedMapId) ?? maps[0] ?? null;
  const selectedEvoCar =
    cars.find((car) => car.id === selectedEvoCarId) ?? null;

  const filteredCars = useMemo(() => {
    const normalizedSearch = carSearch.trim().toLowerCase();

    return cars.filter((car) => {
        const matchesSearch =
        `${car.brand} ${car.name}`
            .toLowerCase()
            .includes(normalizedSearch);

        const matchesStatus =
            carStatusFilter === "all" ||
            (carStatusFilter === "active" && car.isActive) ||
            (carStatusFilter === "inactive" && !car.isActive);
            
        const matchesClass = carClassFilter === "all" || car.class === carClassFilter;

        return matchesSearch && matchesStatus && matchesClass;
    });
}, [cars, carSearch, carStatusFilter, carClassFilter]);

  const filteredMaps = useMemo(() => {
    const normalizedSearch = mapSearch.trim().toLowerCase();

    return maps.filter((map) => {
      const matchesSearch = map.name
        .toLowerCase()
        .includes(normalizedSearch);

      const matchesStatus =
        mapStatusFilter === "all" ||
        (mapStatusFilter === "active" && map.isActive) ||
        (mapStatusFilter === "inactive" && !map.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [maps, mapSearch, mapStatusFilter]);

  const filteredTracks = useMemo(() => {
    if (!selectedMap) return [];

    const normalizedSearch = trackSearch.trim().toLowerCase();

    return selectedMap.tracks.filter((track) => {
      const searchableName = track.name.toLowerCase();

      const matchesSearch = searchableName.includes(normalizedSearch);

      const matchesStatus =
        trackStatusFilter === "all" ||
        (trackStatusFilter === "active" && track.isActive) ||
        (trackStatusFilter === "inactive" && !track.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [selectedMap, trackSearch, trackStatusFilter]);

  async function uploadImage(
    event: ChangeEvent<HTMLInputElement>,
    folder: string,
    uploadKey: string,
    onUploaded: (url: string) => void,
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];
  
    input.value = "";
  
    if (!file) return;
  
    setError("");
    setMessage("");
  
    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError("Image must be between 1 byte and 5 MB.");
      return;
    }
  
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
    ];
  
    if (!allowedTypes.includes(file.type)) {
      setError("Only JPEG, PNG, WebP, and AVIF images are supported.");
      return;
    }
  
    setUploadingImage(uploadKey);
  
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);
  
      const response = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
  
      const result = await response.json();
  
      if (!response.ok || typeof result.url !== "string") {
        throw new Error(result.error || "Image upload failed.");
      }
  
      onUploaded(result.url);
      setMessage("Image uploaded successfully.");
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Unable to upload image.",
      );
    } finally {
      setUploadingImage(null);
    }
  }

  // Car handlers
  function openCreateCarForm() {
    setEditingCar(null);
    setCarForm(EMPTY_CAR_FORM);
    setMessage("");
    setError("");
    setCarFormOpen(true);
  }

  function openEditCarForm(car: CarItem) {
    setEditingCar(car);
    setCarForm({
      brand: car.brand,
      name: car.name,
      carClass: car.class ?? "",
      imageUrl: car.imageUrl ?? "",
      maxStarLevel: car.maxStarLevel,
    });
    setMessage("");
    setError("");
    setCarFormOpen(true);
  }

  function closeCarForm() {
    if (isPending) return;

    setCarFormOpen(false);
    setEditingCar(null);
    setCarForm(EMPTY_CAR_FORM);
  }

  function updateCarForm<K extends keyof CarForm>(
    key: K,
    value: CarForm[K],
  ) {
    setCarForm((current) => ({ ...current, [key]: value }));
  }

  function handleSaveCar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    startTransition(async () => {
      const result = await saveCar({        
        id: editingCar?.id ?? null,
        ...carForm,
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      setCarFormOpen(false);
      setEditingCar(null);
      setCarForm(EMPTY_CAR_FORM);
      router.refresh();
    });
  }

  function handleCarStatusChange(car: CarItem) {
    const nextStatus = !car.isActive;

    const confirmed = window.confirm(
      nextStatus
        ? `Restore "${car.name}"?`
        : `Deactivate "${car.name}"? This car will no longer be available for normal recommendations.`,
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    startTransition(async () => {
      const result = await setCarActive(car.id, nextStatus);

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      router.refresh();
    });
  }

  function handleHardDeleteCar(car: CarItem) {
    if (
      !window.confirm(
        `Permanently delete "${car.brand} ${car.name}"? This cannot be undone.`,
      )
    ) {
      return;
    }

    setMessage("");
    setError("");
    startTransition(async () => {
      const result = await hardDeleteCar(car.id);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      router.refresh();
    });
  }

  async function refreshEvoParts(carId: string) {
    setEvoPartsLoading(true);
    try {
      const result = await getEvoPartsForCar(carId);
      if (!result.success) {
        setError(result.message);
        return;
      }

      setEvoParts(result.parts);
    } catch {
      setError("Unable to load Evo Parts for this Car. Please try again.");
    } finally {
      setEvoPartsLoading(false);
    }
  }

  async function openEvoPartManager(car: CarItem) {
    setSelectedEvoCarId(car.id);
    setEvoParts([]);
    setEvoPartFormOpen(false);
    setEditingEvoPart(null);
    setEvoPartForm(EMPTY_EVO_PART_FORM);
    setMessage("");
    setError("");
    await refreshEvoParts(car.id);
  }

  function openCreateEvoPartForm() {
    setEditingEvoPart(null);
    setEvoPartForm(EMPTY_EVO_PART_FORM);
    setError("");
    setEvoPartFormOpen(true);
  }

  function openEditEvoPartForm(part: EvoPartListItem) {
    setEditingEvoPart(part);
    setEvoPartForm({
      category: part.category,
      name: part.name,
      imageUrl: part.imageUrl ?? "",
    });
    setError("");
    setEvoPartFormOpen(true);
  }

  function handleSaveEvoPart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEvoCar) return;

    setMessage("");
    setError("");
    startTransition(async () => {
      const result = await saveEvoPart({
        id: editingEvoPart?.id ?? null,
        carId: selectedEvoCar.id,
        ...evoPartForm,
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      setEvoPartFormOpen(false);
      setEditingEvoPart(null);
      setEvoPartForm(EMPTY_EVO_PART_FORM);
      await refreshEvoParts(selectedEvoCar.id);
      router.refresh();
    });
  }

  function handleEvoPartStatusChange(part: EvoPartListItem) {
    const nextStatus = !part.isActive;
    const confirmed = window.confirm(
      nextStatus
        ? `Restore "${part.name}"?`
        : `Deactivate "${part.name}"? Active Configurations that use it must be updated or deactivated first.`,
    );
    if (!confirmed) return;

    setMessage("");
    setError("");
    startTransition(async () => {
      const result = await setEvoPartActive(part.id, nextStatus);
      if (!result.success) {
        setError(result.message);
        return;
      }

      setEvoParts((current) =>
        current.map((item) =>
          item.id === part.id ? { ...item, isActive: nextStatus } : item,
        ),
      );
      setMessage(result.message);
      router.refresh();
    });
  }

  function handleHardDeleteEvoPart(part: EvoPartListItem) {
    const confirmed = window.confirm(
      `Permanently delete "${part.name}"? This cannot be undone. The part must be inactive and have no Configuration assignments.`,
    );
    if (!confirmed) return;

    setMessage("");
    setError("");
    startTransition(async () => {
      const result = await hardDeleteEvoPart(part.id);
      if (!result.success) {
        setError(result.message);
        return;
      }

      setEvoParts((current) => current.filter((item) => item.id !== part.id));
      setMessage(result.message);
      router.refresh();
    });
  }

  // Map handlers
  function openCreateMapForm() {
    setEditingMap(null);
    setMapForm(EMPTY_MAP_FORM);
    setMessage("");
    setError("");
    setMapFormOpen(true);
    setTrackFormOpen(false);
  }

  function openEditMapForm(map: MapItem) {
    setEditingMap(map);
    setMapForm({
      name: map.name,
      logoUrl: map.logoUrl ?? "",
      imageUrl: map.imageUrl ?? "",
    });
    setMessage("");
    setError("");
    setMapFormOpen(true);
    setTrackFormOpen(false);
  }

  function closeMapForm() {
    if (isPending) return;

    setMapFormOpen(false);
    setEditingMap(null);
    setMapForm(EMPTY_MAP_FORM);
  }

  function handleSaveMap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    startTransition(async () => {
      const result = await saveMap({
        id: editingMap?.id ?? null,
        ...mapForm,
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      setMapFormOpen(false);
      setEditingMap(null);
      setMapForm(EMPTY_MAP_FORM);
      router.refresh();
    });
  }

  function handleMapStatusChange(map: MapItem) {
    const nextStatus = !map.isActive;

    const confirmed = window.confirm(
      nextStatus
        ? `Restore "${map.name}"? Its Tracks and Records will remain inactive; reactivate Tracks, then their Records, separately.`
        : `Deactivate "${map.name}"? Its Tracks and active Records will also be deactivated. Restoring the Map will not reactivate them.`,
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    startTransition(async () => {
      const result = await setMapActive(map.id, nextStatus);

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      router.refresh();
    });
  }

  function handleHardDeleteMap(map: MapItem) {
    if (
      !window.confirm(
        `Permanently delete "${map.name}"? This cannot be undone.`,
      )
    ) {
      return;
    }

    setMessage("");
    setError("");
    startTransition(async () => {
      const result = await hardDeleteMap(map.id);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      if (selectedMapId === map.id) setSelectedMapId("");
      router.refresh();
    });
  }

  // Track handlers
  function openCreateTrackForm() {
    if (!selectedMap) return;

    setEditingTrack(null);
    setTrackForm({
      ...EMPTY_TRACK_FORM,
      mapId: selectedMap.id,
    });
    setMessage("");
    setError("");
    setTrackFormOpen(true);
    setMapFormOpen(false);
  }

  function openEditTrackForm(track: TrackItem) {
    setEditingTrack(track);
    setTrackForm({
      mapId: track.mapId,
      name: track.name,
      imageUrl: track.imageUrl ?? "",
    });
    setMessage("");
    setError("");
    setTrackFormOpen(true);
    setMapFormOpen(false);
  }

  function closeTrackForm() {
    if (isPending) return;

    setTrackFormOpen(false);
    setEditingTrack(null);
    setTrackForm(EMPTY_TRACK_FORM);
  }

  function handleSaveTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    startTransition(async () => {
      const result = await saveTrack({
        id: editingTrack?.id ?? null,
        ...trackForm,
      });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      setTrackFormOpen(false);
      setEditingTrack(null);
      setTrackForm(EMPTY_TRACK_FORM);
      setSelectedMapId(trackForm.mapId);
      router.refresh();
    });
  }

  function handleTrackStatusChange(track: TrackItem) {
    const nextStatus = !track.isActive;

    const confirmed = window.confirm(
      nextStatus
        ? `Restore "${track.name}"?`
        : `Deactivate "${track.name}"?`,
    );

    if (!confirmed) return;

    setMessage("");
    setError("");

    startTransition(async () => {
      const result = await setTrackActive(track.id, nextStatus);

      if (!result.success) {
        setError(result.message);
        return;
      }

      setMessage(result.message);
      router.refresh();
    });
  }

  function handleHardDeleteTrack(track: TrackItem) {
    if (
      !window.confirm(
        `Permanently delete "${track.name}"? This cannot be undone.`,
      )
    ) {
      return;
    }

    setMessage("");
    setError("");
    startTransition(async () => {
      const result = await hardDeleteTrack(track.id);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      router.refresh();
    });
  }

  const activeCarCount = cars.filter((car) => car.isActive).length;
  const activeMapCount = maps.filter((map) => map.isActive).length;
  const activeTrackCount = maps.reduce(
    (total, map) =>
      total + map.tracks.filter((track) => track.isActive).length,
    0,
  );

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.logo} />
          <div>
            <p className={styles.eyebrow}>ASPHALT GAUNTLET</p>
            <h1>Admin Dashboard</h1>
          </div>
        </div>

        <form action={logoutAdmin}>
          <button className={styles.logoutButton} type="submit">
            Logout
          </button>
        </form>
      </header>

      <section className={styles.content}>
        <nav className={styles.sectionTabs}>
          <button
            type="button"
            className={`${styles.sectionTab} ${
              section === "cars" ? styles.sectionTabActive : ""
            }`}
            onClick={() => {
              setSection("cars");
              setMessage("");
              setError("");
            }}
          >
            Cars
          </button>

          <button
            type="button"
            className={`${styles.sectionTab} ${
              section === "maps" ? styles.sectionTabActive : ""
            }`}
            onClick={() => {
              setSection("maps");
              setMessage("");
              setError("");
            }}
          >
            Maps & Tracks
          </button>

          <button
            type="button"
            className={`${styles.sectionTab} ${
              section === "records" ? styles.sectionTabActive : ""
            }`}
            onClick={() => {
              setSection("records");
              setMessage("");
              setError("");
            }}
          >
            Records
          </button>
        </nav>

        {message && <p className={styles.successMessage}>{message}</p>}
        {error && <p className={styles.errorMessage}>{error}</p>}

        <div hidden={section !== "cars"}>
          {carsLoad.status === "available" ? (
            <>
            <div className={styles.pageHeading}>
              <div>
                <p className={styles.eyebrow}>DATABASE MANAGEMENT</p>
                <h2>Cars</h2>
                <p className={styles.subtitle}>
                  Manage the cars available in the Gauntlet database.
                </p>
              </div>

              <button
                className={styles.primaryButton}
                type="button"
                onClick={openCreateCarForm}
              >
                + Add Car
              </button>
            </div>

            <div className={styles.stats}>
              <div className={styles.statCard}>
                <span>Total Cars</span>
                <strong>{cars.length}</strong>
              </div>
              <div className={styles.statCard}>
                <span>Active</span>
                <strong>{activeCarCount}</strong>
              </div>
              <div className={styles.statCard}>
                <span>Inactive</span>
                <strong>{cars.length - activeCarCount}</strong>
              </div>
            </div>

            {carFormOpen && (
              <section className={styles.formPanel}>
                <div className={styles.formHeading}>
                  <div>
                    <p className={styles.eyebrow}>
                      {editingCar
                        ? "UPDATE DATABASE ENTRY"
                        : "NEW DATABASE ENTRY"}
                    </p>
                    <h3>{editingCar ? "Edit Car" : "Create Car"}</h3>
                  </div>

                  <button
                    className={styles.closeButton}
                    type="button"
                    onClick={closeCarForm}
                    disabled={isPending}
                    aria-label="Close form"
                  >
                    ×
                  </button>
                </div>

                <form onSubmit={handleSaveCar} className={styles.carForm}>
                    <label className={styles.field}>
                        <span>Brand</span>
                        <input
                            type="text"
                            value={carForm.brand}
                            onChange={(event) =>
                            updateCarForm("brand", event.target.value)
                            }
                            placeholder="e.g. W MOTORS"
                            maxLength={100}
                            required
                        />
                    </label>
                    <label className={styles.field}>
                        <span>Car Name</span>
                        <input
                        type="text"
                        value={carForm.name}
                        onChange={(event) =>
                            updateCarForm("name", event.target.value)
                        }
                        placeholder="e.g. LYKAN HYPERSPORT"
                        maxLength={100}
                        required
                        />
                    </label>

                  <div className={styles.formGrid}>
                    <label className={styles.field}>
                      <span>Class</span>
                      <select
                        value={carForm.carClass}
                        onChange={(event) =>
                          updateCarForm("carClass", event.target.value)
                        }
                        required
                      >
                        <option value="">Select Class</option>
                        <option value="D">Class D</option>
                        <option value="C">Class C</option>
                        <option value="B">Class B</option>
                        <option value="A">Class A</option>
                        <option value="S">Class S</option>
                      </select>
                    </label>

                    <label className={styles.field}>
                      <span>Maximum Star Level</span>
                      <select
                        value={carForm.maxStarLevel}
                        onChange={(event) =>
                          updateCarForm(
                            "maxStarLevel",
                            Number(event.target.value),
                          )
                        }
                      >
                        {[1, 2, 3, 4, 5, 6].map((level) => (
                          <option key={level} value={level}>
                            {level} Star{level > 1 ? "s" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className={styles.field}>
                    <span>Upload Car Image</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadingImage !== null}
                      onChange={(event) =>
                        uploadImage(event, "cars", "car", (url) =>
                          updateCarForm("imageUrl", url),
                        )
                      }
                    />
                    {uploadingImage === "car" && <span>Uploading...</span>}
                  </label>

                  <label className={styles.field}>
                    <span>Image URL</span>
                    <input
                      type="url"
                      value={carForm.imageUrl}
                      onChange={(event) =>
                        updateCarForm("imageUrl", event.target.value)
                      }
                      placeholder="https://..."
                    />
                  </label>

                  <div className={styles.formActions}>
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={closeCarForm}
                      disabled={isPending}
                    >
                      Cancel
                    </button>
                    <button
                      className={styles.primaryButton}
                      type="submit"
                      disabled={isPending}
                    >
                      {isPending
                        ? "Saving..."
                        : editingCar
                          ? "Save Changes"
                          : "Create Car"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <section className={styles.listPanel}>
              <div className={styles.toolbar}>
                <input
                  className={styles.searchInput}
                  type="search"
                  placeholder="Search cars..."
                  value={carSearch}
                  onChange={(event) => setCarSearch(event.target.value)}
                />

                <select
                  className={styles.filterSelect}
                  value={carStatusFilter}
                  onChange={(event) =>
                    setCarStatusFilter(event.target.value)
                  }
                  aria-label="Filter car status"
                >
                  <option value="all">All Cars</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
                <select
                    className={styles.filterSelect}
                    value={carClassFilter}
                    onChange={(event) => setCarClassFilter(event.target.value)}
                    aria-label="Filter car class"
                    >
                    <option value="all">All Classes</option>
                    <option value="D">Class D</option>
                    <option value="C">Class C</option>
                    <option value="B">Class B</option>
                    <option value="A">Class A</option>
                    <option value="S">Class S</option>
                </select>
              </div>

              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Car</th>
                      <th>Class</th>
                      <th>Max Stars</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCars.map((car) => (
                      <tr key={car.id}>
                        <td>
                        <div className={styles.carName}>
                            <span>{car.brand}</span>
                            <strong>{car.name}</strong>
                            {car.configurations.length === 0 ? (
                              <span>No Configurations</span>
                            ) : (
                              car.configurations.map((configuration) => (
                                <span key={configuration.id}>
                                  {getConfigurationLabel(configuration)}
                                </span>
                              ))
                            )}
                        </div>
                        </td>
                        <td>{car.class ?? "—"}</td>
                        <td>{car.maxStarLevel}★</td>
                        <td>
                          <span
                            className={
                              car.isActive
                                ? styles.activeStatus
                                : styles.inactiveStatus
                            }
                          >
                            {car.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              className={styles.textButton}
                              type="button"
                              onClick={() =>
                                setSelectedConfigurationCarId(
                                  selectedConfigurationCarId === car.id
                                    ? ""
                                    : car.id,
                                )
                              }
                              aria-expanded={
                                selectedConfigurationCarId === car.id
                              }
                            >
                              {selectedConfigurationCarId === car.id
                                ? "Hide Configurations"
                                : `Configurations (${car.configurations.length})`}
                            </button>
                            <button
                              className={styles.textButton}
                              type="button"
                              onClick={() => openEvoPartManager(car)}
                              disabled={isPending || evoPartsLoading}
                              aria-pressed={selectedEvoCarId === car.id}
                            >
                              {selectedEvoCarId === car.id
                                ? "Managing Evo Parts"
                                : "Manage Evo Parts"}
                            </button>
                            <button
                              className={styles.textButton}
                              type="button"
                              onClick={() => openEditCarForm(car)}
                            >
                              Edit
                            </button>
                            <button
                              className={
                                car.isActive
                                  ? styles.dangerButton
                                  : styles.restoreButton
                              }
                              type="button"
                              onClick={() => handleCarStatusChange(car)}
                              disabled={isPending}
                            >
                              {car.isActive ? "Deactivate" : "Restore"}
                            </button>
                            {!car.isActive &&
                              car._count.configurations === 0 &&
                              car._count.evoParts === 0 && (
                                <button
                                  className={styles.dangerButton}
                                  type="button"
                                  onClick={() => handleHardDeleteCar(car)}
                                  disabled={isPending}
                                >
                                  Delete permanently
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredCars.length === 0 && (
                      <tr>
                        <td colSpan={5} className={styles.emptyState}>
                          No cars found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <p className={styles.listFooter}>
                Showing {filteredCars.length} of {cars.length} cars
              </p>
            </section>

            {cars.map((car) =>
              selectedConfigurationCarId === car.id ? (
                <CarConfigurations
                  key={car.id}
                  carId={car.id}
                  carName={`${car.brand} ${car.name}`}
                  carIsActive={car.isActive}
                  maxStarLevel={car.maxStarLevel}
                  configurations={car.configurations}
                  parts={car.evoParts}
                />
              ) : null,
            )}

            {selectedEvoCar && (
              <section className={styles.listPanel}>
                <div className={styles.pageHeading}>
                  <div>
                    <p className={styles.eyebrow}>CAR EVO PARTS</p>
                    <h2>
                      {selectedEvoCar.brand} {selectedEvoCar.name}
                    </h2>
                    <p className={styles.subtitle}>
                      Manage this Car&apos;s Evo Parts. Evo Weight is selected
                      separately on each Configuration.
                    </p>
                  </div>
                  <button
                    className={styles.primaryButton}
                    type="button"
                    onClick={openCreateEvoPartForm}
                    disabled={
                      isPending || evoPartsLoading || evoParts.length >= 24
                    }
                  >
                    + Add Evo Part
                  </button>
                </div>

                {evoPartsLoading && (
                  <p className={styles.listFooter}>Loading Evo Parts...</p>
                )}

                {evoPartFormOpen && (
                  <section className={styles.formPanel}>
                    <div className={styles.formHeading}>
                      <div>
                        <p className={styles.eyebrow}>
                          {editingEvoPart
                            ? "UPDATE EVO PART"
                            : "NEW EVO PART"}
                        </p>
                        <h3>
                          {editingEvoPart ? "Edit Evo Part" : "Create Evo Part"}
                        </h3>
                      </div>
                    </div>

                    <form
                      onSubmit={handleSaveEvoPart}
                      className={styles.carForm}
                    >
                      <div className={styles.formGrid}>
                        <label className={styles.field}>
                          <span>Name</span>
                          <input
                            type="text"
                            value={evoPartForm.name}
                            onChange={(event) =>
                              setEvoPartForm((current) => ({
                                ...current,
                                name: event.target.value,
                              }))
                            }
                            required
                          />
                        </label>

                        <label className={styles.field}>
                          <span>Type</span>
                          <select
                            value={evoPartForm.category}
                            onChange={(event) =>
                              setEvoPartForm((current) => ({
                                ...current,
                                category: event.target
                                  .value as EvoPartCategoryValue,
                              }))
                            }
                          >
                            {EVO_PART_CATEGORIES.map((category) => (
                              <option key={category} value={category}>
                                {category.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label className={styles.field}>
                        <span>Upload Evo Part Image</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          disabled={uploadingImage !== null}
                          onChange={(event) =>
                            uploadImage(event, "evo-parts", "evo-part", (url) =>
                              setEvoPartForm((current) => ({
                                ...current,
                                imageUrl: url,
                              })),
                            )
                          }
                        />
                        {uploadingImage === "evo-part" && <span>Uploading...</span>}
                      </label>

                      <label className={styles.field}>
                        <span>Image URL</span>
                        <input
                          type="url"
                          value={evoPartForm.imageUrl}
                          onChange={(event) =>
                            setEvoPartForm((current) => ({
                              ...current,
                              imageUrl: event.target.value,
                            }))
                          }
                          placeholder="https://..."
                        />
                      </label>

                      <div className={styles.formActions}>
                        <button
                          className={styles.secondaryButton}
                          type="button"
                          onClick={() => {
                            setEvoPartFormOpen(false);
                            setEditingEvoPart(null);
                            setEvoPartForm(EMPTY_EVO_PART_FORM);
                          }}
                          disabled={isPending}
                        >
                          Cancel
                        </button>
                        <button
                          className={styles.primaryButton}
                          type="submit"
                          disabled={isPending || evoPartsLoading}
                        >
                          {isPending
                            ? "Saving..."
                            : editingEvoPart
                              ? "Save Changes"
                              : "Create Evo Part"}
                        </button>
                      </div>
                    </form>
                  </section>
                )}

                <div className={styles.tableWrapper}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Name</th>
                        <th>Image</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {evoParts.map((part) => (
                        <tr key={part.id}>
                          <td>{part.category.replaceAll("_", " ")}</td>
                          <td>{part.name}</td>
                          <td>
                            {part.imageUrl ? (
                              <a
                                href={part.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                View image
                              </a>
                            ) : (
                              "No image"
                            )}
                          </td>
                          <td>
                            <span
                              className={
                                part.isActive
                                  ? styles.activeStatus
                                  : styles.inactiveStatus
                              }
                            >
                              {part.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td>
                            <div className={styles.rowActions}>
                              <button
                                className={styles.textButton}
                                type="button"
                                onClick={() => openEditEvoPartForm(part)}
                                disabled={isPending}
                              >
                                Edit
                              </button>
                              <button
                                className={
                                  part.isActive
                                    ? styles.dangerButton
                                    : styles.restoreButton
                                }
                                type="button"
                                onClick={() =>
                                  handleEvoPartStatusChange(part)
                                }
                                disabled={isPending}
                              >
                                {part.isActive ? "Deactivate" : "Restore"}
                              </button>
                              {!part.isActive &&
                                part.configurationAssignmentCount === 0 && (
                                  <button
                                    className={styles.dangerButton}
                                    type="button"
                                    onClick={() =>
                                      handleHardDeleteEvoPart(part)
                                    }
                                    disabled={isPending}
                                  >
                                    Delete permanently
                                  </button>
                                )}
                              {!part.isActive &&
                                part.configurationAssignmentCount > 0 && (
                                  <span>
                                    Assigned to{" "}
                                    {part.configurationAssignmentCount}{" "}
                                    Configuration
                                    {part.configurationAssignmentCount === 1
                                      ? ""
                                      : "s"}
                                  </span>
                                )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!evoPartsLoading && evoParts.length === 0 && (
                        <tr>
                          <td colSpan={5} className={styles.emptyState}>
                            No Evo Parts for this Car yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <p className={styles.listFooter}>
                  {evoParts.length} of 24 Evo Parts
                  {evoParts.length >= 24 && " — maximum reached"}
                </p>
              </section>
            )}
            </>
          ) : (
            <SectionUnavailable section="Cars" reason={carsLoad.reason} />
          )}
        </div>

        <div hidden={section !== "maps"}>
          {mapsLoad.status === "available" ? (
            <>
            <div className={styles.pageHeading}>
              <div>
                <p className={styles.eyebrow}>DATABASE MANAGEMENT</p>
                <h2>Maps & Tracks</h2>
                <p className={styles.subtitle}>
                  Manage Maps and the Tracks that belong to each Map.
                </p>
              </div>

              <button
                className={styles.primaryButton}
                type="button"
                onClick={openCreateMapForm}
              >
                + Add Map
              </button>
            </div>

            <div className={styles.stats}>
              <div className={styles.statCard}>
                <span>Total Maps</span>
                <strong>{maps.length}</strong>
              </div>
              <div className={styles.statCard}>
                <span>Active Maps</span>
                <strong>{activeMapCount}</strong>
              </div>
              <div className={styles.statCard}>
                <span>Active Tracks</span>
                <strong>{activeTrackCount}</strong>
              </div>
            </div>

            {mapFormOpen && (
              <section className={styles.formPanel}>
                <div className={styles.formHeading}>
                  <div>
                    <p className={styles.eyebrow}>MAP DETAILS</p>
                    <h3>{editingMap ? "Edit Map" : "Create Map"}</h3>
                  </div>
                  <button
                    className={styles.closeButton}
                    type="button"
                    onClick={closeMapForm}
                    disabled={isPending}
                    aria-label="Close form"
                  >
                    ×
                  </button>
                </div>

                <form onSubmit={handleSaveMap} className={styles.carForm}>
                  <label className={styles.field}>
                    <span>Map Name</span>
                    <input
                      type="text"
                      value={mapForm.name}
                      onChange={(event) =>
                        setMapForm((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                      placeholder="e.g. Himalayas"
                      maxLength={100}
                      required
                    />
                  </label>

                  <label className={styles.field}>
                    <span>Upload Map Logo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadingImage !== null}
                      onChange={(event) =>
                        uploadImage(event, "map-logos", "map-logo", (url) =>
                          setMapForm((current) => ({
                            ...current,
                            logoUrl: url,
                          })),
                        )
                      }
                    />
                    {uploadingImage === "map-logo" && <span>Uploading...</span>}
                  </label>

                  <label className={styles.field}>
                    <span>Map Logo URL</span>
                    <input
                        type="url"
                        value={mapForm.logoUrl}
                        onChange={(event) =>
                        setMapForm((current) => ({
                            ...current,
                            logoUrl: event.target.value,
                        }))
                        }
                        placeholder="https://..."
                    />
                    </label>

                    <label className={styles.field}>
                      <span>Upload Map Image</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        disabled={uploadingImage !== null}
                        onChange={(event) =>
                          uploadImage(event, "maps", "map", (url) =>
                            setMapForm((current) => ({
                              ...current,
                              imageUrl: url,
                            })),
                          )
                        }
                      />
                      {uploadingImage === "map" && <span>Uploading...</span>}
                    </label>

                    <label className={styles.field}>
                    <span>Map Image URL</span>
                    <input
                        type="url"
                        value={mapForm.imageUrl}
                        onChange={(event) =>
                        setMapForm((current) => ({
                            ...current,
                            imageUrl: event.target.value,
                        }))
                        }
                        placeholder="https://..."
                    />
                    </label>

                  <div className={styles.formActions}>
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={closeMapForm}
                      disabled={isPending}
                    >
                      Cancel
                    </button>
                    <button
                      className={styles.primaryButton}
                      type="submit"
                      disabled={isPending}
                    >
                      {isPending
                        ? "Saving..."
                        : editingMap
                          ? "Save Changes"
                          : "Create Map"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <section className={styles.listPanel}>
              <div className={styles.panelHeading}>
                <div>
                  <h3>Maps</h3>
                  <p className={styles.subtitle}>
                    Select a Map to manage its Tracks.
                  </p>
                </div>
              </div>

              <div className={styles.toolbar}>
                <input
                  className={styles.searchInput}
                  type="search"
                  placeholder="Search Maps..."
                  value={mapSearch}
                  onChange={(event) => setMapSearch(event.target.value)}
                />

                <select
                  className={styles.filterSelect}
                  value={mapStatusFilter}
                  onChange={(event) =>
                    setMapStatusFilter(event.target.value)
                  }
                  aria-label="Filter Map status"
                >
                  <option value="all">All Maps</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Map</th>
                      <th>Tracks</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMaps.map((map) => (
                      <tr
                        key={map.id}
                        className={
                          selectedMap?.id === map.id
                            ? styles.selectedMapRow
                            : ""
                        }
                      >
                        <td>
                            <div className={styles.carName}>
                                <strong>{map.name}</strong>
                                <span>
                                    Logo: {map.logoUrl ? "Configured" : "Not set"}
                                    {" · "}
                                    Image: {map.imageUrl ? "Configured" : "Not set"}
                                </span>
                            </div>
                        </td>
                        <td>{map.tracks.length}</td>
                        <td>
                          <span
                            className={
                              map.isActive
                                ? styles.activeStatus
                                : styles.inactiveStatus
                            }
                          >
                            {map.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              className={styles.textButton}
                              type="button"
                              onClick={() => {
                                setSelectedMapId(map.id);
                                setTrackSearch("");
                                setTrackStatusFilter("all");
                                setTrackFormOpen(false);
                                setMapFormOpen(false);
                              }}
                            >
                              {selectedMap?.id === map.id
                                ? "Selected"
                                : "View Tracks"}
                            </button>
                            <button
                              className={styles.textButton}
                              type="button"
                              onClick={() => openEditMapForm(map)}
                            >
                              Edit
                            </button>
                            <button
                              className={
                                map.isActive
                                  ? styles.dangerButton
                                  : styles.restoreButton
                              }
                              type="button"
                              onClick={() => handleMapStatusChange(map)}
                              disabled={isPending}
                            >
                              {map.isActive ? "Deactivate" : "Restore"}
                            </button>
                            {!map.isActive && (
                              <button
                                className={styles.dangerButton}
                                type="button"
                                onClick={() => handleHardDeleteMap(map)}
                                disabled={isPending}
                              >
                                Delete permanently
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredMaps.length === 0 && (
                      <tr>
                        <td colSpan={4} className={styles.emptyState}>
                          No Maps found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <p className={styles.listFooter}>
                Showing {filteredMaps.length} of {maps.length} Maps
              </p>
            </section>

            <section className={styles.listPanel}>
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.eyebrow}>TRACK MANAGEMENT</p>
                  <h3>
                    {selectedMap
                      ? `Tracks — ${selectedMap.name}`
                      : "Tracks"}
                  </h3>
                  <p className={styles.subtitle}>
                    {selectedMap
                      ? selectedMap.isActive
                        ? "Manage the Tracks belonging to this Map."
                        : "This Map is inactive. Its Tracks remain manageable but are unavailable to players."
                      : "Create a Map before adding Tracks."}
                  </p>
                </div>

                <button
                  className={styles.primaryButton}
                  type="button"
                  onClick={openCreateTrackForm}
                  disabled={!selectedMap || !selectedMap.isActive || isPending}
                >
                  + Add Track
                </button>
              </div>

              {trackFormOpen && (
                <div className={styles.embeddedForm}>
                  <div className={styles.formHeading}>
                    <div>
                      <p className={styles.eyebrow}>TRACK DETAILS</p>
                      <h3>
                        {editingTrack ? "Edit Track" : "Create Track"}
                      </h3>
                    </div>
                    <button
                      className={styles.closeButton}
                      type="button"
                      onClick={closeTrackForm}
                      disabled={isPending}
                      aria-label="Close form"
                    >
                      ×
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveTrack}
                    className={styles.carForm}
                  >
                    <label className={styles.field}>
                      <span>Map</span>
                      <select
                        value={trackForm.mapId}
                        onChange={(event) =>
                          setTrackForm((current) => ({
                            ...current,
                            mapId: event.target.value,
                          }))
                        }
                        required
                      >
                        {maps.map((map) => (
                          <option key={map.id} value={map.id}>
                            {map.name}
                            {!map.isActive ? " (Inactive)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className={styles.formGrid}>
                      <label className={styles.field}>
                        <span>Track Name</span>
                        <input
                          type="text"
                          value={trackForm.name}
                          onChange={(event) =>
                            setTrackForm((current) => ({
                              ...current,
                              name: event.target.value,
                            }))
                          }
                          placeholder="e.g. The Great Wall"
                          maxLength={100}
                          required
                        />
                      </label>
                    </div>

                    <label className={styles.field}>
                      <span>Upload Track Image</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        disabled={uploadingImage !== null}
                        onChange={(event) =>
                          uploadImage(event, "tracks", "track", (url) =>
                            setTrackForm((current) => ({
                              ...current,
                              imageUrl: url,
                            })),
                          )
                        }
                      />
                      {uploadingImage === "track" && <span>Uploading...</span>}
                    </label>

                    <label className={styles.field}>
                      <span>Track Image URL</span>
                      <input
                        type="url"
                        value={trackForm.imageUrl}
                        onChange={(event) =>
                          setTrackForm((current) => ({
                            ...current,
                            imageUrl: event.target.value,
                          }))
                        }
                        placeholder="https://..."
                      />
                    </label>

                    <div className={styles.formActions}>
                      <button
                        className={styles.secondaryButton}
                        type="button"
                        onClick={closeTrackForm}
                        disabled={isPending}
                      >
                        Cancel
                      </button>
                      <button
                        className={styles.primaryButton}
                        type="submit"
                        disabled={isPending}
                      >
                        {isPending
                          ? "Saving..."
                          : editingTrack
                            ? "Save Changes"
                            : "Create Track"}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {selectedMap && (
                <>
                  <div className={styles.toolbar}>
                    <input
                      className={styles.searchInput}
                      type="search"
                      placeholder="Search Tracks..."
                      value={trackSearch}
                      onChange={(event) => setTrackSearch(event.target.value)}
                    />

                    <select
                      className={styles.filterSelect}
                      value={trackStatusFilter}
                      onChange={(event) =>
                        setTrackStatusFilter(event.target.value)
                      }
                      aria-label="Filter Track status"
                    >
                      <option value="all">All Tracks</option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>

                  <div className={styles.tableWrapper}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Track</th>
                          <th>Image</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTracks.map((track) => (
                          <tr key={track.id}>
                            <td>
                              <div className={styles.carName}>
                                <strong>{track.name}</strong>
                              </div>
                            </td>
                            <td>
                              {track.imageUrl
                                ? "Image configured"
                                : "No image"}
                            </td>
                            <td>
                              <span
                                className={
                                  track.isActive
                                    ? styles.activeStatus
                                    : styles.inactiveStatus
                                }
                              >
                                {track.isActive ? "Active" : "Inactive"}
                              </span>
                            </td>
                            <td>
                              <div className={styles.rowActions}>
                                <button
                                  className={styles.textButton}
                                  type="button"
                                  onClick={() => openEditTrackForm(track)}
                                >
                                  Edit
                                </button>
                                <button
                                  className={
                                    track.isActive
                                      ? styles.dangerButton
                                      : styles.restoreButton
                                  }
                                  type="button"
                                  onClick={() =>
                                    handleTrackStatusChange(track)
                                  }
                                  disabled={isPending}
                                >
                                  {track.isActive
                                    ? "Deactivate"
                                    : "Restore"}
                                </button>
                                {!track.isActive && (
                                  <button
                                    className={styles.dangerButton}
                                    type="button"
                                    onClick={() =>
                                      handleHardDeleteTrack(track)
                                    }
                                    disabled={isPending}
                                  >
                                    Delete permanently
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredTracks.length === 0 && (
                          <tr>
                            <td colSpan={4} className={styles.emptyState}>
                              No Tracks found for this Map.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <p className={styles.listFooter}>
                    Showing {filteredTracks.length} of{" "}
                    {selectedMap.tracks.length} Tracks
                  </p>
                </>
              )}

            </section>
            </>
          ) : (
            <SectionUnavailable
              section="Maps & Tracks"
              reason={mapsLoad.reason}
            />
          )}
        </div>

        <div hidden={section !== "records"}>
          {recordsLoad.status === "available" ? (
            <AdminRecordsSection
              cars={
                carsLoad.status === "available" ? carsLoad.data : null
              }
              maps={
                mapsLoad.status === "available" ? mapsLoad.data : null
              }
              records={records}
              tiePackages={tiePackages}
            />
          ) : (
            <SectionUnavailable
              section="Records"
              reason={recordsLoad.reason}
            />
          )}
        </div>
      </section>
    </main>
  );
}