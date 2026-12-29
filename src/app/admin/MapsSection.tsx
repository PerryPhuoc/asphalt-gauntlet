"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveMap, setMapActive, hardDeleteMap, saveTrack, setTrackActive, hardDeleteTrack } from "./actions";
import styles from "./admin.module.css";
import ui from "./maps.module.css";
import JumpSearch from "./JumpSearch";

export type TrackItem = { id: string; mapId: string; name: string; imageUrl: string | null; isActive: boolean };
export type MapItem = {
  id: string; name: string; logoUrl: string | null; imageUrl: string | null;
  isActive: boolean; tracks: TrackItem[];
};

type Editor =
  | { kind: "map"; id: string | null; name: string; logoUrl: string; imageUrl: string }
  | { kind: "track"; id: string | null; mapId: string; name: string; imageUrl: string };

type Result = { success: boolean; message: string };
type Confirm = { text: string; action: () => Promise<Result>; onDone?: () => void };

export function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className={ui.popup} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h3>{title}</h3>
      {children}
    </dialog>
  );
}

export function ImageField({ label, folder, value, onChange, onBusy }: {
  label: string; folder: string; value: string;
  onChange: (url: string) => void; onBusy: (busy: boolean) => void;
}) {
  const [status, setStatus] = useState("");

  async function upload(file: File) {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!allowed.includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      setStatus("Use a JPEG, PNG, WebP or AVIF up to 5 MB.");
      return;
    }
    setStatus("Uploading...");
    onBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("folder", folder);
      const response = await fetch("/api/admin/upload", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string") throw new Error(result.error || "Upload failed.");
      onChange(result.url);
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      onBusy(false);
    }
  }

  return (
    <div className={ui.imageField}>
      <label className={ui.drop}>
        {value ? <img src={value} alt="" /> : <span>+ {label}</span>}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          aria-label={`Upload ${label}`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      <label className={styles.field}>
        <span>{label} URL</span>
        <input type="url" value={value} placeholder="https://..." onChange={(e) => onChange(e.target.value)} />
      </label>
      <small role="status">{status}</small>
    </div>
  );
}

