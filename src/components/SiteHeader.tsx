import Link from "next/link";
import ui from "./SiteHeader.module.css";

type Props = { garageOpen: boolean; onToggleGarage: () => void };

export function SiteHeader({ garageOpen, onToggleGarage }: Props) {
  return (
    <header className={ui.bar}>
      <div className={ui.brand}>
        <h1>AGLO</h1>
        <small>ALU Gauntlet Lineup Optimizer · unofficial fan tool</small>
      </div>
      <button type="button" className={ui.garage} aria-expanded={garageOpen} onClick={onToggleGarage}>
        <span>{garageOpen ? "CLOSE" : "GARAGE"}</span>
      </button>
      <nav className={ui.links} aria-label="Site">
        <Link href="/about">About</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
    </header>
  );
}
