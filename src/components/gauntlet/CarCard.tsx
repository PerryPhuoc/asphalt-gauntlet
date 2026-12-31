"use client";

import { useRef } from "react";
import { type CarClass, type EvoPartCategory, type EvoWeight } from "@/lib/domain";
import { type PublicOptimizerCandidate } from "@/lib/public-data";
import { formatTimeMs } from "@/lib/time";
import styles from "@/app/page.module.css";
import evoStyles from "../EvoParts.module.css";

const EVO_SLOT_ORDER: EvoPartCategory[] = [
  "ENGINE",
  "DRIVETRAIN",
  "NITRO_SYSTEM",
  "NITRO_GAIN_KIT",
  "SPECIAL_PACK",
];

const CLASS_LABELS: Record<CarClass, string> = {
  D: "D",
  C: "C",
  B: "B",
  A: "A",
  S: "S",
};

const WEIGHT_LABELS: Record<EvoWeight, string> = {
  LIGHT: "LIGHT",
  NEUTRAL: "NEUTRAL",
  HEAVY: "HEAVY",
  OVERLOAD: "OVERLOAD",
};

function getConfigurationStatus(candidate: PublicOptimizerCandidate): string {
  const configuration = candidate.configuration;
  if (configuration.nonFixedProgression === "EVO") return "EVO";
  if (configuration.fixedProgression === "STOCK") return "STOCK";
  if (configuration.fixedProgression === "STAR") {
    return `${configuration.starLevel ?? 1}★ FULL`;
  }
  return "MAX";
}

function EvoParts({ candidate }: { candidate: PublicOptimizerCandidate }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { car, evoAssignments } = candidate.configuration;
  const bySlot = new Map(evoAssignments.map((item) => [item.slot, item]));

  return (
    <>
      <button type="button" className={`${styles.evoColumn} ${evoStyles.trigger}`} aria-label={`Show Evo parts of ${car.name}`}
        onClick={(e) => { e.stopPropagation(); ref.current?.showModal(); }}>
        {EVO_SLOT_ORDER.map((slot) => {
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
      <dialog ref={ref} className={evoStyles.popup} aria-label="Evo parts"
        onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) ref.current?.close(); }}>
        <div className={evoStyles.body}>
          <header>
            <strong>{car.name}</strong>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Close">×</button>
          </header>
          <ul>
            {EVO_SLOT_ORDER.map((slot) => {
              const item = bySlot.get(slot);
              return (
                <li key={slot} data-key={item?.isKeyPart ?? false}>
                  <span className={evoStyles.art}>{item?.part.imageUrl && <img src={item.part.imageUrl} alt="" loading="lazy" />}</span>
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

export function CarCard({
  candidate,
  isDefault,
  onDisable,
  compact = false,
  className,
}: {
  candidate: PublicOptimizerCandidate;
  isDefault: boolean;
  onDisable?: (carId: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const { configuration } = candidate;
  const { car } = configuration;
  const isGold = configuration.fixedProgression === "GOLD";
  const currentStars = configuration.fixedProgression === "STOCK"
    ? 0
    : configuration.fixedProgression === "STAR"
      ? configuration.starLevel ?? 1
      : car.maxStarLevel;
  const isEvo = configuration.nonFixedProgression === "EVO";
  const isOverclock = configuration.nonFixedProgression === "OC";
  const status = getConfigurationStatus(candidate);
  const statusDetail = isEvo && configuration.evoWeight ? WEIGHT_LABELS[configuration.evoWeight] : null;
  const weightClass = configuration.evoWeight
  ? {
      LIGHT: styles.weightLight,
      NEUTRAL: styles.weightNeutral,
      HEAVY: styles.weightHeavy,
      OVERLOAD: styles.weightOverload,
    }[configuration.evoWeight]
  : "";

  return (
    <article className={` ${styles.carCard} ${compact ? styles.compactCard : ""} ${isGold ? styles.goldCard : ""} ${isEvo ? styles.evoCard : ""} ${className ?? ""} `}>
      <div className={styles.carTopRow}>
        <span className={styles.carClass}>{CLASS_LABELS[car.class]}</span>
        <div className={styles.starCells}>
          {Array.from({ length: Math.min(car.maxStarLevel, 6) }, (_, index) => (
            <span
              key={index}
              className={`${styles.starCell} ${!isGold && index < currentStars ? styles.starFilled : ""} ${isGold ? styles.starGoldLocked : ""}`}
            >{(isGold || index < currentStars) ? "★" : ""}</span>
          ))}
        </div>
        <span className={styles.carTopSpacer} />
      </div>
      <div className={styles.carArtworkRow}>
        <div className={styles.carArtwork}>
          {car.imageUrl ? (
            <img src={car.imageUrl} alt={`${car.brand} ${car.name}`} loading="lazy" decoding="async" />
          ) : <span>{`${car.brand} ${car.name}`.slice(0, 2).toUpperCase()}</span>}
        </div>
        {isEvo ? <EvoParts candidate={candidate} /> : (
          <div className={styles.evoColumn}>
            {isOverclock && <div className={styles.overclockCell}><span>◈ OVERCLOCK</span></div>}
          </div>
        )}
      </div>
      <div className={styles.carNameRow}>
        <div className={styles.carIdentity}>
          <small>{car.brand}</small>
          <strong>{car.name}</strong>
        </div>
        <div className={styles.carStatus}>
          <strong>{status}</strong>
          {statusDetail && (
            <small className={`${styles.evoWeight} ${weightClass}`}>{statusDetail}</small>)}
        </div>
      </div>
      {!compact && (
        <>
          <div className={`${styles.carTimeRow} ${styles.bestTimeRow}`}><span>BEST TIME</span><strong>{formatTimeMs(candidate.bestTimeMs)}</strong></div>
          <div className={`${styles.carTimeRow} ${styles.averageTimeRow}`}><span>AVERAGE TIME</span><strong>{candidate.averageTimeMs != null ? formatTimeMs(candidate.averageTimeMs) : "—"}</strong></div>
          {candidate.youtubeUrl && <a className={styles.youtubeButton} href={candidate.youtubeUrl} target="_blank" rel="noreferrer">▶</a>}
          {isDefault && <span className={styles.defaultBadge}>DEFAULT</span>}
        </>
      )}
      {onDisable && <button className={styles.disableCarButton} type="button" onClick={() => onDisable(configuration.id)}>DISABLE</button>}
    </article>
  );
}