export default function MapsSection({ maps }: { maps: MapItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const selected = maps.find((map) => map.id === selectedId) ?? maps[0] ?? null;
  const tracks = selected?.tracks ?? [];
  const [found, setFound] = useState("");

  useEffect(() => {
    if (found) document.getElementById(`track-${found}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [found]);

  function open(next: Editor) { setError(""); setNotice(""); setEditor(next); }
  function ask(next: Confirm) { setError(""); setNotice(""); setConfirm(next); }
  function close() {
    if (isPending || uploading) return;
    setEditor(null); setConfirm(null); setError("");
  }

  function run(action: () => Promise<Result>, onDone?: () => void) {
    setError("");
    startTransition(async () => {
      const result = await action();
      if (!result.success) { setError(result.message); return; }
      setNotice(result.message);
      setEditor(null); setConfirm(null);
      onDone?.();
      router.refresh();
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    if (editor.kind === "map") {
      const { kind: _, ...data } = editor;
      run(() => saveMap(data));
    } else {
      const { kind: _, ...data } = editor;
      run(() => saveTrack(data), () => setSelectedId(data.mapId));
    }
  }

  const editMap = (map?: MapItem) =>
    open({ kind: "map", id: map?.id ?? null, name: map?.name ?? "", logoUrl: map?.logoUrl ?? "", imageUrl: map?.imageUrl ?? "" });
  const editTrack = (mapId: string, track?: TrackItem) =>
    open({ kind: "track", id: track?.id ?? null, mapId, name: track?.name ?? "", imageUrl: track?.imageUrl ?? "" });

  return (
    <>
      <div className={styles.pageHeading}>
        <h2>Maps & Tracks</h2>
        <JumpSearch maps={maps} value={search} onChange={setSearch}
          placeholder="Search any map or track..."
          onJump={(mapId, trackId) => { setSelectedId(mapId); setFound(trackId); setSearch(""); }} />
      </div>
      {notice && <p className={styles.successMessage} role="status">{notice}</p>}

      <div className={ui.mapRow}>
        {maps.map((map) => (
          <button key={map.id} type="button" className={ui.card} data-selected={selected?.id === map.id}
            data-off={!map.isActive} aria-pressed={selected?.id === map.id}
            onClick={() => { setSelectedId(map.id); setSearch(""); setFound(""); }}>
            {map.imageUrl ? <img src={map.imageUrl} alt="" /> : <span className={ui.blank}>NO IMAGE</span>}
            {map.logoUrl && <img className={ui.logo} src={map.logoUrl} alt="" />}
            <strong>{map.name}</strong>
            <small>{map.isActive ? `${map.tracks.length} tracks` : "Inactive"}</small>
          </button>
        ))}
        <button type="button" className={`${ui.card} ${ui.add}`} onClick={() => editMap()}>+ Add map</button>
      </div>

      {selected && (
        <>
          <div className={ui.bar}>
            <h3>{selected.name}</h3>
            <button type="button" className={styles.textButton} onClick={() => editMap(selected)}>Edit map</button>
            <button type="button" className={selected.isActive ? styles.dangerButton : styles.restoreButton}
              onClick={() => ask({
                text: selected.isActive
                  ? `Deactivate "${selected.name}"? Its Tracks and active Records will also be deactivated. Restoring the Map will not reactivate them.`
                  : `Restore "${selected.name}"? Its Tracks and Records will remain inactive; reactivate them separately.`,
                action: () => setMapActive(selected.id, !selected.isActive),
              })}>
              {selected.isActive ? "Deactivate" : "Restore"}
            </button>
            {!selected.isActive && (
              <button type="button" className={styles.dangerButton}
                onClick={() => ask({
                  text: `Permanently delete "${selected.name}"? This cannot be undone.`,
                  action: () => hardDeleteMap(selected.id),
                  onDone: () => setSelectedId(""),
                })}>Delete permanently</button>
            )}
          </div>

          <div className={ui.trackGrid}>
            {tracks.map((track) => (
              <article key={track.id} className={ui.tile} data-off={!track.isActive} id={`track-${track.id}`} data-found={found === track.id}>
                <button type="button" onClick={() => editTrack(selected.id, track)} aria-label={`Edit ${track.name}`}>
                  {track.imageUrl ? <img src={track.imageUrl} alt="" /> : <span className={ui.blank}>NO IMAGE</span>}
                  <strong>{track.name}</strong>
                </button>
                <div>
                  <button type="button" className={track.isActive ? styles.dangerButton : styles.restoreButton}
                    onClick={() => ask({
                      text: `${track.isActive ? "Deactivate" : "Restore"} "${track.name}"?`,
                      action: () => setTrackActive(track.id, !track.isActive),
                    })}>
                    {track.isActive ? "Deactivate" : "Restore"}
                  </button>
                  {!track.isActive && (
                    <button type="button" className={styles.dangerButton}
                      onClick={() => ask({
                        text: `Permanently delete "${track.name}"? This cannot be undone.`,
                        action: () => hardDeleteTrack(track.id),
                      })}>Delete</button>
                  )}
                </div>
              </article>
            ))}
            <button type="button" className={`${ui.tile} ${ui.add}`} disabled={!selected.isActive}
              onClick={() => editTrack(selected.id)}>+ Add track</button>
          </div>
        </>
      )}

      {editor && (
        <Popup title={`${editor.id ? "Edit" : "New"} ${editor.kind}`} onClose={close}>
          <form className={styles.carForm} onSubmit={submit}>
            {editor.kind === "track" && (
              <label className={styles.field}>
                <span>Map</span>
                <select value={editor.mapId} onChange={(e) => setEditor({ ...editor, mapId: e.target.value })}>
                  {maps.map((map) => <option key={map.id} value={map.id}>{map.name}{map.isActive ? "" : " (Inactive)"}</option>)}
                </select>
              </label>
            )}
            <label className={styles.field}>
              <span>Name</span>
              <input value={editor.name} maxLength={100} required autoFocus
                onChange={(e) => setEditor({ ...editor, name: e.target.value })} />
            </label>
            {editor.kind === "map" && (
              <ImageField label="Logo" folder="map-logos" value={editor.logoUrl} onBusy={setUploading}
                onChange={(logoUrl) => setEditor((c) => (c?.kind === "map" ? { ...c, logoUrl } : c))} />
            )}
            <ImageField label="Image" folder={editor.kind === "map" ? "maps" : "tracks"} value={editor.imageUrl}
              onBusy={setUploading} onChange={(imageUrl) => setEditor((c) => (c ? { ...c, imageUrl } : c))} />
            {error && <p className={styles.errorMessage} role="alert">{error}</p>}
            <div className={styles.formActions}>
              <button type="button" className={styles.secondaryButton} onClick={close} disabled={isPending || uploading}>Cancel</button>
              <button type="submit" className={styles.primaryButton} disabled={isPending || uploading}>
                {isPending ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </Popup>
      )}

      {confirm && (
        <Popup title="Are you sure?" onClose={close}>
          <p>{confirm.text}</p>
          {error && <p className={styles.errorMessage} role="alert">{error}</p>}
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} onClick={close} disabled={isPending}>Cancel</button>
            <button type="button" className={styles.dangerButton} disabled={isPending}
              onClick={() => run(confirm.action, confirm.onDone)}>
              {isPending ? "Working..." : "Confirm"}
            </button>
          </div>
        </Popup>
      )}
    </>
  );
}
