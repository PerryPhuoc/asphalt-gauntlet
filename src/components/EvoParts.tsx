"use client";

import { useRef } from "react";
import type { EvoPartCategory } from "@/lib/domain";
import type { PublicOptimizerCandidate } from "@/lib/public-data";
import styles from "@/app/page.module.css";
import ui from "./EvoParts.module.css";

const SLOTS: EvoPartCategory[] = ["ENGINE", "DRIVETRAIN", "NITRO_SYSTEM", "NITRO_GAIN_KIT", "SPECIAL_PACK"];

export function EvoParts({ candidate }: { candidate: PublicOptimizerCandidate }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { car, evoAssignments } = candidate.configuration;
  const bySlot = new Map(evoAssignments.map((item) => [item.slot, item]));

  return (
    <>
      <button type="button" className={`${styles.evoColumn} ${ui.trigger}`} aria-label={`Show Evo parts of ${car.name}`}
        onClick={(e) => { e.stopPropagation(); ref.current?.showModal(); }}>
        {SLOTS.map((slot) => {
          const item = bySlot.get(slot);
          return (
            <span className={styles.evoCell} key={slot}>
              {item?.part.imageUrl ? <img src={item.part.imageUrl} alt="" loading="lazy" /> : item?.part.name.slice(0, 2).toUpperCase()}
              {item?.isKeyPart && <b className={styles.keyPartMarker}>KEY PART</b>}
            </span>
          );
        })}
      </button>

      {/* stopPropagation: the card can sit inside a clickable tie option */}
      <dialog ref={ref} className={ui.popup} aria-label="Evo parts"
        onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) ref.current?.close(); }}>
        <div className={ui.body}>
          <header>
            <strong>{car.name}</strong>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Close">×</button>
          </header>
          <ul>
            {SLOTS.map((slot) => {
              const item = bySlot.get(slot);
              return (
                <li key={slot} data-key={item?.isKeyPart ?? false}>
                  <span className={ui.art}>{item?.part.imageUrl && <img src={item.part.imageUrl} alt="" loading="lazy" />}</span>
                  <span><small>{slot.replaceAll("_", " ")}</small>{item?.part.name ?? "Optional"}</span>
                  {item?.isKeyPart && <em>★ KEY PART</em>}
                </li>
              );
            })}
          </ul>
        </div>
      </dialog>
    </>
  );
}
