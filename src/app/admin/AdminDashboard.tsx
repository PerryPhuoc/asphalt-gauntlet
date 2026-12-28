"use client";

import { useState } from "react";
import { logoutAdmin } from "./actions";
import CarsSection from "./CarsSection";
import MapsSection, { type MapItem } from "./MapsSection";
import AdminRecordsSection from "./AdminRecordsSection";
import type {
  EvoPartCategoryValue,
  EvoWeightValue,
  FixedProgressionValue,
  NonFixedProgressionValue,
} from "@/lib/admin/domain";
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
    part: { id: string; name: string; category: EvoPartCategoryValue; imageUrl: string | null; isActive: boolean };
  }[];
  _count: { records: number };
};

export type CarItem = {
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

type AdminRecordItem = {
  id: string;
  trackId: string;
  configurationId: string;
  bestTimeMs: number;
  averageTimeMs: number;
  youtubeUrl: string | null;
  isActive: boolean;
  track: { id: string; name: string; isActive: boolean; map: { id: string; name: string; isActive: boolean } };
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
  members: { recordId: string; record: { id: string; configuration: { car: { brand: string; name: string } } } }[];
};

type LoadFailureReason = "schema" | "database";
type LoadResult<T> =
  | { status: "available"; data: T }
  | { status: "unavailable"; reason: LoadFailureReason };

type Props = {
  cars: LoadResult<CarItem[]>;
  maps: LoadResult<MapItem[]>;
  records: LoadResult<{ records: AdminRecordItem[]; tiePackages: UnresolvedTiePackage[] }>;
};

const SECTIONS = [
  { id: "cars", label: "Cars" },
  { id: "maps", label: "Maps & Tracks" },
  { id: "records", label: "Records" },
] as const;

function SectionUnavailable({ section, reason }: { section: string; reason: LoadFailureReason }) {
  return (
    <section className={styles.listPanel} role="alert">
      <div className={styles.panelHeading}><h3>{section} unavailable</h3></div>
      <p className={styles.errorMessage}>
        {reason === "schema"
          ? "The database schema is not compatible with this version of the application."
          : "The database is currently unavailable."}{" "}
        This section&apos;s data could not be loaded, and no placeholder data is being shown.
      </p>
    </section>
  );
}

export default function AdminDashboard({ cars, maps, records }: Props) {
  const [section, setSection] = useState<(typeof SECTIONS)[number]["id"]>("cars");

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.logo} />
          <div>
            <p className={styles.eyebrow}>ALU GAUNTLET</p>
            <h1>Admin Dashboard</h1>
          </div>
        </div>
        <form action={logoutAdmin}>
          <button className={styles.logoutButton} type="submit">Logout</button>
        </form>
      </header>

      <section className={styles.content}>
        <nav className={styles.sectionTabs}>
          {SECTIONS.map(({ id, label }) => (
            <button key={id} type="button" onClick={() => setSection(id)}
              className={`${styles.sectionTab} ${section === id ? styles.sectionTabActive : ""}`}>
              {label}
            </button>
          ))}
        </nav>

        <div hidden={section !== "cars"}>
          {cars.status === "available"
            ? <CarsSection cars={cars.data} />
            : <SectionUnavailable section="Cars" reason={cars.reason} />}
        </div>

        <div hidden={section !== "maps"}>
          {maps.status === "available"
            ? <MapsSection maps={maps.data} />
            : <SectionUnavailable section="Maps & Tracks" reason={maps.reason} />}
        </div>

        <div hidden={section !== "records"}>
          {records.status === "available" ? (
            <AdminRecordsSection
              cars={cars.status === "available" ? cars.data : null}
              maps={maps.status === "available" ? maps.data : null}
              records={records.data.records}
              tiePackages={records.data.tiePackages}
            />
          ) : (
            <SectionUnavailable section="Records" reason={records.reason} />
          )}
        </div>
      </section>
    </main>
  );
}
