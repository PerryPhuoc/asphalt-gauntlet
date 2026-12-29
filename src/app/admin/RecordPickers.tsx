"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import type { CarItem } from "./AdminDashboard";
import type { MapItem } from "./MapsSection";
import { EVO_PART_CATEGORIES } from "@/lib/admin/domain";
import type { TimeSegments } from "@/lib/time";
import badge from "./configs.module.css";
import ui from "./recordform.module.css";

type Form = {
  mapId: string; trackId: string; carId: string; configurationId: string;
  bestTime: TimeSegments; averageTime: TimeSegments; youtubeUrl: string;
};

type Props = {
  maps: MapItem[];
  tracks: MapItem["tracks"];
  cars: CarItem[];
  configurations: CarItem["configurations"];
  form: Form;
  setForm: Dispatch<SetStateAction<Form>>;
  onCarChange: () => void;
};

export default function RecordPickers({ maps, tracks, cars, configurations, form, setForm, onCarChange }: Props) {
  const [query, setQuery] = useState("");
  const car = cars.find((c) => c.id === form.carId);
  const found = cars.filter((c) => `${c.brand} ${c.name}`.toLowerCase().includes(query.trim().toLowerCase()));

  function pickCar(carId: string) {
    onCarChange();
    setQuery("");
    setForm((f) => ({ ...f, carId, configurationId: "" }));
  }

  function setTime(field: "bestTime" | "averageTime", segment: keyof TimeSegments, input: HTMLInputElement) {
    const value = input.value.replace(/\D/g, "");
    setForm((f) => ({ ...f, [field]: { ...f[field], [segment]: value } }));
    if (value.length === input.maxLength) {
      input.parentElement?.nextElementSibling?.querySelector("input")?.focus();
    }
  }

  return (
    <>
      <h4 className={ui.step}>1 · Track</h4>
      <div className={ui.row}>
        {maps.map((m) => (
          <button key={m.id} type="button" className={ui.map} aria-pressed={form.mapId === m.id}
            onClick={() => setForm((f) => ({ ...f, mapId: m.id, trackId: f.mapId === m.id ? f.trackId : "" }))}>
            {m.logoUrl && <img src={m.logoUrl} alt="" />}
            <span>{m.name}</span>
          </button>
        ))}
      </div>
      {form.mapId && (
        <div className={ui.row}>
          {tracks.map((t) => (
            <button key={t.id} type="button" className={ui.track} aria-pressed={form.trackId === t.id}
              onClick={() => setForm((f) => ({ ...f, trackId: t.id }))}>
              {t.imageUrl && <img src={t.imageUrl} alt="" />}
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      )}

      <h4 className={ui.step}>2 · Car</h4>
      {car ? (
        <div className={ui.chosen}>
          {car.imageUrl && <img src={car.imageUrl} alt="" />}
          <strong><small>{car.brand}</small>{car.name}</strong>
          <button type="button" onClick={() => pickCar("")}>Change car</button>
        </div>
      ) : (
        <>
          <input className={ui.search} type="search" placeholder="Search car..." value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
          <div className={ui.cars}>
            {found.map((c) => (
              <button key={c.id} type="button" onClick={() => pickCar(c.id)}>
                {c.imageUrl && <img src={c.imageUrl} alt="" />}
                <small>{c.class} · {c.brand}</small>
                <span>{c.name}</span>
              </button>
            ))}
            {found.length === 0 && <p>No cars found.</p>}
          </div>
        </>
      )}

      {car && (
        <>
          <h4 className={ui.step}>3 · Setup</h4>
          <div className={ui.setups}>
            {configurations.map((config) => (
              <button key={config.id} type="button" aria-pressed={form.configurationId === config.id}
                onClick={() => setForm((f) => ({ ...f, configurationId: config.id }))}>
                <div>
                  <b className={badge.badge} data-tier={config.fixedProgression}>
                    {config.fixedProgression === "STAR" ? `${config.starLevel ?? 1}★` : config.fixedProgression}
                  </b>
                  {config.nonFixedProgression === "OC" && <b className={badge.oc}>OC</b>}
                  {config.nonFixedProgression === "EVO" && (
                    <b className={badge.evo} data-weight={config.evoWeight}>EVO · {config.evoWeight}</b>
                  )}
                </div>
                {config.nonFixedProgression === "EVO" && (
                  <ul>
                    {EVO_PART_CATEGORIES.map((slot) => {
                      const item = config.evoAssignments.find((a) => a.slot === slot);
                      if (!item) return null;
                      return (
                        <li key={slot} data-key={item.isKeyPart}>
                          {item.part.imageUrl && <img src={item.part.imageUrl} alt="" />}
                          <span>{item.part.name}{item.isKeyPart && " ★"}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </button>
            ))}
            {configurations.length === 0 && <p>This car has no setup yet. Create one below.</p>}
          </div>
        </>
      )}

      <h4 className={ui.step}>4 · Times</h4>
      <div className={ui.times}>
        {(["bestTime", "averageTime"] as const).map((field) => (
          <fieldset key={field}>
            <legend>{field === "bestTime" ? "Best" : "Average"}</legend>
            {(["minutes", "seconds", "milliseconds"] as const).map((segment, i) => (
              <span key={segment} className={ui.part}>
                {i > 0 && <i>{i === 1 ? ":" : "."}</i>}
                <input aria-label={`${field} ${segment}`} inputMode="numeric" required
                  maxLength={[1, 2, 3][i]} placeholder={["M", "SS", "mmm"][i]}
                  value={form[field][segment]}
                  onChange={(e) => setTime(field, segment, e.target)} />
              </span>
            ))}
          </fieldset>
        ))}
      </div>
    </>
  );
}
