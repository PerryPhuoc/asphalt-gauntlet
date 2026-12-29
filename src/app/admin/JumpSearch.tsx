import styles from "./admin.module.css";
import ui from "./jump.module.css";

type Props = {
  maps: { id: string; name: string; tracks: { id: string; name: string }[] }[];
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onJump: (mapId: string, trackId: string) => void;
};

export default function JumpSearch({ maps, value, placeholder, onChange, onJump }: Props) {
  const query = value.trim().toLowerCase();
  const hits = query
    ? [
        ...maps.filter((m) => m.name.toLowerCase().includes(query))
          .map((m) => ({ key: m.id, mapId: m.id, trackId: "", label: m.name, hint: "is a MAP" })),
        ...maps.flatMap((m) => m.tracks.filter((t) => t.name.toLowerCase().includes(query))
          .map((t) => ({ key: t.id, mapId: m.id, trackId: t.id, label: t.name, hint: m.name }))),
      ].slice(0, 8)
    : [];

  return (
    <div className={ui.wrap}>
      <input className={styles.searchInput} type="search" placeholder={placeholder} aria-label={placeholder}
        value={value} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hits[0]) onJump(hits[0].mapId, hits[0].trackId);
        }} />
      {hits.length > 0 && (
        <ul className={ui.list}>
          {hits.map((hit) => (
            <li key={hit.key}>
              <button type="button" onClick={() => onJump(hit.mapId, hit.trackId)}>
                {hit.label}<small>{hit.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
