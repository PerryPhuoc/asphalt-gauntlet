import type { EvoWeight } from "@/lib/domain";
import type { PublicOptimizerCandidate } from "@/lib/public-data";
import { formatTimeMs } from "@/lib/time";
import styles from "@/app/page.module.css";
import { EvoParts } from "./EvoParts";

const WEIGHT_CLASSES: Record<EvoWeight, string> = {
  LIGHT: styles.weightLight,
  NEUTRAL: styles.weightNeutral,
  HEAVY: styles.weightHeavy,
  OVERLOAD: styles.weightOverload,
};

function getConfigurationStatus({ configuration }: PublicOptimizerCandidate): string {
  if (configuration.nonFixedProgression === "EVO") return "EVO";
  if (configuration.fixedProgression === "STOCK") return "STOCK";
  if (configuration.fixedProgression === "STAR") return `${configuration.starLevel ?? 1}★ FULL`;
  return "MAX";
}

type Props = {
  candidate: PublicOptimizerCandidate;
  isDefault: boolean;
  onDisable?: (configurationId: string) => void;
  compact?: boolean;
  className?: string;
};

export function CarCard({ candidate, isDefault, onDisable, compact = false, className }: Props) {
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
  const weight = configuration.evoWeight;

  return (
    <article className={`${styles.carCard} ${compact ? styles.compactCard : ""} ${isGold ? styles.goldCard : ""} ${isEvo ? styles.evoCard : ""} ${className ?? ""}`}>
      <div className={styles.carTopRow}>
        <span className={styles.carClass}>{car.class}</span>
        <div className={styles.starCells}>
          {Array.from({ length: Math.min(car.maxStarLevel, 6) }, (_, index) => (
            <span key={index}
              className={`${styles.starCell} ${!isGold && index < currentStars ? styles.starFilled : ""} ${isGold ? styles.starGoldLocked : ""}`}>
              {isGold || index < currentStars ? "★" : ""}
            </span>
          ))}
        </div>
        <span className={styles.carTopSpacer} />
      </div>
      <div className={styles.carArtworkRow}>
        <div className={styles.carArtwork}>
          {car.imageUrl
            ? <img src={car.imageUrl} alt={`${car.brand} ${car.name}`} loading="lazy" decoding="async" />
            : <span>{`${car.brand} ${car.name}`.slice(0, 2).toUpperCase()}</span>}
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
          <strong>{getConfigurationStatus(candidate)}</strong>
          {isEvo && weight && <small className={`${styles.evoWeight} ${WEIGHT_CLASSES[weight]}`}>{weight}</small>}
        </div>
      </div>
      {!compact && (
        <>
          <div className={`${styles.carTimeRow} ${styles.bestTimeRow}`}>
            <span>BEST TIME</span><strong>{formatTimeMs(candidate.bestTimeMs)}</strong>
          </div>
          <div className={`${styles.carTimeRow} ${styles.averageTimeRow}`}>
            <span>AVERAGE TIME</span>
            <strong>{candidate.averageTimeMs != null ? formatTimeMs(candidate.averageTimeMs) : "—"}</strong>
          </div>
          {candidate.youtubeUrl && <a className={styles.youtubeButton} href={candidate.youtubeUrl} target="_blank" rel="noreferrer">▶</a>}
          {isDefault && <span className={styles.defaultBadge}>DEFAULT</span>}
        </>
      )}
      {onDisable && <button className={styles.disableCarButton} type="button" onClick={() => onDisable(configuration.id)}>DISABLE</button>}
    </article>
  );
}
