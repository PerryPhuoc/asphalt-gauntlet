"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { saveCar, setCarActive, hardDeleteCar, getEvoPartsForCar, saveEvoPart, setEvoPartActive, hardDeleteEvoPart } from "./actions";
import CarConfigurations from "./CarConfigurations";
import type { CarItem } from "./AdminDashboard";
import { Popup, ImageField } from "./MapsSection";
import { EVO_PART_CATEGORIES, type EvoPartCategoryValue } from "@/lib/admin/domain";
import type { EvoPartListItem } from "@/lib/admin/evo-part-service";
import styles from "./admin.module.css";
import ui from "./maps.module.css";
import cars$ from "./cars.module.css";

const CLASSES = ["All", "D", "C", "B", "A", "S"];

type CarDraft = { id: string | null; brand: string; name: string; carClass: string; imageUrl: string; maxStarLevel: number };
type PartDraft = { id: string | null; category: EvoPartCategoryValue; name: string; imageUrl: string };
type Result = { success: boolean; message: string };
type Confirm = { text: string; action: () => Promise<Result>; after?: () => void };

export default function CarsSection({ cars }: { cars: CarItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<CarDraft | null>(null);
  const [configId, setConfigId] = useState("");
  const [evoId, setEvoId] = useState("");
  const [parts, setParts] = useState<EvoPartListItem[]>([]);
  const [loadingParts, setLoadingParts] = useState(false);
  const [partDraft, setPartDraft] = useState<PartDraft | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const configCar = cars.find((car) => car.id === configId);
  const evoCar = cars.find((car) => car.id === evoId);
  const query = search.trim().toLowerCase();
  // searching looks across every class
  const visible = cars.filter((car) =>
    query ? `${car.brand} ${car.name}`.toLowerCase().includes(query) : tab === "All" || car.class === tab,
  );
  const busy = isPending || uploading;

  function reset() { setError(""); setNotice(""); }

  function run(action: () => Promise<Result>, after: () => void) {
    reset();
    startTransition(async () => {
      const result = await action();
      if (!result.success) { setError(result.message); return; }
      setNotice(result.message);
      after();
      router.refresh();
    });
  }

  async function loadParts(carId: string) {
    setLoadingParts(true);
    try {
      const result = await getEvoPartsForCar(carId);
      if (result.success) setParts(result.parts);
      else setError(result.message);
    } catch {
      setError("Unable to load Evo Parts for this Car. Please try again.");
    } finally {
      setLoadingParts(false);
    }
  }

  function openEvo(carId: string) {
    reset(); setParts([]); setPartDraft(null); setEvoId(carId);
    void loadParts(carId);
  }

  function editCar(car?: CarItem) {
    reset();
    setDraft({
      id: car?.id ?? null, brand: car?.brand ?? "", name: car?.name ?? "",
      carClass: car?.class ?? (tab === "All" ? "" : tab),
      imageUrl: car?.imageUrl ?? "", maxStarLevel: car?.maxStarLevel ?? 6,
    });
  }

  function submitCar(event: FormEvent) {
    event.preventDefault();
    if (draft) run(() => saveCar(draft), () => setDraft(null));
  }

  function submitPart(event: FormEvent) {
    event.preventDefault();
    if (!partDraft || !evoCar) return;
    run(() => saveEvoPart({ ...partDraft, carId: evoCar.id }), () => {
      setPartDraft(null);
      void loadParts(evoCar.id);
    });
  }

  const errorLine = error && <p className={styles.errorMessage} role="alert">{error}</p>;

  return (
    <>
      <div className={styles.pageHeading}>
        <h2>Cars</h2>
        <input className={`${styles.searchInput} ${ui.search}`} type="search" placeholder="Search all cars..."
          value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {notice && <p className={styles.successMessage} role="status">{notice}</p>}

      <div className={cars$.tabs}>
        {CLASSES.map((item) => (
          <button key={item} type="button" aria-pressed={!query && tab === item}
            onClick={() => { setTab(item); setSearch(""); }}>
            {item}
            <small>{item === "All" ? cars.length : cars.filter((c) => c.class === item).length}</small>
          </button>
        ))}
      </div>

      <div className={cars$.grid}>
        {visible.map((car) => (
          <article key={car.id} className={cars$.card} data-off={!car.isActive}>
            <button type="button" className={cars$.art} onClick={() => editCar(car)} aria-label={`Edit ${car.brand} ${car.name}`}>
              {car.imageUrl ? <img src={car.imageUrl} alt="" /> : <span>NO IMAGE</span>}
              <b>{car.class}</b>
            </button>
            <small>{car.brand}</small>
            <strong>{car.name}</strong>
            <em>{"★".repeat(car.maxStarLevel)}{!car.isActive && " · Inactive"}</em>
            <div className={cars$.actions}>
              <button type="button" className={styles.textButton} onClick={() => { reset(); setConfigId(car.id); }}>
                Configs {car.configurations.length}
              </button>
              <button type="button" className={styles.textButton} onClick={() => openEvo(car.id)}>
                Evo {car._count.evoParts}
              </button>
              <button type="button" className={car.isActive ? styles.dangerButton : styles.restoreButton}
                onClick={() => { reset(); setConfirm({
                  text: car.isActive
                    ? `Deactivate "${car.name}"? This car will no longer be available for normal recommendations.`
                    : `Restore "${car.name}"?`,
                  action: () => setCarActive(car.id, !car.isActive),
                }); }}>
                {car.isActive ? "Deactivate" : "Restore"}
              </button>
              {!car.isActive && car._count.configurations === 0 && car._count.evoParts === 0 && (
                <button type="button" className={styles.dangerButton}
                  onClick={() => { reset(); setConfirm({
                    text: `Permanently delete "${car.brand} ${car.name}"? This cannot be undone.`,
                    action: () => hardDeleteCar(car.id),
                  }); }}>Delete</button>
              )}
            </div>
          </article>
        ))}
        <button type="button" className={`${ui.add} ${cars$.addCard}`} onClick={() => editCar()}>+ Add car</button>
      </div>

      {draft && (
        <Popup title={draft.id ? "Edit car" : "New car"} onClose={() => !busy && setDraft(null)}>
          <form className={styles.carForm} onSubmit={submitCar}>
            <label className={styles.field}><span>Brand</span>
              <input value={draft.brand} maxLength={100} required autoFocus onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />
            </label>
            <label className={styles.field}><span>Name</span>
              <input value={draft.name} maxLength={100} required onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label className={styles.field}><span>Class</span>
              <select value={draft.carClass} required onChange={(e) => setDraft({ ...draft, carClass: e.target.value })}>
                <option value="">Select Class</option>
                {CLASSES.slice(1).map((c) => <option key={c} value={c}>Class {c}</option>)}
              </select>
            </label>
            <label className={styles.field}><span>Maximum stars</span>
              <select value={draft.maxStarLevel} onChange={(e) => setDraft({ ...draft, maxStarLevel: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}★</option>)}
              </select>
            </label>
            <ImageField label="Car image" folder="cars" value={draft.imageUrl} onBusy={setUploading}
              onChange={(imageUrl) => setDraft((c) => (c ? { ...c, imageUrl } : c))} />
            {errorLine}
            <div className={styles.formActions}>
              <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
              <button type="submit" className={styles.primaryButton} disabled={busy}>{isPending ? "Saving..." : "Save"}</button>
            </div>
          </form>
        </Popup>
      )}

      {configCar && (
        <Popup title="Configurations" onClose={() => setConfigId("")}>
          <div className={`${cars$.wide} ${cars$.bare}`}>
            <CarConfigurations carId={configCar.id} carName={`${configCar.brand} ${configCar.name}`}
              carIsActive={configCar.isActive} maxStarLevel={configCar.maxStarLevel}
              configurations={configCar.configurations} parts={configCar.evoParts} />
          </div>
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} onClick={() => setConfigId("")}>Close</button>
          </div>
        </Popup>
      )}

      {evoCar && (
        <Popup title={`Evo parts · ${evoCar.name}`} onClose={() => !busy && setEvoId("")}>
          <div className={cars$.wide}>
            {errorLine}
            {partDraft ? (
              <form className={styles.carForm} onSubmit={submitPart}>
                <label className={styles.field}><span>Name</span>
                  <input value={partDraft.name} required autoFocus onChange={(e) => setPartDraft({ ...partDraft, name: e.target.value })} />
                </label>
                <label className={styles.field}><span>Type</span>
                  <select value={partDraft.category} onChange={(e) => setPartDraft({ ...partDraft, category: e.target.value as EvoPartCategoryValue })}>
                    {EVO_PART_CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll("_", " ")}</option>)}
                  </select>
                </label>
                <ImageField label="Part image" folder="evo-parts" value={partDraft.imageUrl} onBusy={setUploading}
                  onChange={(imageUrl) => setPartDraft((c) => (c ? { ...c, imageUrl } : c))} />
                <div className={styles.formActions}>
                  <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setPartDraft(null)}>Back</button>
                  <button type="submit" className={styles.primaryButton} disabled={busy}>{isPending ? "Saving..." : "Save"}</button>
                </div>
              </form>
            ) : (
              <>
                {loadingParts && <p>Loading Evo Parts...</p>}
                <div className={cars$.parts}>
                  {parts.map((part) => (
                    <article key={part.id} className={cars$.card} data-off={!part.isActive}>
                      <button type="button" className={cars$.art} aria-label={`Edit ${part.name}`}
                        onClick={() => { reset(); setPartDraft({ id: part.id, category: part.category, name: part.name, imageUrl: part.imageUrl ?? "" }); }}>
                        {part.imageUrl ? <img src={part.imageUrl} alt="" /> : <span>NO IMAGE</span>}
                      </button>
                      <small>{part.category.replaceAll("_", " ")}</small>
                      <strong>{part.name}</strong>
                      <div className={cars$.actions}>
                        <button type="button" className={part.isActive ? styles.dangerButton : styles.restoreButton}
                          onClick={() => { reset(); setConfirm({
                            text: part.isActive
                              ? `Deactivate "${part.name}"? Active Configurations that use it must be updated or deactivated first.`
                              : `Restore "${part.name}"?`,
                            action: () => setEvoPartActive(part.id, !part.isActive),
                            after: () => void loadParts(evoCar.id),
                          }); }}>
                          {part.isActive ? "Deactivate" : "Restore"}
                        </button>
                        {!part.isActive && part.configurationAssignmentCount === 0 && (
                          <button type="button" className={styles.dangerButton}
                            onClick={() => { reset(); setConfirm({
                              text: `Permanently delete "${part.name}"? This cannot be undone.`,
                              action: () => hardDeleteEvoPart(part.id),
                              after: () => void loadParts(evoCar.id),
                            }); }}>Delete</button>
                        )}
                        {!part.isActive && part.configurationAssignmentCount > 0 && (
                          <small>Used by {part.configurationAssignmentCount}</small>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
                <div className={styles.formActions}>
                  <button type="button" className={styles.secondaryButton} onClick={() => setEvoId("")}>Close</button>
                  <button type="button" className={styles.primaryButton} disabled={loadingParts || parts.length >= 24}
                    onClick={() => { reset(); setPartDraft({ id: null, category: EVO_PART_CATEGORIES[0], name: "", imageUrl: "" }); }}>
                    + Add part ({parts.length}/24)
                  </button>
                </div>
              </>
            )}
          </div>
        </Popup>
      )}

      {confirm && (
        <Popup title="Are you sure?" onClose={() => !isPending && setConfirm(null)}>
          <p>{confirm.text}</p>
          {errorLine}
          <div className={styles.formActions}>
            <button type="button" className={styles.secondaryButton} disabled={isPending} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={styles.dangerButton} disabled={isPending}
              onClick={() => run(confirm.action, () => { setConfirm(null); confirm.after?.(); })}>
              {isPending ? "Working..." : "Confirm"}
            </button>
          </div>
        </Popup>
      )}
    </>
  );
}
