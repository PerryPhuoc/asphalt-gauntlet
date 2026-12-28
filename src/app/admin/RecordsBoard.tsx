"use client";

import { useState, type ComponentProps } from "react";
import type AdminRecordsSection from "./AdminRecordsSection";
import type { CarItem } from "./AdminDashboard";
import type { MapItem } from "./MapsSection";
import { EVO_PART_CATEGORIES } from "@/lib/admin/domain";
import { formatTimeMs } from "@/lib/time";
import styles from "./admin.module.css";
import badge from "./configs.module.css";
import ui from "./records.module.css";

type RecordItem = ComponentProps<typeof AdminRecordsSection>["records"][number];

type Props = {
  cars: CarItem[];
  maps: MapItem[];
  records: RecordItem[];
  busy: boolean;
  canEdit: boolean;
  onAdd: (mapId: string, trackId: string) => void;
  onEdit: (record: RecordItem) => void;
  onToggle: (record: RecordItem) => void;
  onDelete: (record: RecordItem) => void;
};

export default function RecordsBoard({ cars, maps, records, busy, canEdit, onAdd, onEdit, onToggle, onDelete }: Props) {
  const [mapId, setMapId] = useState("");
  const [trackId, setTrackId] = useState("");
  const [search, setSearch] = useState("");

  // fall back to the records' own data if Maps failed to load
  const mapList: {
    id: string; name: string; logoUrl: string | null;
    tracks: { id: string; name: string; imageUrl: string | null }[];
  }[] = maps.length
    ? maps.map((m) => ({ id: m.id, name: m.name, logoUrl: m.logoUrl, tracks: m.tracks }))
    : [...new Map(records.map((r) => [r.track.map.id, {
        id: r.track.map.id,
        name: r.track.map.name,
        logoUrl: null,
        tracks: [...new Map(records.filter((x) => x.track.map.id === r.track.map.id)
          .map((x) => [x.trackId, { id: x.trackId, name: x.track.name, imageUrl: null }])).values()],
      }])).values()];

  const map = mapList.find((m) => m.id === mapId) ?? mapList[0];
  const query = search.trim().toLowerCase();
  const matches = records.filter((r) =>
    `${r.track.map.name} ${r.track.name} ${r.configuration.car.brand} ${r.configuration.car.name}`.toLowerCase().includes(query),
  );
  // searching looks across every map
  const groups = (query ? mapList.flatMap((m) => m.tracks.map((t) => ({ m, t }))) : (map?.tracks ?? []).map((t) => ({ m: map, t })))
    .filter(({ t }) => query || !trackId || t.id === trackId)
    .map(({ m, t }) => ({ m, t, list: matches.filter((r) => r.trackId === t.id).sort((a, b) => a.bestTimeMs - b.bestTimeMs) }))
    .filter((group) => !query || group.list.length > 0);

  return (
    <>
      <input className={`${styles.searchInput} ${ui.search}`} type="search" placeholder="Search map, track or car..."
        value={search} onChange={(e) => setSearch(e.target.value)} />

      <div className={ui.row}>
        {mapList.map((m) => (
          <button key={m.id} type="button" className={ui.map} aria-pressed={!query && map?.id === m.id}
            onClick={() => { setMapId(m.id); setTrackId(""); setSearch(""); }}>
            {m.logoUrl ? <img src={m.logoUrl} alt="" /> : <i>{m.name.slice(0, 2).toUpperCase()}</i>}
            <span>{m.name}</span>
          </button>
        ))}
      </div>

      {!query && map && (
        <div className={ui.row}>
          <button type="button" className={ui.track} aria-pressed={!trackId} onClick={() => setTrackId("")}>All tracks</button>
          {map.tracks.map((t) => (
            <button key={t.id} type="button" className={ui.track} aria-pressed={trackId === t.id} onClick={() => setTrackId(t.id)}>
              {t.imageUrl && <img src={t.imageUrl} alt="" />}
              {t.name}
              <b>{records.filter((r) => r.trackId === t.id).length}</b>
            </button>
          ))}
        </div>
      )}

      {groups.map(({ m, t, list }) => (
        <section key={t.id}>
          <h3 className={ui.heading}>{query ? `${m.name} · ${t.name}` : t.name}</h3>
          <div className={ui.grid}>
            {list.map((record) => {
              const config = record.configuration;
              const car = cars.find((c) => c.id === config.carId);
              const parts = car?.configurations.find((c) => c.id === record.configurationId)?.evoAssignments ?? [];
              return (
                <article key={record.id} className={ui.card} data-off={!record.isActive}>
                  <div className={ui.art}>
                    {car?.imageUrl ? <img src={car.imageUrl} alt="" /> : <span>NO IMAGE</span>}
                  </div>
                  <small>{config.car.brand}</small>
                  <strong>{config.car.name}</strong>
                  <div className={ui.line}>
                    <b className={badge.badge} data-tier={config.fixedProgression}>
                      {config.fixedProgression === "STAR" ? `${config.starLevel ?? 1}★` : config.fixedProgression}
                    </b>
                    {config.nonFixedProgression === "OC" && <b className={badge.oc}>OC</b>}
                    {config.nonFixedProgression === "EVO" && (
                      <b className={badge.evo} data-weight={config.evoWeight}>EVO · {config.evoWeight}</b>
                    )}
                    {!record.isActive && <em>Inactive</em>}
                  </div>
                  {config.nonFixedProgression === "EVO" && (
                    <div className={badge.slots}>
                      {EVO_PART_CATEGORIES.map((slot) => {
                        const item = parts.find((a) => a.slot === slot);
                        const label = item?.part.name ?? `${slot.replaceAll("_", " ")}: empty`;
                        return (
                          <div key={slot} title={label} aria-label={label} data-key={item?.isKeyPart ?? false}>
                            {item?.part.imageUrl ? <img src={item.part.imageUrl} alt="" /> : <span>–</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className={ui.time}>
                    <b>{formatTimeMs(record.bestTimeMs)}</b>
                    <span>AVG {formatTimeMs(record.averageTimeMs)}</span>
                  </div>
                  <div className={ui.line}>
                    <button type="button" className={styles.textButton} disabled={busy || !canEdit} onClick={() => onEdit(record)}>Edit</button>
                    {record.youtubeUrl && <a className={ui.video} href={record.youtubeUrl} target="_blank" rel="noreferrer" aria-label="Watch video">▶</a>}
                    <button type="button" className={record.isActive ? styles.dangerButton : styles.restoreButton}
                      disabled={busy} onClick={() => onToggle(record)}>
                      {record.isActive ? "Deactivate" : "Restore"}
                    </button>
                    {!record.isActive && (
                      <button type="button" className={styles.dangerButton} disabled={busy} onClick={() => onDelete(record)}>Delete</button>
                    )}
                  </div>
                </article>
              );
            })}
            {!query && (
              <button type="button" className={ui.add} disabled={busy || !canEdit} onClick={() => onAdd(m.id, t.id)}>+ Add record</button>
            )}
          </div>
        </section>
      ))}
      {groups.length === 0 && <p className={ui.empty}>No records found.</p>}
    </>
  );
}
