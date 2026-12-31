import { type TrackSummary } from "@/lib/domain";
import { type TimeSegments } from "@/lib/time";
import styles from "@/app/page.module.css";
import { TimeInput } from "./TimeInput";
import { type TrackSlot } from "./shared";

function getTrackTitle(track: TrackSummary | undefined): string {
  return track ? track.name : "SELECT TRACK";
}

type Props = {
  slots: TrackSlot[];
  trackById: Map<string, TrackSummary>;
  onPick: (index: number) => void;
  onClear: (index: number) => void;
  onTimeChange: (index: number, time: TimeSegments, hasTypedInput: boolean) => void;
};

export function TrackSlots({ slots, trackById, onPick, onClear, onTimeChange }: Props) {
  return (
      <section className={styles.trackSection} aria-labelledby="track-section-title">
        <div className={styles.sectionHeading}>
          <div><span>01</span><h2 id="track-section-title">SELECT YOUR TRACKS</h2></div>
          <p>{slots.filter((slot) => slot.trackId).length} / 5 SELECTED</p>
        </div>
        <div className={styles.trackGrid}>
          {slots.map((slot, index) => {
            const track = slot.trackId ? trackById.get(slot.trackId) : undefined;
            const map = track?.map;
            return (
              <article className={styles.trackCard} key={index}>
                <div className={styles.trackCardTop}>
                  <div className={styles.trackMapLogo}>
                    {map?.logoUrl ? (
                      <img src={map.logoUrl ?? ""} alt="" />
                    ) : <span>{map?.name.slice(0, 2).toUpperCase() ?? ""}</span>}
                  </div>
                  <div className={styles.trackTitle}>
                    <small>{map?.name ?? `TRACK SLOT ${index + 1}`}</small>
                    <strong>{getTrackTitle(track)}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.trackArtwork}
                  onClick={() => onPick(index)}
                  aria-label={`Choose track for slot ${index + 1}`}
                  style={track?.imageUrl ? { backgroundImage: `linear-gradient(180deg, transparent 40%, rgba(4,8,35,.7)), url("${track.imageUrl.replaceAll('"', '%22')}")` } : undefined}
                >
                  {!track && <><span className={styles.plus}>+</span><strong>━━━━ CHOOSE TRACK ━━━━</strong></>}
                  {track && <span className={styles.changeTrack}>CHANGE TRACK</span>}
                </button>
                <div className={styles.trackTimeArea}>
                  <span className={styles.targetLabel}>TIME TO BEAT</span>
                  <TimeInput
                    value={slot}
                    slotNumber={index + 1}
                    onChange={(time, hasTypedInput) => onTimeChange(index, time, hasTypedInput)}
                  />
                  {track && <button className={styles.clearTrack} type="button" onClick={() => onClear(index)}>REMOVE</button>}
                </div>
              </article>
            );
          })}
        </div>
      </section>
  );
}
