"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  logoutAdmin,
  saveCar,
  setCarActive,
  saveMap,
  setMapActive,
  saveTrack,
  setTrackActive,
} from "./actions";
import styles from "./admin.module.css";

type CarItem = {
    id: string;
    brand: string;
    name: string;
    class: string | null;
    imageUrl: string | null;
    maxStarLevel: number;
    isActive: boolean;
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

type CarForm = {
    brand: string;
    name: string;
    carClass: string;
    imageUrl: string;
    maxStarLevel: number;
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

type Props = {
  cars: CarItem[];
  maps: MapItem[];
};

type Section = "cars" | "maps";

export default function AdminDashboard({ cars, maps }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [section, setSection] = useState<Section>("cars");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Car state
  const [carSearch, setCarSearch] = useState("");
  const [carStatusFilter, setCarStatusFilter] = useState("all");
  const [carClassFilter, setCarClassFilter] = useState("all");
  const [carFormOpen, setCarFormOpen] = useState(false);
  const [editingCar, setEditingCar] = useState<CarItem | null>(null);
  const [carForm, setCarForm] = useState<CarForm>(EMPTY_CAR_FORM);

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
        </nav>

        {message && <p className={styles.successMessage}>{message}</p>}
        {error && <p className={styles.errorMessage}>{error}</p>}

        {section === "cars" && (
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
                      >
                        <option value="">Not specified</option>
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
          </>
        )}

        {section === "maps" && (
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
                  disabled={!selectedMap}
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
        )}
      </section>
    </main>
  );
}