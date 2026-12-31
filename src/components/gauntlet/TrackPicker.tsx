import { useEffect, useState, type ChangeEvent, type MouseEvent } from "react";
import { type MapSummary, type TrackSummary } from "@/lib/domain";
import styles from "@/app/page.module.css";

export function TrackPicker({
  maps,
  tracks,
  selectedTrackIds,
  onSelect,
  onClose,
}: {
  maps: MapSummary[];
  tracks: TrackSummary[];
  selectedTrackIds: string[];
  onSelect: (trackId: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredGroups = maps
    .map((map) => {
      const mapTracks = tracks.filter((track) => track.mapId === map.id);
      const mapMatches = map.name.toLocaleLowerCase().includes(normalizedSearch);
      const matchingTracks = normalizedSearch && !mapMatches
        ? mapTracks.filter((track) => track.name.toLocaleLowerCase().includes(normalizedSearch))
        : mapTracks;
      return { map, tracks: matchingTracks, visible: !normalizedSearch || mapMatches || matchingTracks.length > 0 };
    })
    .filter((group) => group.visible && group.tracks.length > 0);

  useEffect(() => {
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event: MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={styles.pickerModal} role="dialog" aria-modal="true" aria-labelledby="track-picker-title">
        <div className={styles.modalHeader}>
          <div>
            <p className={styles.eyebrow}>TRACK DATABASE</p>
            <h2 id="track-picker-title">SELECT A TRACK</h2>
          </div>
          <button className={styles.closeButton} type="button" onClick={onClose} aria-label="Close track picker">×</button>
        </div>
        <input
          className={styles.searchInput}
          placeholder="Search maps or tracks..."
          value={search}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)}
        />
        <div className={styles.pickerScroll}>
          {filteredGroups.map(({ map, tracks: mapTracks }) => (
            <div className={styles.mapGroup} key={map.id}>
              <div className={styles.mapItem}>
                {map.imageUrl ? (
                  <img src={map.imageUrl} alt={map.name} />
                ) : (
                  <span className={styles.mapInitial}>
                    {map.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <strong>{map.name}</strong>
              </div>
            
              <div className={styles.mapTrackGrid}>
                {mapTracks.map((track) => {
                  const disabled = selectedTrackIds.includes(track.id);
            
                  return (
                    <button
                      key={track.id}
                      type="button"
                      className={styles.pickerTrack}
                      disabled={disabled}
                      onClick={() => onSelect(track.id)}
                    >
                      {track.imageUrl ? (
                        <img src={track.imageUrl} alt={track.name} />
                      ) : (
                        <span className={styles.trackImageFallback}>
                          NO IMAGE
                        </span>
                      )}
            
                      <span className={styles.trackName}>{track.name}</span>
            
                      {disabled}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {filteredGroups.length === 0 && <p className={styles.emptyPicker}>No maps or tracks match that search.</p>}
        </div>
      </section>
    </div>
  );
}
