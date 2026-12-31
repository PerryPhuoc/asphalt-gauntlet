import styles from "@/app/page.module.css";

export function CarLoader() {
  return (
    <div className={styles.carLoader} role="status" aria-label="Calculating lineups">
      <div className={styles.stage}>
        <div className={styles.speedLines} />
        <svg className={styles.racer} viewBox="0 0 220 70" aria-hidden="true">
          <path className={styles.flame} fill="#35d6ff" d="M20 46 L0 50 L20 54Z" />
          <path fill="#141a3d" stroke="#80a6ff" strokeWidth="1.5"
            d="M16 54V40l10-4-6-10 24 6 38-16q22-6 46 2l30 14 44 7q12 4 12 12v3H16z" />
          <path fill="#35d6ff" opacity=".75" d="M80 31l20-12q18-4 32 2l20 11z" />
          <path fill="none" stroke="#bc13fe" strokeWidth="3" d="M24 46h70l20-6h62l30 6" />
          <path fill="#fff" d="M196 46l14 4-14 1z" />
          {[58, 170].map((x) => (
            <g key={x}>
              <circle cx={x} cy="54" r="14" fill="#05060f" />
              <g className={styles.wheel}>
                <circle cx={x} cy="54" r="9" fill="none" stroke="#35d6ff" strokeWidth="2" />
                <path stroke="#fff" strokeWidth="2"
                  d={`M${x - 8} 54h16M${x} 46v16M${x - 6} 48l12 12M${x + 6} 48l-12 12`} />
              </g>
            </g>
          ))}
        </svg>
        <div className={styles.road} />
      </div>
      <span>TUNING YOUR LINEUP...</span>
    </div>
  );
}
